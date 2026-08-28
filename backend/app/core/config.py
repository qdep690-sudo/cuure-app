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

    # Admin portal login — shared admin accounts (no admin DB table yet).
    # ADMIN_USERNAME/ADMIN_PASSWORD is the primary account; ADMIN_EXTRA_CREDENTIALS
    # holds additional "user:pass" pairs separated by commas, e.g. "a:pw1,b:pw2".
    # Override both via the environment for any non-local deployment.
    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = ""
    ADMIN_EXTRA_CREDENTIALS: str = "Sushmitha:Sushmitha@123,Nikhil:Nikhil@123"
    ADMIN_TOKEN_TTL_SECONDS: int = 60 * 60 * 8

    def admin_credentials(self) -> dict[str, str]:
        """All valid admin username -> password pairs."""
        creds: dict[str, str] = {}
        if self.ADMIN_USERNAME and self.ADMIN_PASSWORD:
            creds[self.ADMIN_USERNAME] = self.ADMIN_PASSWORD
        for pair in self.ADMIN_EXTRA_CREDENTIALS.split(","):
            pair = pair.strip()
            if not pair or ":" not in pair:
                continue
            user, _, pwd = pair.partition(":")
            user, pwd = user.strip(), pwd.strip()
            if user and pwd:
                creds[user] = pwd
        return creds

    # SMTP — required for booking confirmation emails
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_USE_TLS: bool = True
    SMTP_FROM: str = ""


settings = Settings()
