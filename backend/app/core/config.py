from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    DATABASE_URL: str = "sqlite:///./hospital.db"
    APP_NAME: str = "Cuure.health API"
    DEBUG: bool = False
    LOG_LEVEL: str = "INFO"

    # Auth — signing key for provider session tokens.
    # Leave empty only in local dev: a random key is generated per process,
    # which invalidates all issued tokens on restart.
    SECRET_KEY: str = ""
    ACCESS_TOKEN_TTL_SECONDS: int = 60 * 60 * 12

    # Google OAuth — comma-separated list of allowed Google OAuth client IDs
    # used as accepted audiences when verifying Google ID tokens.
    GOOGLE_OAUTH_CLIENT_IDS: str = ""

    # SMTP — required for booking confirmation emails
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_USE_TLS: bool = True
    SMTP_FROM: str = ""


settings = Settings()
