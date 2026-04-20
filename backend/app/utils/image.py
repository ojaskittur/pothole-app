import os
import uuid

from fastapi import HTTPException, UploadFile

from app.config import settings

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/heic", "image/heif", "image/webp"}
MAX_FILE_SIZE = 20 * 1024 * 1024  # 20MB


async def validate_image(file: UploadFile) -> bytes:
    """Validate image format and size, return file bytes."""
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid image format. Allowed: JPEG, PNG, HEIC. Got: {file.content_type}",
        )

    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail=f"Image too large. Maximum size is 20MB. Got: {len(content) / (1024*1024):.1f}MB",
        )

    return content


def save_image(content: bytes, user_id: str) -> str:
    """Save image to uploads directory, return relative path."""
    user_dir = os.path.join(settings.upload_dir, str(user_id))
    os.makedirs(user_dir, exist_ok=True)

    filename = f"{uuid.uuid4()}.jpg"
    filepath = os.path.join(user_dir, filename)

    with open(filepath, "wb") as f:
        f.write(content)

    return filepath
