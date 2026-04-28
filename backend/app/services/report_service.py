from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.models.detection import Detection, Report


def generate_report(db: Session, detection_id: UUID, user_id: UUID) -> Report:
    detection = (
        db.query(Detection)
        .filter(Detection.id == detection_id, Detection.user_id == user_id)
        .first()
    )
    if not detection:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Detection not found"
        )

    if detection.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Detection is not yet completed",
        )

    # Check if report already exists
    existing = (
        db.query(Report).filter(Report.detection_id == detection_id).first()
    )
    if existing:
        return existing

    raw = detection.raw_result or {}
    potholes = raw.get("potholes", [])

    # Build severity breakdown
    severity_breakdown = {}
    for p in potholes:
        sev = p.get("severity", "unknown")
        severity_breakdown[sev] = severity_breakdown.get(sev, 0) + 1

    # Recommendations based on severity
    HIGH_SEVERITY = {"severe", "critical", "High", "Critical"}
    recommendations = []
    for p in potholes:
        pid = p.get("id", p.get("pothole_id", "?"))
        sev = p.get("severity", "unknown")
        depth_mm = p.get("mean_depth_mm", p.get("depth_m", 0) * 1000 if p.get("depth_m") else 0)

        if sev in HIGH_SEVERITY:
            recommendations.append(
                f"Immediate patching required for pothole #{pid} "
                f"(severity: {sev}, depth: {depth_mm:.1f}mm)"
            )
        else:
            recommendations.append(
                f"Schedule routine maintenance for pothole #{pid} "
                f"(severity: {sev})"
            )

    # BoQ summary (from real ML data)
    total_mat = sum(p.get("mat_total_inr", 0) for p in potholes)
    total_eq = sum(p.get("eq_total_inr", 0) for p in potholes)
    total_lab = sum(p.get("lab_total_inr", 0) for p in potholes)
    total_grand = sum(p.get("grand_total_inr", p.get("cost_estimate_inr", 0)) for p in potholes)

    report_data = {
        "title": "Pothole Inspection Report",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "summary": {
            "total_potholes": raw.get("total_potholes", 0),
            "severity_breakdown": severity_breakdown,
            "total_volume_m3": raw.get("total_volume_m3", 0),
            "total_cost_estimate_inr": raw.get("total_cost_estimate_inr", 0),
            "cost_breakdown": {
                "materials_inr": total_mat,
                "equipment_inr": total_eq,
                "labour_inr": total_lab,
                "grand_total_inr": total_grand,
            },
        },
        "potholes": potholes,
        "recommendations": recommendations,
    }

    report = Report(
        detection_id=detection_id,
        user_id=user_id,
        report_data=report_data,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


def get_report(db: Session, report_id: UUID, user_id: UUID) -> Report:
    report = (
        db.query(Report)
        .filter(Report.id == report_id, Report.user_id == user_id)
        .first()
    )
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Report not found"
        )
    return report


def get_report_by_detection(db: Session, detection_id: UUID, user_id: UUID) -> Report:
    report = (
        db.query(Report)
        .filter(Report.detection_id == detection_id, Report.user_id == user_id)
        .first()
    )
    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Report not found"
        )
    return report
