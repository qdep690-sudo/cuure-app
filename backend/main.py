from dotenv import load_dotenv

load_dotenv()

import logging
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text

from app.core.config import settings, validate_production_settings
validate_production_settings()
from app.core.logging_config import setup_logging, get_logger

setup_logging(settings.LOG_LEVEL if not settings.DEBUG else "DEBUG")
logger = get_logger("main")

from app.core.request_logging import RequestLoggingMiddleware
from app.core.rate_limit import RateLimitMiddleware, RateLimitRule
from app.core.security_headers import SecurityHeadersMiddleware
from app.db.database import Base, engine

from app.controllers.availability_controller import router as doctors_router
from app.controllers.providers_controller import router as providers_router
from app.controllers.bookings_controller import router as bookings_router
from app.controllers.nurse_controller import router as nurses_router
from app.controllers.identity_controller import router as identity_router
from app.controllers.admin_controller import router as admin_router
from app.controllers.doctor_schedule_controller import router as doctor_schedule_router
from app.controllers import (
    patient_controller,
    prescription_controller,
    document_controller,
    health_story_controller,
    privacy_controller,
)

# Import models so Base.metadata.create_all registers tables
from app.models import doctor as _doctor_model  # noqa: F401
from app.models import nurse as _nurse_model  # noqa: F401
from app.models import nurse_booking as _nurse_booking_model  # noqa: F401
from app.models import doctor_slot as _doctor_slot_model  # noqa: F401
from app.models import doctor_weekly_slot as _doctor_weekly_slot_model  # noqa: F401
from app.models import doctor_day_override as _doctor_day_override_model  # noqa: F401
from app.models import patient as _patient_model  # noqa: F401
from app.models import prescription as _prescription_model  # noqa: F401
from app.models import document as _document_model  # noqa: F401
from app.models import AppointmentRequest as _appointment_request_model  # noqa: F401
from app.models import privacy as _privacy_model  # noqa: F401

