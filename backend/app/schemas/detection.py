from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel


class DetectionResponse(BaseModel):
    id: UUID
    status: str
    total_potholes: int | None = None
    severity_summary: str | None = None
    total_cost_estimate: float | None = None
    image_url: str | None = None
    result: dict[str, Any] | None = None
    location_lat: float | None = None
    location_lng: float | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class DetectionListResponse(BaseModel):
    items: list[DetectionResponse]
    total: int
    page: int
    limit: int
    pages: int


class ReportResponse(BaseModel):
    id: UUID
    detection_id: UUID
    report_data: dict[str, Any] | None = None
    generated_at: datetime

    model_config = {"from_attributes": True}
