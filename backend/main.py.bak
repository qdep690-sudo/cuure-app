from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.core.config import settings
from app.db.database import Base, engine

# routers (merge both)
from app.controllers.availability_controller import router as doctors_router
from app.controllers.bookings_controller import router as bookings_router

from app.controllers import (
    doctor_controller,
    patient_controller,
    prescription_controller,
    document_controller,
)


# ---------------- DB Migration Helper ----------------

def _ensure_required_columns():
    """Backfill new columns for existing DBs."""
    dialect = engine.dialect.name

    with engine.begin() as conn:
        inspector = inspect(conn)
        tables = set(inspector.get_table_names())

        if "doctors" not in tables:
            return

        columns = {col["name"] for col in inspector.get_columns("doctors")}

        if "email" not in columns:
            conn.execute(text("ALTER TABLE doctors ADD COLUMN email VARCHAR NOT NULL DEFAULT ''"))

        if "available_from" not in columns:
            if dialect == "postgresql":
                conn.execute(text(
                    "ALTER TABLE doctors ADD COLUMN available_from TIME WITHOUT TIME ZONE NOT NULL DEFAULT '09:00:00'"
                ))
            else:
                conn.execute(text(
                    "ALTER TABLE doctors ADD COLUMN available_from TIME NOT NULL DEFAULT '09:00:00'"
                ))

        if "available_to" not in columns:
            if dialect == "postgresql":
                conn.execute(text(
                    "ALTER TABLE doctors ADD COLUMN available_to TIME WITHOUT TIME ZONE NOT NULL DEFAULT '18:00:00'"
                ))
            else:
                conn.execute(text(
                    "ALTER TABLE doctors ADD COLUMN available_to TIME NOT NULL DEFAULT '18:00:00'"
                ))

        if "appointment_requests" in tables:
            appt_columns = {col["name"] for col in inspector.get_columns("appointment_requests")}
            if "patient_email" not in appt_columns:
                conn.execute(text(
                    "ALTER TABLE appointment_requests ADD COLUMN patient_email VARCHAR NOT NULL DEFAULT ''"
                ))


# ---------------- App Setup ----------------

Base.metadata.create_all(bind=engine)
_ensure_required_columns()

app = FastAPI(
    title=settings.APP_NAME if hasattr(settings, "APP_NAME") else "Medical App API",
    debug=getattr(settings, "DEBUG", False),
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------- Routers ----------------

# old routes
app.include_router(doctors_router)
app.include_router(bookings_router)

# # new modular routes
# app.include_router(doctor_controller.router, prefix="/api/v1")
app.include_router(patient_controller.router, prefix="/api")
app.include_router(prescription_controller.router, prefix="/api")
app.include_router(document_controller.router, prefix="/api")


# ---------------- Health ----------------

@app.get("/")
def health_check():
    return {
        "status": "ok",
        "app": getattr(settings, "APP_NAME", "medical-app")
    }