def _ensure_required_columns():
    """Backfill new columns for existing DBs."""
    dialect = engine.dialect.name
    logger.info("Ensuring required DB columns (dialect=%s)", dialect)

    with engine.begin() as conn:
        inspector = inspect(conn)
        tables = set(inspector.get_table_names())

        if "doctors" not in tables:
            logger.warning("doctors table missing - skipping column backfill")
            return

        columns = {col["name"] for col in inspector.get_columns("doctors")}
        added = []

        # Older DBs used "specialty"; models expect "specialization"
        if "specialization" not in columns and "specialty" in columns:
            if dialect == "postgresql":
                conn.execute(text("ALTER TABLE doctors RENAME COLUMN specialty TO specialization"))
            else:
                conn.execute(text("ALTER TABLE doctors RENAME COLUMN specialty TO specialization"))
            columns.discard("specialty")
            columns.add("specialization")
            added.append("doctors.specialty->specialization")
        elif "specialization" not in columns:
            conn.execute(text(
                "ALTER TABLE doctors ADD COLUMN specialization VARCHAR NOT NULL DEFAULT ''"
            ))
            columns.add("specialization")
            added.append("doctors.specialization")

        if "email" not in columns:
            conn.execute(text("ALTER TABLE doctors ADD COLUMN email VARCHAR NOT NULL DEFAULT ''"))
            columns.add("email")
            added.append("doctors.email")

        if "password_hash" not in columns:
            conn.execute(text("ALTER TABLE doctors ADD COLUMN password_hash VARCHAR"))
            columns.add("password_hash")
            added.append("doctors.password_hash")

        # Enforce one account per email, but never break a DB that already has duplicates.
        existing_indexes = {idx["name"] for idx in inspector.get_indexes("doctors")}
        if "ux_doctors_email" not in existing_indexes:
            duplicates = conn.execute(text(
                "SELECT COUNT(*) FROM (SELECT LOWER(email) AS e FROM doctors "
                "WHERE email IS NOT NULL GROUP BY LOWER(email) HAVING COUNT(*) > 1) d"
            )).scalar()
            if duplicates:
                logger.warning("Skipping unique doctors.email index - %s duplicate emails found", duplicates)
            else:
                conn.execute(text("CREATE UNIQUE INDEX ux_doctors_email ON doctors (email)"))
                added.append("doctors.email unique index")

        if "recommendation" not in columns:
            conn.execute(text(
                "ALTER TABLE doctors ADD COLUMN recommendation INTEGER NOT NULL DEFAULT 0"
            ))
            added.append("doctors.recommendation")

        if "clinic" not in columns:
            conn.execute(text("ALTER TABLE doctors ADD COLUMN clinic VARCHAR NOT NULL DEFAULT ''"))
            added.append("doctors.clinic")

        if "initials" not in columns:
            conn.execute(text("ALTER TABLE doctors ADD COLUMN initials VARCHAR NOT NULL DEFAULT ''"))
            added.append("doctors.initials")

        if "available_from" not in columns:
            if dialect == "postgresql":
                conn.execute(text(
                    "ALTER TABLE doctors ADD COLUMN available_from TIME WITHOUT TIME ZONE NOT NULL DEFAULT '09:00:00'"
                ))
            else:
                conn.execute(text(
                    "ALTER TABLE doctors ADD COLUMN available_from TIME NOT NULL DEFAULT '09:00:00'"
                ))
            added.append("doctors.available_from")

        if "available_to" not in columns:
            if dialect == "postgresql":
                conn.execute(text(
                    "ALTER TABLE doctors ADD COLUMN available_to TIME WITHOUT TIME ZONE NOT NULL DEFAULT '18:00:00'"
                ))
            else:
                conn.execute(text(
                    "ALTER TABLE doctors ADD COLUMN available_to TIME NOT NULL DEFAULT '18:00:00'"
                ))
            added.append("doctors.available_to")

        if "patients" in tables:
            patient_cols = {col["name"] for col in inspector.get_columns("patients")}
            if "phone_no" not in patient_cols and "phone" in patient_cols:
                if dialect == "postgresql":
                    conn.execute(text("ALTER TABLE patients RENAME COLUMN phone TO phone_no"))
                else:
                    conn.execute(text("ALTER TABLE patients RENAME COLUMN phone TO phone_no"))
                added.append("patients.phone->phone_no")
            elif "phone_no" not in patient_cols:
                conn.execute(text(
                    "ALTER TABLE patients ADD COLUMN phone_no VARCHAR NOT NULL DEFAULT ''"
                ))
                added.append("patients.phone_no")
            if "password_hash" not in patient_cols:
                conn.execute(text("ALTER TABLE patients ADD COLUMN password_hash VARCHAR"))
                added.append("patients.password_hash")
            if "privacy_onboarding_required" not in patient_cols:
                conn.execute(text(
                    "ALTER TABLE patients ADD COLUMN privacy_onboarding_required INTEGER NOT NULL DEFAULT 0"
                ))
                added.append("patients.privacy_onboarding_required")

        if "documents" in tables:
            document_cols = {col["name"] for col in inspector.get_columns("documents")}
            for col_name, col_sql in (
                ("storage_key", "ALTER TABLE documents ADD COLUMN storage_key VARCHAR NOT NULL DEFAULT ''"),
                ("scan_status", "ALTER TABLE documents ADD COLUMN scan_status VARCHAR NOT NULL DEFAULT 'pending'"),
                ("scan_started_at", "ALTER TABLE documents ADD COLUMN scan_started_at TIMESTAMP"),
                ("scanned_at", "ALTER TABLE documents ADD COLUMN scanned_at TIMESTAMP"),
                ("scan_result", "ALTER TABLE documents ADD COLUMN scan_result VARCHAR NOT NULL DEFAULT ''"),
                ("scanner_version", "ALTER TABLE documents ADD COLUMN scanner_version VARCHAR NOT NULL DEFAULT ''"),
                ("encrypted_at_rest", "ALTER TABLE documents ADD COLUMN encrypted_at_rest INTEGER NOT NULL DEFAULT 0"),
            ):
                if col_name not in document_cols:
                    conn.execute(text(col_sql))
                    added.append(f"documents.{col_name}")

        if "appointment_requests" in tables:
            appt_columns = {col["name"] for col in inspector.get_columns("appointment_requests")}
            if "patient_email" not in appt_columns:
                conn.execute(text(
                    "ALTER TABLE appointment_requests ADD COLUMN patient_email VARCHAR NOT NULL DEFAULT ''"
                ))
                added.append("appointment_requests.patient_email")
            if "symptoms" not in appt_columns:
                conn.execute(text(
                    "ALTER TABLE appointment_requests ADD COLUMN symptoms TEXT NOT NULL DEFAULT ''"
                ))
                added.append("appointment_requests.symptoms")
            for col_name, col_sql in (
                ("outcome", "ALTER TABLE appointment_requests ADD COLUMN outcome VARCHAR NOT NULL DEFAULT ''"),
                ("outcome_note", "ALTER TABLE appointment_requests ADD COLUMN outcome_note TEXT NOT NULL DEFAULT ''"),
                ("outcome_marked_by", "ALTER TABLE appointment_requests ADD COLUMN outcome_marked_by VARCHAR NOT NULL DEFAULT ''"),
                ("doctor_note", "ALTER TABLE appointment_requests ADD COLUMN doctor_note TEXT NOT NULL DEFAULT ''"),
                ("doctor_media_url", "ALTER TABLE appointment_requests ADD COLUMN doctor_media_url VARCHAR NOT NULL DEFAULT ''"),
                ("doctor_media_name", "ALTER TABLE appointment_requests ADD COLUMN doctor_media_name VARCHAR NOT NULL DEFAULT ''"),
                ("doctor_media_storage_key", "ALTER TABLE appointment_requests ADD COLUMN doctor_media_storage_key VARCHAR NOT NULL DEFAULT ''"),
                ("doctor_media_scan_status", "ALTER TABLE appointment_requests ADD COLUMN doctor_media_scan_status VARCHAR NOT NULL DEFAULT 'pending'"),
                ("doctor_media_scanned_at", "ALTER TABLE appointment_requests ADD COLUMN doctor_media_scanned_at TIMESTAMP"),
                ("doctor_media_scan_result", "ALTER TABLE appointment_requests ADD COLUMN doctor_media_scan_result TEXT NOT NULL DEFAULT ''"),
                ("doctor_media_scanner_version", "ALTER TABLE appointment_requests ADD COLUMN doctor_media_scanner_version VARCHAR NOT NULL DEFAULT ''"),
                ("doctor_media_encrypted_at_rest", "ALTER TABLE appointment_requests ADD COLUMN doctor_media_encrypted_at_rest INTEGER NOT NULL DEFAULT 0"),
                ("reschedule_notice", "ALTER TABLE appointment_requests ADD COLUMN reschedule_notice VARCHAR NOT NULL DEFAULT ''"),
                ("location_lat", "ALTER TABLE appointment_requests ADD COLUMN location_lat VARCHAR NOT NULL DEFAULT ''"),
                ("location_lng", "ALTER TABLE appointment_requests ADD COLUMN location_lng VARCHAR NOT NULL DEFAULT ''"),
                ("location_label", "ALTER TABLE appointment_requests ADD COLUMN location_label VARCHAR NOT NULL DEFAULT ''"),
            ):
                if col_name not in appt_columns:
                    conn.execute(text(col_sql))
                    added.append(f"appointment_requests.{col_name}")
                    appt_columns.add(col_name)

        if "nurse_bookings" in tables:
            nurse_bk_cols = {col["name"] for col in inspector.get_columns("nurse_bookings")}
            if "care_needs" not in nurse_bk_cols:
                conn.execute(text(
                    "ALTER TABLE nurse_bookings ADD COLUMN care_needs TEXT NOT NULL DEFAULT ''"
                ))
                added.append("nurse_bookings.care_needs")
            if "care_package" not in nurse_bk_cols:
                conn.execute(text(
                    "ALTER TABLE nurse_bookings ADD COLUMN care_package VARCHAR NOT NULL DEFAULT 'Single visit'"
                ))
                added.append("nurse_bookings.care_package")
            if "patient_age" not in nurse_bk_cols:
                conn.execute(text(
                    "ALTER TABLE nurse_bookings ADD COLUMN patient_age VARCHAR NOT NULL DEFAULT ''"
                ))
                added.append("nurse_bookings.patient_age")
            if "patient_address" not in nurse_bk_cols:
                conn.execute(text(
                    "ALTER TABLE nurse_bookings ADD COLUMN patient_address TEXT NOT NULL DEFAULT ''"
                ))
                added.append("nurse_bookings.patient_address")
            if "patient_notes" not in nurse_bk_cols:
                conn.execute(text(
                    "ALTER TABLE nurse_bookings ADD COLUMN patient_notes TEXT NOT NULL DEFAULT ''"
                ))
                added.append("nurse_bookings.patient_notes")

        for table_name in ("doctors", "nurses", "patients"):
            if table_name not in tables:
                continue

            table_columns = {col["name"] for col in inspector.get_columns(table_name)}
            if "password_hash" not in table_columns and table_name == "nurses":
                conn.execute(text("ALTER TABLE nurses ADD COLUMN password_hash VARCHAR"))
                added.append("nurses.password_hash")
                table_columns.add("password_hash")
            if "auth_provider" not in table_columns:
                conn.execute(text(
                    f"ALTER TABLE {table_name} ADD COLUMN auth_provider VARCHAR NOT NULL DEFAULT 'password'"
                ))
                added.append(f"{table_name}.auth_provider")
            if "google_id" not in table_columns:
                conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN google_id VARCHAR"))
                added.append(f"{table_name}.google_id")
            if "google_email_verified" not in table_columns:
                conn.execute(text(
                    f"ALTER TABLE {table_name} ADD COLUMN google_email_verified INTEGER NOT NULL DEFAULT 0"
                ))
                added.append(f"{table_name}.google_email_verified")
            if "oauth_verified_at" not in table_columns:
                conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN oauth_verified_at VARCHAR"))
                added.append(f"{table_name}.oauth_verified_at")

            if table_name == "doctors":
                doctor_verify_cols = (
                    ("license_number", "ALTER TABLE doctors ADD COLUMN license_number VARCHAR NOT NULL DEFAULT ''"),
                    ("license_document_url", "ALTER TABLE doctors ADD COLUMN license_document_url VARCHAR"),
                    ("license_document_name", "ALTER TABLE doctors ADD COLUMN license_document_name VARCHAR NOT NULL DEFAULT ''"),
                    ("license_document_storage_key", "ALTER TABLE doctors ADD COLUMN license_document_storage_key VARCHAR"),
                    ("license_document_scan_status", "ALTER TABLE doctors ADD COLUMN license_document_scan_status VARCHAR NOT NULL DEFAULT 'pending'"),
                    ("license_document_scanned_at", "ALTER TABLE doctors ADD COLUMN license_document_scanned_at TIMESTAMP"),
                    ("license_document_scan_result", "ALTER TABLE doctors ADD COLUMN license_document_scan_result VARCHAR NOT NULL DEFAULT ''"),
                    ("license_document_scanner_version", "ALTER TABLE doctors ADD COLUMN license_document_scanner_version VARCHAR NOT NULL DEFAULT ''"),
                    ("verification_status", "ALTER TABLE doctors ADD COLUMN verification_status VARCHAR NOT NULL DEFAULT 'approved'"),
                    ("verification_submitted_at", "ALTER TABLE doctors ADD COLUMN verification_submitted_at VARCHAR"),
                    ("verification_reviewed_at", "ALTER TABLE doctors ADD COLUMN verification_reviewed_at VARCHAR"),
                    ("verification_rejection_reason", "ALTER TABLE doctors ADD COLUMN verification_rejection_reason VARCHAR NOT NULL DEFAULT ''"),
                )

                for col_name, ddl in doctor_verify_cols:
                    if col_name not in table_columns:
                        conn.execute(text(ddl))
                        added.append(f"doctors.{col_name}")
                        table_columns.add(col_name)

            if table_name == "nurses":
                nurse_verify_cols = (
                    (
                        "verification_status",
                        "ALTER TABLE nurses ADD COLUMN verification_status VARCHAR NOT NULL DEFAULT 'pending'",
                    ),
                    (
                        "verification_submitted_at",
                        "ALTER TABLE nurses ADD COLUMN verification_submitted_at VARCHAR",
                    ),
                    (
                        "verification_reviewed_at",
                        "ALTER TABLE nurses ADD COLUMN verification_reviewed_at VARCHAR",
                    ),
                    (
                        "verification_rejection_reason",
                        "ALTER TABLE nurses ADD COLUMN verification_rejection_reason VARCHAR NOT NULL DEFAULT ''",
                    ),
                    (
                        "certificate_storage_key",
                        "ALTER TABLE nurses ADD COLUMN certificate_storage_key VARCHAR",
                    ),
                    (
                        "certificate_scan_status",
                        "ALTER TABLE nurses ADD COLUMN certificate_scan_status VARCHAR NOT NULL DEFAULT 'pending'",
                    ),
                    (
                        "certificate_scanned_at",
                        "ALTER TABLE nurses ADD COLUMN certificate_scanned_at TIMESTAMP",
                    ),
                    (
                        "certificate_scan_result",
                        "ALTER TABLE nurses ADD COLUMN certificate_scan_result VARCHAR NOT NULL DEFAULT ''",
                    ),
                    (
                        "certificate_scanner_version",
                        "ALTER TABLE nurses ADD COLUMN certificate_scanner_version VARCHAR NOT NULL DEFAULT ''",
                    ),
                )

                for col_name, ddl in nurse_verify_cols:
                    if col_name not in table_columns:
                        conn.execute(text(ddl))
                        added.append(f"nurses.{col_name}")
                        table_columns.add(col_name)

            index_names = {index["name"] for index in inspector.get_indexes(table_name)}
            google_index = f"ux_{table_name}_google_id"

            if google_index not in index_names:
                conn.execute(text(
                    f"CREATE UNIQUE INDEX {google_index} ON {table_name} (google_id)"
                ))
                added.append(f"{table_name}.google_id unique index")

        if "patients" in tables:
            patient_columns = {col["name"] for col in inspector.get_columns("patients")}
            if "email" not in patient_columns:
                conn.execute(text("ALTER TABLE patients ADD COLUMN email VARCHAR"))
                added.append("patients.email")

        # Nearby provider discovery columns
        geo_cols = (
            ("latitude", "ALTER TABLE {table} ADD COLUMN latitude FLOAT"),
            ("longitude", "ALTER TABLE {table} ADD COLUMN longitude FLOAT"),
            ("location_label", "ALTER TABLE {table} ADD COLUMN location_label VARCHAR NOT NULL DEFAULT ''"),
            ("qualification", "ALTER TABLE {table} ADD COLUMN qualification VARCHAR NOT NULL DEFAULT ''"),
            ("review_count", "ALTER TABLE {table} ADD COLUMN review_count INTEGER NOT NULL DEFAULT 0"),
            ("service_areas", "ALTER TABLE {table} ADD COLUMN service_areas TEXT NOT NULL DEFAULT '[]'"),
        )
        for table_name in ("doctors", "nurses"):
            if table_name not in tables:
                continue
            table_columns = {col["name"] for col in inspector.get_columns(table_name)}
            for col_name, ddl in geo_cols:
                if col_name not in table_columns:
                    conn.execute(text(ddl.format(table=table_name)))
                    added.append(f"{table_name}.{col_name}")

        if added:
            logger.info("Backfilled columns: %s", ", ".join(added))
        else:
            logger.info("DB schema columns already up to date")


