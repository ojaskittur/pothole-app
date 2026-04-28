import random
import time

from app.config import settings


def process(image_path: str) -> dict:
    if settings.ml_stub_enabled:
        return _mock_process(image_path)
    return _real_process(image_path)


def _mock_process(image_path: str) -> dict:
    time.sleep(0.5)  # simulate processing
    n = random.randint(1, 3)
    potholes = []
    severity_levels = ["low", "moderate", "severe", "critical"]
    total_cost = 0
    for i in range(n):
        vol = round(random.uniform(0.002, 0.05), 4)
        cost = round(vol * 180000, 2)  # rough INR cost model
        sev = random.choice(severity_levels)
        total_cost += cost
        potholes.append(
            {
                "id": i + 1,
                "bbox": [
                    random.randint(50, 200),
                    random.randint(50, 200),
                    random.randint(250, 450),
                    random.randint(250, 450),
                ],
                "depth_m": round(random.uniform(0.05, 0.25), 3),
                "volume_m3": vol,
                "severity": sev,
                "severity_score": severity_levels.index(sev) + 1,
                "cost_estimate_inr": cost,
                "pdv": round(random.uniform(0.1, 1.0), 3),
            }
        )
    overall_sev = max(potholes, key=lambda x: x["severity_score"])["severity"]
    return {
        "potholes": potholes,
        "total_potholes": n,
        "total_volume_m3": round(sum(p["volume_m3"] for p in potholes), 4),
        "severity_summary": overall_sev,
        "total_cost_estimate_inr": round(total_cost, 2),
        "processing_time_ms": random.randint(300, 900),
        "stub": True,
    }


def _real_process(image_path: str) -> dict:
    from app.services.ml_service import analyse_image
    return analyse_image(image_path)
