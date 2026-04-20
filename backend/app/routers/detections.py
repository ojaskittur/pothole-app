import os
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.detection import DetectionResponse, DetectionListResponse
from app.services import detection_service
from app.utils.jwt import get_current_user

router = APIRouter(prefix="/detections", tags=["Detections"])


def _detection_to_response(det) -> dict:
    return {
        "id": det.id,
        "status": det.status.value if hasattr(det.status, "value") else det.status,
        "total_potholes": det.total_potholes,
        "severity_summary": det.severity_summary,
        "total_cost_estimate": float(det.total_cost_estimate) if det.total_cost_estimate else None,
        "image_url": f"/detections/{det.id}/image",
        "result": det.raw_result,
        "location_lat": det.location_lat,
        "location_lng": det.location_lng,
        "created_at": det.created_at,
    }


@router.post("/upload", response_model=DetectionResponse, status_code=status.HTTP_201_CREATED)
async def upload_detection(
    image: UploadFile = File(...),
    location_lat: float | None = Form(None),
    location_lng: float | None = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    detection = await detection_service.create_detection(
        db=db,
        user_id=current_user.id,
        image_file=image,
        location_lat=location_lat,
        location_lng=location_lng,
    )
    return _detection_to_response(detection)


@router.get("/", response_model=DetectionListResponse)
def list_detections(
    page: int = 1,
    limit: int = 10,
    severity: str | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = detection_service.get_detections(db, current_user.id, page, limit, severity)
    result["items"] = [_detection_to_response(d) for d in result["items"]]
    return result


@router.get("/{detection_id}", response_model=DetectionResponse)
def get_detection(
    detection_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    detection = detection_service.get_detection(db, detection_id, current_user.id)
    return _detection_to_response(detection)


@router.get("/{detection_id}/image")
def get_detection_image(
    detection_id: UUID,
    db: Session = Depends(get_db),
):
    """Serve detection image without auth (UUID provides security)."""
    from app.models.detection import Detection
    from fastapi import HTTPException

    detection = db.query(Detection).filter(Detection.id == detection_id).first()
    if not detection or not detection.image_path or not os.path.exists(detection.image_path):
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(detection.image_path, media_type="image/jpeg")


@router.delete("/{detection_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_detection(
    detection_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    detection_service.delete_detection(db, detection_id, current_user.id)