def _redact_db_url(raw_url: str) -> str:
    """Redact DB credentials when emitting startup logs."""
    try:
        parts = urlsplit(raw_url)
        if not parts.netloc:
            return raw_url
        if "@" not in parts.netloc:
            return raw_url
        _, host = parts.netloc.rsplit("@", 1)
        return urlunsplit((parts.scheme, f"***:***@{host}", parts.path, parts.query, parts.fragment))
    except Exception:
        return "<redacted>"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("=" * 48)
    logger.info("Starting %s", settings.APP_NAME)
    logger.info("DEBUG=%s | LOG_LEVEL=%s", settings.DEBUG, settings.LOG_LEVEL)
    logger.info("DATABASE_URL=%s", _redact_db_url(settings.DATABASE_URL))
    smtp_ok = bool(settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD)
    logger.info("SMTP configured=%s (host=%s)", smtp_ok, settings.SMTP_HOST or "-")
    api_routes = [
        getattr(r, "path", None)
        for r in _app.routes
        if getattr(r, "path", "").startswith("/api") or getattr(r, "path", "") == "/health"
    ]
    logger.info("API routes ready (%s): %s", len(api_routes), ", ".join(sorted(set(filter(None, api_routes)))))
    logger.info("=" * 48)
    yield
    logger.info("Shutting down %s", settings.APP_NAME)


