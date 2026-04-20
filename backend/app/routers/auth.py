import os
import uuid
import shutil
from pathlib import Path

from fastapi import APIRouter, Depends, UploadFile, File, status, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.user import UserCreate, UserResponse, Token, RefreshRequest
from app.services import auth_service
from app.utils.jwt import get_current_user
from app.models.user import User
from app.config import settings

router = APIRouter(prefix="/auth", tags=["Auth"])

PROFILE_PHOTOS_DIR = Path(settings.upload_dir) / "profile_photos"
PROFILE_PHOTOS_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_PHOTO_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/heic", "image/heif", "image/webp"}


def _user_response(user: User) -> dict:
    """Build response dict with profile_photo_url."""
    data = {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "created_at": user.created_at,
        "profile_photo_url": f"/auth/profile-photo/{user.id}" if user.profile_photo else None,
    }
    return data


@router.post("/signup", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def signup(user_data: UserCreate, db: Session = Depends(get_db)):
    user = auth_service.signup(db, user_data)
    return _user_response(user)


@router.post("/login", response_model=Token)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    return auth_service.login(db, form_data.username, form_data.password)


@router.post("/refresh")
def refresh(body: RefreshRequest):
    return auth_service.refresh_access_token(body.refresh_token)


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return _user_response(current_user)


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user)):
    return {"message": "logged out"}


@router.put("/profile-photo", response_model=UserResponse)
def upload_profile_photo(
    photo: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if photo.content_type not in ALLOWED_PHOTO_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid format. Expected JPEG, PNG, HEIC.",
        )

    # Delete old photo if exists
    if current_user.profile_photo:
        old_path = PROFILE_PHOTOS_DIR / current_user.profile_photo
        if old_path.exists():
            old_path.unlink()

    # Save new photo
    ext = photo.filename.rsplit(".", 1)[-1] if photo.filename else "jpg"
    filename = f"{current_user.id}_{uuid.uuid4().hex[:8]}.{ext}"
    filepath = PROFILE_PHOTOS_DIR / filename

    with open(filepath, "wb") as f:
        shutil.copyfileobj(photo.file, f)

    current_user.profile_photo = filename
    db.commit()
    db.refresh(current_user)

    return _user_response(current_user)


@router.get("/profile-photo/{user_id}")
def get_profile_photo(user_id: str):
    # Find the photo file
    for f in PROFILE_PHOTOS_DIR.iterdir():
        if f.name.startswith(user_id):
            return FileResponse(f, media_type="image/jpeg")
    raise HTTPException(status_code=404, detail="Photo not found")
