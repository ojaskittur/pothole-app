from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str
    secret_key: str
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 30
    upload_dir: str = "./uploads"
    ml_stub_enabled: bool = True

    # ML model paths
    yolo_weights_path: str = "./models/weights/yolo_pothole_seg.pt"
    depth_weights_path: str = "./models/weights/depth_anything_v2_vits.pth"
    depth_repo_path: str = "./models/Depth-Anything-V2"
    depth_encoder: str = "vits"  # vits, vitb, or vitl

    class Config:
        env_file = ".env"


settings = Settings()
