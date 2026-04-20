from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.detection import ReportResponse
from app.services import report_service
from app.utils.jwt import get_current_user

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.post(
    "/generate/{detection_id}",
    response_model=ReportResponse,
    status_code=status.HTTP_201_CREATED,
)
def generate_report(
    detection_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = report_service.generate_report(db, detection_id, current_user.id)
    return report


@router.get("/{report_id}", response_model=ReportResponse)
def get_report(
    report_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return report_service.get_report(db, report_id, current_user.id)


@router.get("/detection/{detection_id}", response_model=ReportResponse)
def get_report_by_detection(
    detection_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return report_service.get_report_by_detection(db, detection_id, current_user.id)