# Debug/dev environments bootstrapped their schema on every startup before this
# was gated behind RUN_SCHEMA_BOOTSTRAP; without it a pre-existing database is
# never migrated and the first ORM query crashes the process. Production keeps
# the opt-in gate and migrates via `alembic upgrade head` (see staging runbook).
if settings.RUN_SCHEMA_BOOTSTRAP or settings.DEBUG:
    if not settings.RUN_SCHEMA_BOOTSTRAP:
        logger.info("DEBUG mode: applying schema bootstrap (create tables + backfill columns)")
    else:
        logger.warning("RUN_SCHEMA_BOOTSTRAP is enabled; use versioned migrations for production")
    Base.metadata.create_all(bind=engine)
    _ensure_required_columns()


def _seed_weekly_schedules_on_startup():
    """Backward compat: give doctors who've never opened the new calendar screen a
    weekly template equivalent to their existing available_from/available_to window,
    so their booking behavior doesn't change until they customize it."""
    from app.db.database import SessionLocal
    from app.services.schedule_service import seed_all_missing_weekly_schedules

    db = SessionLocal()
    try:
        seed_all_missing_weekly_schedules(db)
    finally:
        db.close()


_seed_weekly_schedules_on_startup()


def _cors_allowed_origins() -> list[str]:
    origins = {
        origin.strip()
        for origin in settings.CORS_ALLOWED_ORIGINS.split(",")
        if origin.strip()
    }

    if settings.DEBUG:
        origins.update({
            "http://localhost:8081",
            "http://127.0.0.1:8081",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
        })

    return sorted(origins)


