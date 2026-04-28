"""
Real ML pipeline — YOLO pothole segmentation + Depth Anything V2 + BoQ cost engine.
Adapted from the Kaggle notebook for server-side inference.
"""
import os
import sys
import time
import cv2
import torch
import numpy as np
from pathlib import Path
from dataclasses import dataclass
from typing import Optional, List, Tuple

from app.config import settings

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

@dataclass
class PipelineConfig:
    """Central configuration — tune once, use everywhere."""
    # Camera
    camera_height_m:   float = 0.30
    camera_fov_h_deg:  float = 69.4
    camera_fov_v_deg:  float = 42.5

    # Depth calibration
    calib_lo_factor:   float = 0.4
    calib_hi_factor:   float = 9.0
    calib_clip_lo_pct: float = 1.0
    calib_clip_hi_pct: float = 99.0

    # Gradient removal
    gradient_mode:     str   = "poly"
    poly_degree:       int   = 2
    blur_kernel:       int   = 101

    # Road surface estimation
    road_dilation_px:  int   = 50
    road_pct_lo:       float = 25.0
    road_pct_hi:       float = 75.0

    # Volume
    min_mask_pixels:   int   = 50

    # BoQ
    overhead_pct:      float = 0.18
    gst_pct:           float = 0.18
    usd_rate:          float = 83.5
    mobilisation_inr:  float = 600.0

    # Inference
    use_fp16:          bool  = True
    yolo_imgsz:        int   = 640

CFG = PipelineConfig()

# ---------------------------------------------------------------------------
# Lazy-loaded models (singleton, loaded on first call)
# ---------------------------------------------------------------------------

_depth_model = None
_seg_model = None
_device = None

def _get_device():
    global _device
    if _device is None:
        _device = "cuda" if torch.cuda.is_available() else "cpu"
    return _device


def _load_depth_model():
    global _depth_model
    if _depth_model is not None:
        return _depth_model

    device = _get_device()
    repo_dir = Path(settings.depth_repo_path)
    if str(repo_dir) not in sys.path:
        sys.path.insert(0, str(repo_dir))

    from depth_anything_v2.dpt import DepthAnythingV2

    encoder = settings.depth_encoder
    # Model configs per encoder size
    configs = {
        "vits": {"encoder": "vits", "features": 64,  "out_channels": [48, 96, 192, 384]},
        "vitb": {"encoder": "vitb", "features": 128, "out_channels": [96, 192, 384, 768]},
        "vitl": {"encoder": "vitl", "features": 256, "out_channels": [256, 512, 1024, 1024]},
    }
    cfg = configs.get(encoder, configs["vits"])

    model = DepthAnythingV2(**cfg)
    ckpt = torch.load(settings.depth_weights_path, map_location="cpu")
    model.load_state_dict(ckpt)
    model = model.to(device).eval()
    _depth_model = model
    print(f"✅ Depth Anything V2 ({encoder}) loaded on {device.upper()}")
    return _depth_model


def _load_seg_model():
    global _seg_model
    if _seg_model is not None:
        return _seg_model

    from ultralytics import YOLO
    _seg_model = YOLO(settings.yolo_weights_path)
    print(f"✅ YOLO segmentation model loaded from {settings.yolo_weights_path}")
    return _seg_model


# ---------------------------------------------------------------------------
# Depth + Gradient Functions
# ---------------------------------------------------------------------------

def predict_depth(bgr_np: np.ndarray) -> np.ndarray:
    model = _load_depth_model()
    device = _get_device()
    with torch.no_grad():
        if CFG.use_fp16 and device == "cuda":
            with torch.autocast(device_type="cuda"):
                depth = model.infer_image(bgr_np)
        else:
            depth = model.infer_image(bgr_np)
    return depth.astype(np.float32)


