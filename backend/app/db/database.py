import os
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# Try importing settings (optional)
try:
    from app.core.config import settings
    SETTINGS_AVAILABLE = True
except ImportError:
    SETTINGS_AVAILABLE = False

# Load env from both project root and backend folder
ROOT_ENV_PATH = Path(__file__).resolve().parents[3] / ".env"
BACKEND_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(ROOT_ENV_PATH)
load_dotenv(BACKEND_ENV_PATH)

# Unified DATABASE_URL logic
if SETTINGS_AVAILABLE and getattr(settings, "DATABASE_URL", None):
    DATABASE_URL = settings.DATABASE_URL
else:
    DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./medical_app.db")

print("DATABASE_URL:", DATABASE_URL)

# SQLite special config
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

# SINGLE engine (important)
engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True
)

# SINGLE session
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Base
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()