app = FastAPI(
    title=settings.APP_NAME,
    debug=settings.DEBUG,
    lifespan=lifespan,
)


@app.middleware("http")
async def protect_verification_uploads(request: Request, call_next):
    """Verification documents are served only through authenticated admin routes."""
    path = request.url.path
    if path.startswith("/uploads/"):
        return PlainTextResponse("Not found", status_code=404)
    return await call_next(request)


app.add_middleware(
    RateLimitMiddleware,
    rules=[
        RateLimitRule(method="POST", path_prefix="/api/admin/login", limit=20, window_seconds=15 * 60),
        RateLimitRule(method="POST", path_prefix="/api/doctors/login", limit=30, window_seconds=15 * 60),
        RateLimitRule(method="POST", path_prefix="/api/doctors/me/verification", limit=20, window_seconds=60 * 60),
        RateLimitRule(method="POST", path_prefix="/api/nurses/register", limit=20, window_seconds=60 * 60),
        RateLimitRule(method="POST", path_prefix="/api/bookings", limit=80, window_seconds=15 * 60),
        RateLimitRule(method="POST", path_prefix="/api/nurse-bookings", limit=80, window_seconds=15 * 60),
        RateLimitRule(method="POST", path_prefix="/api/account/delete-patient-data", limit=5, window_seconds=60 * 60),
        RateLimitRule(method="POST", path_prefix="/api/health-story/analyze", limit=30, window_seconds=15 * 60),
    ],
)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestLoggingMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_allowed_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(doctors_router)
app.include_router(providers_router)
app.include_router(bookings_router)
app.include_router(nurses_router)
app.include_router(identity_router)
app.include_router(admin_router)
app.include_router(doctor_schedule_router)
app.include_router(patient_controller.router, prefix="/api")
app.include_router(prescription_controller.router, prefix="/api")
app.include_router(document_controller.router, prefix="/api")
app.include_router(health_story_controller.router)
app.include_router(privacy_controller.router)
app.include_router(privacy_controller.admin_router)


@app.get("/health")
def health_check():
    logger.debug("Health check")
    return {"status": "ok", "app": settings.APP_NAME}


dist_dir = Path(__file__).resolve().parent / "dist"
if dist_dir.is_dir():
    app.mount("/", StaticFiles(directory=str(dist_dir), html=True), name="static")
    logger.info("Serving frontend static files from %s", dist_dir)
else:
    logger.warning("No frontend dist/ found - static mount skipped")


# Keep a named logger reference for uvicorn
logging.getLogger("cuure")
