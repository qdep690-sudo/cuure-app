from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = "sqlite:///./hospital.db"
    APP_NAME: str = "Cuure.health API"
    APP_TIMEZONE: str = "Asia/Kolkata"
    DEBUG: bool = False
    LOG_LEVEL: str = "INFO"

    # Auth — signing key for provider session tokens.
    # Leave empty only in local dev: a random key is generated per process,
    # which invalidates all issued tokens on restart.
    SECRET_KEY: str = ""
    ACCESS_TOKEN_TTL_SECONDS: int = 60 * 60 * 12

    # Google OAuth confidential-client credentials and redirect URIs.
    GOOGLE_WEB_CLIENT_ID: str = ""
    GOOGLE_WEB_CLIENT_SECRET: str = ""
    GOOGLE_WEB_REDIRECT_URI: str = ""
    GOOGLE_ANDROID_CLIENT_ID: str = ""
    GOOGLE_ANDROID_REDIRECT_URI: str = ""
    GOOGLE_IOS_CLIENT_ID: str = ""
    GOOGLE_IOS_REDIRECT_URI: str = ""
    # Extra redirect URIs (comma separated) the apps may use, e.g. a staging web origin.
    # The client reports the redirect URI it used; the token exchange must repeat it exactly.
    GOOGLE_EXTRA_REDIRECT_URIS: str = ""

    # Gemini health-story analysis is performed server-side only.
    GEMINI_API_KEY: str = ""
    MEDICAL_STORAGE_ROOT: str = str(Path(__file__).resolve().parents[2] / "private-medical-storage")
    MEDICAL_STORAGE_BACKEND: str = "local"
    MEDICAL_STORAGE_S3_BUCKET: str = ""
    MEDICAL_STORAGE_PRESIGNED_TTL_SECONDS: int = 300
    MEDICAL_STORAGE_ENCRYPTION_KEY: str = ""
    MEDICAL_STORAGE_ENCRYPTION_REQUIRED: bool = False
    DOCUMENT_SCANNER_MODE: str = "disabled"
    AWS_REGION: str = ""
    MEDICAL_STORAGE_KMS_KEY_ID: str = ""
    CLAMAV_HOST: str = "127.0.0.1"
    CLAMAV_PORT: int = 3310
    CLAMAV_TIMEOUT_SECONDS: int = 20
    CLAMAV_VERSION: str = ""
    RUN_SCHEMA_BOOTSTRAP: bool = False

    # Admin portal login — credentials must be supplied by the server environment.
    SUSHMITHA_ADMIN_PASSWORD: str = ""
    NIKHIL_ADMIN_PASSWORD: str = ""
    ADMIN_TOKEN_TTL_SECONDS: int = 60 * 60 * 8
    # Serviceability: path to a GeoJSON file of service zones. Empty = app/data/service_zones.geojson.
    SERVICE_ZONES_FILE: str = ""
    # When true, patient bookings must carry coordinates inside a service zone.
    REQUIRE_BOOKING_LOCATION: bool = False
    CORS_ALLOWED_ORIGINS: str = "https://admin.cuurehealth.co.in,https://cuurehealth.co.in,https://www.cuurehealth.co.in"

    def admin_credentials(self) -> dict[str, str]:
        """Return only the two authorized admin accounts."""
        return {
            username: password
            for username, password in (
                ("Sushmitha", self.SUSHMITHA_ADMIN_PASSWORD),
                ("Nikhil", self.NIKHIL_ADMIN_PASSWORD),
            )
            if password.strip()
        }

    # SMTP — required for booking confirmation emails
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_USE_TLS: bool = True
    SMTP_FROM: str = ""


settings = Settings()


def validate_production_settings() -> None:
    """Fail closed when production is started without required security settings."""
    if settings.DEBUG:
        return
    missing = []
    if not settings.SECRET_KEY.strip():
        missing.append("SECRET_KEY")
    if not settings.admin_credentials():
        missing.append("SUSHMITHA_ADMIN_PASSWORD or NIKHIL_ADMIN_PASSWORD")
    if not settings.CORS_ALLOWED_ORIGINS.strip():
        missing.append("CORS_ALLOWED_ORIGINS")
    for name in (
        "GOOGLE_WEB_CLIENT_ID",
        "GOOGLE_WEB_CLIENT_SECRET",
        "GOOGLE_WEB_REDIRECT_URI",
        "GOOGLE_ANDROID_CLIENT_ID",
        "GOOGLE_ANDROID_REDIRECT_URI",
        "GEMINI_API_KEY",
    ):
        if not getattr(settings, name).strip():
            missing.append(name)
    if settings.MEDICAL_STORAGE_ENCRYPTION_REQUIRED and not settings.MEDICAL_STORAGE_ENCRYPTION_KEY.strip():
        missing.append("MEDICAL_STORAGE_ENCRYPTION_KEY")
    if not settings.DEBUG and settings.MEDICAL_STORAGE_BACKEND != "s3":
        missing.append("MEDICAL_STORAGE_BACKEND (s3 required for production)")
    if settings.MEDICAL_STORAGE_BACKEND == "s3":
        if not settings.MEDICAL_STORAGE_S3_BUCKET.strip():
            missing.append("MEDICAL_STORAGE_S3_BUCKET")
        if not settings.MEDICAL_STORAGE_KMS_KEY_ID.strip():
            missing.append("MEDICAL_STORAGE_KMS_KEY_ID")
        if not settings.AWS_REGION.strip():
            missing.append("AWS_REGION")
    if settings.DOCUMENT_SCANNER_MODE in {"disabled", "synthetic_test"}:
        missing.append("DOCUMENT_SCANNER_MODE (real production scanner required)")
    if missing:
        raise RuntimeError(f"Missing required production settings: {', '.join(missing)}")
