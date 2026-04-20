import os
import math
from uuid import UUID

from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.models.detection import Detection, DetectionStatus
from app.services import ml_stub
from app.utils.image import validate_image, save_image


async def create_detection(
    db: Session,
    user_id: UUID,
    image_file,
    location_lat: float | None = None,
    location_lng: float | None = None,
) -> Detection:
    # Validate and save image
    content = await validate_image(image_file)
    image_path = save_image(content, str(user_id))

    # Create detection record
    detection = Detection(
        user_id=user_id,
        image_path=image_path,
        status=DetectionStatus.pending,
        location_lat=location_lat,
        location_lng=location_lng,
    )
    db.add(detection)
    db.commit()
    db.refresh(detection)

    # Process with ML stub
    try:
        detection.status = DetectionStatus.processing
        db.commit()

        result = ml_stub.process(image_path)

        detection.status = DetectionStatus.completed
        detection.raw_result = result
        detection.total_potholes = result["total_potholes"]
        detection.severity_summary = result["severity_summary"]
        detection.total_cost_estimate = result["total_cost_estimate_inr"]
        db.commit()
        db.refresh(detection)
    except Exception:
        detection.status = DetectionStatus.failed
        db.commit()
        raise

    return detection


def get_detections(
    db: Session,
    user_id: UUID,
    page: int = 1,
    limit: int = 10,
    severity: str | None = None,
) -> dict:
    query = db.query(Detection).filter(Detection.user_id == user_id)

    if severity:
        query = query.filter(Detection.severity_summary == severity)

    total = query.count()
    pages = math.ceil(total / limit) if total > 0 else 1
    items = (
        query.order_by(Detection.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
        "pages": pages,
    }


def get_detection(db: Session, detection_id: UUID, user_id: UUID) -> Detection:
    detection = (
        db.query(Detection)
        .filter(Detection.id == detection_id, Detection.user_id == user_id)
        .first()
    )
    if not detection:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Detection not found"
        )
    return detection


def delete_detection(db: Session, detection_id: UUID, user_id: UUID) -> None:
    detection = get_detection(db, detection_id, user_id)

    # Remove image file
    if detection.image_path and os.path.exists(detection.image_path):
        os.remove(detection.image_path)

    db.delete(detection)
    db.commit()
