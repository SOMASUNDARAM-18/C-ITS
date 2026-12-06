from pydantic_settings import BaseSettings
from pydantic import model_validator
from typing import List


class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    MONGO_URI: str = "mongodb://localhost:27017"
    MONGO_DB_NAME: str = "citsx"

    JWT_SECRET_KEY: str = "insecure-dev-secret-change-me"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    CORS_ORIGINS: str = "http://localhost:5173"

    COMM_RADIUS_METERS: float = 500.0

    class Config:
        env_file = ".env"

    @model_validator(mode="after")
    def validate_production_settings(self):
        if self.ENVIRONMENT.strip().lower() != "production":
            return self

        if self.MONGO_URI in ("mongodb://localhost:27017", "mongodb://127.0.0.1:27017"):
            raise ValueError("MONGO_URI must point to a persistent database in production")

        if self.JWT_SECRET_KEY == "insecure-dev-secret-change-me" or len(self.JWT_SECRET_KEY) < 32:
            raise ValueError("JWT_SECRET_KEY must contain at least 32 characters in production")

        if not self.cors_origins_list or any(
            not origin.startswith("https://") for origin in self.cors_origins_list
        ):
            raise ValueError("CORS_ORIGINS must contain HTTPS origins in production")

        return self

    @property
    def cors_origins_list(self) -> List[str]:
        origins = [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        return [
            origin if "://" in origin else f"https://{origin}"
            for origin in origins
        ]


settings = Settings()