def _fit_poly_surface(depth: np.ndarray, degree: int = 2) -> np.ndarray:
    H, W = depth.shape
    step = max(1, min(H, W) // 128)
    ys = np.arange(0, H, step)
    xs = np.arange(0, W, step)
    xg, yg = np.meshgrid(xs, ys)
    zg = depth[ys][:, xs]

    xn = (xg.ravel() - W / 2) / (W / 2)
    yn = (yg.ravel() - H / 2) / (H / 2)
    zn = zg.ravel()

    cols = []
    for i in range(degree + 1):
        for j in range(degree + 1 - i):
            cols.append((xn ** i) * (yn ** j))
    A = np.column_stack(cols)
    coeffs, *_ = np.linalg.lstsq(A, zn, rcond=None)

    xf = (np.arange(W) - W / 2) / (W / 2)
    yf = (np.arange(H) - H / 2) / (H / 2)
    XF, YF = np.meshgrid(xf, yf)
    surface = np.zeros((H, W), dtype=np.float64)
    idx = 0
    for i in range(degree + 1):
        for j in range(degree + 1 - i):
            surface += coeffs[idx] * (XF ** i) * (YF ** j)
            idx += 1
    return surface.astype(np.float32)


def remove_gradient(depth: np.ndarray, cfg: PipelineConfig = CFG) -> np.ndarray:
    if cfg.gradient_mode == "poly":
        surface = _fit_poly_surface(depth, degree=cfg.poly_degree)
        return depth - surface
    else:
        blurred = cv2.GaussianBlur(depth, (cfg.blur_kernel, cfg.blur_kernel), 0)
        return depth - blurred


# ---------------------------------------------------------------------------
# Calibration
# ---------------------------------------------------------------------------

def _heuristic_calibration(depth_raw: np.ndarray,
                           cfg: PipelineConfig = CFG) -> Tuple[float, float]:
    d_lo = float(np.percentile(depth_raw, cfg.calib_clip_lo_pct))
    d_hi = float(np.percentile(depth_raw, cfg.calib_clip_hi_pct))
    lo = cfg.camera_height_m * cfg.calib_lo_factor
    hi = cfg.camera_height_m * cfg.calib_hi_factor
    s  = (hi - lo) / (d_hi - d_lo + 1e-9)
    t  = lo - s * d_lo
    return s, t


def apply_calibration(depth_rel: np.ndarray, s: float, t: float) -> np.ndarray:
    return (s * depth_rel + t).astype(np.float32)


# ---------------------------------------------------------------------------
# Volume Engine
# ---------------------------------------------------------------------------

def get_pixel_area_m2(depth_m_values: np.ndarray,
                      img_width: int, img_height: int,
                      cfg: PipelineConfig = CFG) -> np.ndarray:
    fov_h  = np.deg2rad(cfg.camera_fov_h_deg)
    fov_v  = np.deg2rad(cfg.camera_fov_v_deg)
    width_m  = 2 * depth_m_values * np.tan(fov_h / 2)
    height_m = 2 * depth_m_values * np.tan(fov_v / 2)
    return (width_m / img_width * height_m / img_height).astype(np.float32)


def estimate_road_surface(depth_m: np.ndarray,
                          mask_bool: np.ndarray,
                          cfg: PipelineConfig = CFG) -> float:
    kernel  = np.ones((cfg.road_dilation_px, cfg.road_dilation_px), np.uint8)
    dilated = cv2.dilate(mask_bool.astype(np.uint8), kernel, iterations=1).astype(bool)
    ring    = dilated & ~mask_bool & (depth_m > 0)
    vals    = depth_m[ring]
    if len(vals) < 20:
        vals = depth_m[(~mask_bool) & (depth_m > 0)]
    if len(vals) == 0:
        return cfg.camera_height_m
    lo = float(np.percentile(vals, cfg.road_pct_lo))
    hi = float(np.percentile(vals, cfg.road_pct_hi))
    band = vals[(vals >= lo) & (vals <= hi)]
    return float(np.mean(band)) if len(band) > 0 else float(np.median(vals))


def compute_volume(depth_raw: np.ndarray,
                   mask_bool: np.ndarray,
                   scale_s: float, offset_t: float,
                   img_h: int, img_w: int,
                   cfg: PipelineConfig = CFG) -> dict:
    if depth_raw.shape != mask_bool.shape:
        depth_raw = cv2.resize(depth_raw, (mask_bool.shape[1], mask_bool.shape[0]),
                               interpolation=cv2.INTER_LINEAR)
    depth_m      = apply_calibration(depth_raw, scale_s, offset_t)
    road_level   = estimate_road_surface(depth_m, mask_bool, cfg)
    ph_depth     = depth_m[mask_bool].astype(np.float64)
    depth_diff   = np.maximum(ph_depth - road_level, 0.0)
    px_areas     = get_pixel_area_m2(ph_depth, img_w, img_h, cfg).astype(np.float64)
    volume_m3    = float(np.sum(depth_diff * px_areas))
    avg_d        = float(np.mean(ph_depth)) if len(ph_depth) > 0 else cfg.camera_height_m
    area_m2      = mask_bool.sum() * float(get_pixel_area_m2(np.array([avg_d]), img_w, img_h, cfg)[0])
    mean_d = float(depth_diff.mean()) if len(depth_diff) > 0 and depth_diff.max() > 0 else 0.0
    max_d  = float(depth_diff.max())  if len(depth_diff) > 0 and depth_diff.max() > 0 else 0.0
    return {
        "volume_m3"    : round(volume_m3,       8),
        "volume_litres": round(volume_m3 * 1000, 4),
        "volume_cm3"   : round(volume_m3 * 1e6,  2),
        "area_m2"      : round(area_m2,          6),
        "area_cm2"     : round(area_m2 * 1e4,    2),
        "mean_depth_m" : round(mean_d,           5),
        "max_depth_m"  : round(max_d,            5),
        "mean_depth_mm": round(mean_d * 1000,    2),
        "max_depth_mm" : round(max_d  * 1000,    2),
        "mean_depth_cm": round(mean_d * 100,     3),
        "max_depth_cm" : round(max_d  * 100,     3),
        "road_level_m" : round(road_level,       5),
        "pixel_count"  : int(mask_bool.sum()),
        "calib_s"      : round(scale_s,          6),
        "calib_t"      : round(offset_t,         6),
    }


# ---------------------------------------------------------------------------
# BoQ Engine
# ---------------------------------------------------------------------------

MAT_SPEC = {
    "gsb"     : {"label":"Coarse Aggregate / GSB (Base Layer)",       "density":1700,"rate":  7.5,"comp":1.30},
    "dbm"     : {"label":"Dense Bituminous Macadam — DBM (Binder)",   "density":2350,"rate": 24.0,"comp":1.10},
    "bc"      : {"label":"Bituminous Concrete — BC (Wearing Course)", "density":2400,"rate": 26.5,"comp":1.08},
    "cold_mix": {"label":"Cold-Mix Asphalt (Rapid Patch)",            "density":2050,"rate": 28.0,"comp":1.10},
    "emulsion": {"label":"Bitumen Emulsion SS-1 (Tack Coat)",         "density":1000,"rate": 55.0,"comp":1.00,"kg_per_m2":0.50},
    "primer"  : {"label":"Bitumen Primer Binder (Edge Seal)",         "density": 950,"rate": 62.0,"comp":1.00,"kg_per_m2":0.30},
}
EQUIP_SPEC  = [("Concrete / Road Saw",0.08,800),("Plate Compactor",0.10,350),
               ("Bitumen Sprayer",0.05,500),("Tipper Truck",0.50,1200),("Traffic Cones",0.20,80)]
LABOUR_SPEC = [("Skilled Paver",0.20,180),("Unskilled Helper (×2)",0.40,120),
               ("Site Supervisor",0.10,250),("Traffic Marshal",0.15,130)]


def _severity(depth_mm: float) -> str:
    if   depth_mm <  15: return "Low"
    elif depth_mm <  40: return "Medium"
    elif depth_mm <  80: return "High"
    else:                return "Critical"

# Map ML severity → frontend severity
SEVERITY_MAP = {"Low": "low", "Medium": "moderate", "High": "severe", "Critical": "critical"}


def _build_layers(vol_m3, area_m2, depth_m):
    depth_mm = depth_m * 1000
    def _mat(key, thickness_m):
        sp  = MAT_SPEC[key]
        vol = area_m2 * thickness_m * sp["comp"]
        kg  = vol * sp["density"]
        return {"layer":sp["label"],"qty_kg":round(kg,2),"rate_kg":sp["rate"],"cost_inr":round(kg*sp["rate"],0)}
    def _coat(key):
        sp = MAT_SPEC[key]; kg = area_m2 * sp["kg_per_m2"]
        return {"layer":sp["label"],"qty_kg":round(kg,2),"rate_kg":sp["rate"],"cost_inr":round(kg*sp["rate"],0)}
    if   depth_mm <  15: return [_mat("cold_mix", depth_m)]
    elif depth_mm <  40: return [_coat("emulsion"), _mat("bc", depth_m)]
    elif depth_mm <  80: return [_coat("emulsion"), _mat("dbm", depth_m*0.65), _coat("emulsion"), _mat("bc", depth_m*0.35)]
    elif depth_mm < 150: return [_coat("primer"), _coat("emulsion"), _mat("dbm", depth_m*0.60), _coat("emulsion"), _mat("bc", depth_m*0.30)]
    else:                return [_mat("gsb", depth_m*0.40), _coat("primer"), _coat("emulsion"), _mat("dbm", depth_m*0.40), _coat("emulsion"), _mat("bc", depth_m*0.20)]


def full_boq(vol_result: dict, pothole_id: int = 1,
             cfg: PipelineConfig = CFG) -> dict:
    area_m2  = max(float(vol_result.get("area_m2",  0.001)), 0.001)
    depth_m  = float(vol_result.get("mean_depth_m", 0.02))
    depth_mm = float(vol_result.get("mean_depth_mm", depth_m * 1000))
    severity = _severity(depth_mm)
    layers   = _build_layers(vol_result.get("volume_m3", 0), area_m2, depth_m)
    df       = 1.0 + min(depth_m / 0.15, 2.0)
    equip    = [{"item":n,"cost":round(h*area_m2*df*r,0)} for n,h,r in EQUIP_SPEC]
    labour   = [{"item":n,"cost":round(h*area_m2*df*r,0)} for n,h,r in LABOUR_SPEC]
    mat_tot  = sum(l["cost_inr"] for l in layers)
    eq_tot   = sum(e["cost"]     for e in equip)
    lab_tot  = sum(l["cost"]     for l in labour)
    sub      = mat_tot + eq_tot + lab_tot + cfg.mobilisation_inr
    overhead = round(sub * cfg.overhead_pct, 0)
    pre_gst  = sub + overhead
    gst      = round(pre_gst * cfg.gst_pct, 0)
    grand    = pre_gst + gst
    return {**vol_result, "pothole_id":pothole_id, "severity_raw":severity,
            "severity": SEVERITY_MAP.get(severity, severity.lower()),
            "layers":layers, "equipment":equip, "labour":labour,
            "mat_total_inr":round(mat_tot,0), "eq_total_inr":round(eq_tot,0),
            "lab_total_inr":round(lab_tot,0), "mobilisation_inr":cfg.mobilisation_inr,
            "overhead_inr":overhead, "gst_inr":gst,
            "grand_total_inr":grand, "grand_total_usd":round(grand/cfg.usd_rate,2)}


# ---------------------------------------------------------------------------
# Severity colors (BGR for OpenCV)
# ---------------------------------------------------------------------------
SEV_BGR = {
    "low": (0, 220, 50),
    "moderate": (0, 215, 255),
    "severe": (0, 110, 255),
    "critical": (0, 0, 255),
}

# ---------------------------------------------------------------------------
# Core Pipeline
# ---------------------------------------------------------------------------

def _draw_annotations(frame: np.ndarray, seg_res, potholes: List[dict],
                      H: int, W: int) -> np.ndarray:
    """Draw colored mask overlays, contours, and info labels on a copy of the frame."""
    annotated = frame.copy()

    if seg_res.masks is None:
        return annotated

    for idx, (mask_t, pothole) in enumerate(
            zip(seg_res.masks.data.cpu().numpy(), potholes)):
        mask_r = cv2.resize(mask_t, (W, H), interpolation=cv2.INTER_LINEAR)
        mask_b = mask_r > 0.5
        sev = pothole["severity"]
        col = SEV_BGR.get(sev, (0, 220, 50))

        # Colored mask overlay
        overlay = annotated.copy()
        overlay[mask_b] = (overlay[mask_b] * 0.35
                           + np.array(col, dtype=np.float32) * 0.65).astype(np.uint8)
        annotated = overlay

        # Contours
        cnts, _ = cv2.findContours(mask_b.astype(np.uint8),
                                   cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        cv2.drawContours(annotated, cnts, -1, col, 2)

        # Info label box
        x1, y1, x2, y2 = pothole["bbox"]
        conf_score = pothole["conf"]
        lines = [
            f"#{pothole['id']} {pothole['severity_raw']}  conf:{conf_score:.2f}",
            f"Vol: {pothole['volume_litres']:.3f} L ({pothole['volume_cm3']:.0f} cm3)",
            f"Area: {pothole['area_m2']:.4f} m2  ({pothole['area_cm2']:.1f} cm2)",
            f"Depth: {pothole['mean_depth_mm']:.1f} mm avg / {pothole['max_depth_mm']:.1f} mm max",
            f"Cost: Rs{pothole['grand_total_inr']:,.0f}  (~${pothole['grand_total_usd']:.1f})",
        ]
        fnt = cv2.FONT_HERSHEY_SIMPLEX
        bw = max(cv2.getTextSize(l, fnt, 0.40, 1)[0][0] for l in lines) + 10
        bh = 15 * len(lines) + 8
        bx1 = max(x1, 0)
        by1 = max(y1 - bh - 4, 0)
        cv2.rectangle(annotated, (bx1, by1), (bx1 + bw, by1 + bh), col, -1)
        for j, ln in enumerate(lines):
            cv2.putText(annotated, ln, (bx1 + 4, by1 + 15 * (j + 1)),
                        fnt, 0.40, (255, 255, 255), 1, cv2.LINE_AA)

    return annotated


def analyse_image(image_path: str,
                  conf: float = 0.30,
                  iou: float = 0.50,
                  cfg: PipelineConfig = CFG) -> dict:
    """
    Full pothole analysis pipeline for a single image.
    Returns a dict compatible with the existing detection service schema.
    Also generates and saves an annotated image alongside the original.
    """
    seg_model = _load_seg_model()
    frame = cv2.imread(image_path)
    if frame is None:
        raise FileNotFoundError(f"Cannot read image: {image_path}")

    H, W = frame.shape[:2]
    t0 = time.time()

    # — Segmentation —
    seg_res = seg_model.predict(source=frame, imgsz=cfg.yolo_imgsz,
                                conf=conf, iou=iou, verbose=False)[0]

    # — Depth —
    depth_raw = predict_depth(frame)
    scale_s, offset_t = _heuristic_calibration(depth_raw, cfg)

    potholes: List[dict] = []

    if seg_res.masks is not None:
        for idx, (mask_t, box) in enumerate(
                zip(seg_res.masks.data.cpu().numpy(), seg_res.boxes)):
            conf_score = float(box.conf[0])
            mask_r = cv2.resize(mask_t, (W, H), interpolation=cv2.INTER_LINEAR)
            mask_b = mask_r > 0.5
            if mask_b.sum() < cfg.min_mask_pixels:
                continue

            vol = compute_volume(depth_raw, mask_b, scale_s, offset_t, H, W, cfg)
            boq = full_boq(vol, pothole_id=idx + 1, cfg=cfg)

            # Extract bbox [x1, y1, x2, y2]
            x1, y1, x2, y2 = map(int, box.xyxy[0].cpu().numpy())

            pothole = {
                "id": idx + 1,
                "bbox": [x1, y1, x2, y2],
                "conf": round(conf_score, 3),
                # Depth
                "depth_m": boq["mean_depth_m"],
                "mean_depth_m": boq["mean_depth_m"],
                "max_depth_m": boq["max_depth_m"],
                "mean_depth_mm": boq["mean_depth_mm"],
                "max_depth_mm": boq["max_depth_mm"],
                # Volume
                "volume_m3": boq["volume_m3"],
                "volume_litres": boq["volume_litres"],
                "volume_cm3": boq["volume_cm3"],
                # Area
                "area_m2": boq["area_m2"],
                "area_cm2": boq["area_cm2"],
                # Severity
                "severity": boq["severity"],
                "severity_raw": boq["severity_raw"],
                # Cost
                "cost_estimate_inr": boq["grand_total_inr"],
                "grand_total_inr": boq["grand_total_inr"],
                "grand_total_usd": boq["grand_total_usd"],
                # BoQ breakdown
                "layers": boq["layers"],
                "equipment": boq["equipment"],
                "labour": boq["labour"],
                "mat_total_inr": boq["mat_total_inr"],
                "eq_total_inr": boq["eq_total_inr"],
                "lab_total_inr": boq["lab_total_inr"],
                "mobilisation_inr": boq["mobilisation_inr"],
                "overhead_inr": boq["overhead_inr"],
                "gst_inr": boq["gst_inr"],
                # Legacy compat
                "severity_score": {"low": 1, "moderate": 2, "severe": 3, "critical": 4}.get(boq["severity"], 1),
                "pdv": round(boq["mean_depth_m"] * boq["volume_m3"] * 1e6, 3),
            }
            potholes.append(pothole)

    elapsed = time.time() - t0

    # — Generate and save annotated image —
    annotated_path = None
    if potholes:
        annotated = _draw_annotations(frame, seg_res, potholes, H, W)
        p = Path(image_path)
        annotated_path = str(p.parent / f"{p.stem}_annotated{p.suffix}")
        cv2.imwrite(annotated_path, annotated)

    # Determine overall severity
    if potholes:
        sev_order = {"low": 0, "moderate": 1, "severe": 2, "critical": 3}
        overall_sev = max(potholes, key=lambda x: sev_order.get(x["severity"], 0))["severity"]
    else:
        overall_sev = "low"

    total_cost = sum(p["grand_total_inr"] for p in potholes)
    total_vol = sum(p["volume_m3"] for p in potholes)

    # Free GPU memory
    if _get_device() == "cuda":
        torch.cuda.empty_cache()

    return {
        "potholes": potholes,
        "total_potholes": len(potholes),
        "total_volume_m3": round(total_vol, 4),
        "severity_summary": overall_sev,
        "total_cost_estimate_inr": round(total_cost, 2),
        "processing_time_ms": round(elapsed * 1000),
        "annotated_image_path": annotated_path,
        "stub": False,
    }
