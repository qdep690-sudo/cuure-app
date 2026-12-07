"""Add privacy onboarding and document scan lifecycle columns.

Revision ID: 20260301_privacy_lifecycle
Revises:
"""
from alembic import op
from alembic import context
import sqlalchemy as sa
from sqlalchemy import inspect
from sqlalchemy.schema import CreateIndex, CreateTable

from app.db.database import Base

revision = "20260301_privacy_lifecycle"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    if context.is_offline_mode():
        _render_offline_schema()
        return
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind, checkfirst=True)
    inspector = inspect(bind)

    additions = {
        "patients": [
            ("privacy_onboarding_required", sa.Integer(), False, "0"),
        ],
        "appointment_requests": [
            ("doctor_media_storage_key", sa.String(), False, ""),
            ("doctor_media_scan_status", sa.String(), False, "pending"),
            ("doctor_media_scanned_at", sa.DateTime(), True, None),
            ("doctor_media_scan_result", sa.Text(), False, ""),
            ("doctor_media_scanner_version", sa.String(), False, ""),
            ("doctor_media_encrypted_at_rest", sa.Integer(), False, "0"),
        ],
        "documents": [
            ("storage_key", sa.String(), False, ""),
            ("scan_status", sa.String(), False, "pending"),
            ("scan_started_at", sa.DateTime(), True, None),
            ("scanned_at", sa.DateTime(), True, None),
            ("scan_result", sa.String(), False, ""),
            ("scanner_version", sa.String(), False, ""),
            ("encrypted_at_rest", sa.Integer(), False, "0"),
        ],
        "doctors": [
            ("license_document_storage_key", sa.String(), True, None),
            ("license_document_scan_status", sa.String(), False, "pending"),
            ("license_document_scanned_at", sa.DateTime(), True, None),
            ("license_document_scan_result", sa.String(), False, ""),
            ("license_document_scanner_version", sa.String(), False, ""),
        ],
        "nurses": [
            ("certificate_storage_key", sa.String(), True, None),
            ("certificate_scan_status", sa.String(), False, "pending"),
            ("certificate_scanned_at", sa.DateTime(), True, None),
            ("certificate_scan_result", sa.String(), False, ""),
            ("certificate_scanner_version", sa.String(), False, ""),
        ],
    }
    for table, columns in additions.items():
        existing = {column["name"] for column in inspector.get_columns(table)}
        for name, column_type, nullable, default in columns:
            if name in existing:
                continue
            kwargs = {"nullable": nullable}
            if default is not None:
                kwargs["server_default"] = sa.text(f"'{default}'")
            op.add_column(table, sa.Column(name, column_type, **kwargs))
    # SQLite cannot alter an existing table to add constraints. Production is
    # PostgreSQL; its migration path applies the database-level checks.
    if context.get_context().dialect.name != "sqlite":
        checks = [
            ("consent_records", "ck_consent_granted", "granted IN (0, 1)"),
            ("privacy_requests", "ck_privacy_request_type", "request_type IN ('access', 'correction', 'deletion')"),
            ("privacy_requests", "ck_privacy_request_status", "status IN ('submitted', 'in_review', 'approved', 'rejected', 'completed', 'failed')"),
            ("security_incidents", "ck_incident_severity", "severity IN ('low', 'medium', 'high', 'critical')"),
            ("security_incidents", "ck_incident_status", "status IN ('open', 'investigating', 'contained', 'resolved')"),
        ]
        for table, name, expression in checks:
            existing = {item.get("name") for item in inspect(bind).get_check_constraints(table)}
            if name not in existing:
                op.create_check_constraint(name, table, expression)


def downgrade():
    raise RuntimeError("Downgrade is intentionally blocked: take a verified database backup and use a reviewed rollback plan.")


def _render_offline_schema():
    """Render executable PostgreSQL DDL instead of silently emitting a marker."""
    dialect = context.get_context().dialect
    for table in Base.metadata.sorted_tables:
        statement = str(CreateTable(table).compile(dialect=dialect))
        statement = statement.replace("CREATE TABLE ", "CREATE TABLE IF NOT EXISTS ", 1)
        op.execute(statement)
    for table in Base.metadata.sorted_tables:
        for index in table.indexes:
            statement = str(CreateIndex(index).compile(dialect=dialect))
            statement = statement.replace("CREATE INDEX ", "CREATE INDEX IF NOT EXISTS ", 1)
            op.execute(statement)

    additions = {
        "patients": [("privacy_onboarding_required", "INTEGER NOT NULL DEFAULT 0")],
        "appointment_requests": [
            ("doctor_media_storage_key", "VARCHAR NOT NULL DEFAULT ''"),
            ("doctor_media_scan_status", "VARCHAR NOT NULL DEFAULT 'pending'"),
            ("doctor_media_scanned_at", "TIMESTAMP NULL"),
            ("doctor_media_scan_result", "TEXT NOT NULL DEFAULT ''"),
            ("doctor_media_scanner_version", "VARCHAR NOT NULL DEFAULT ''"),
            ("doctor_media_encrypted_at_rest", "INTEGER NOT NULL DEFAULT 0"),
        ],
        "documents": [
            ("storage_key", "VARCHAR NOT NULL DEFAULT ''"),
            ("scan_status", "VARCHAR NOT NULL DEFAULT 'pending'"),
            ("scan_started_at", "TIMESTAMP NULL"),
            ("scanned_at", "TIMESTAMP NULL"),
            ("scan_result", "VARCHAR NOT NULL DEFAULT ''"),
            ("scanner_version", "VARCHAR NOT NULL DEFAULT ''"),
            ("encrypted_at_rest", "INTEGER NOT NULL DEFAULT 0"),
        ],
        "doctors": [
            ("license_document_storage_key", "VARCHAR NULL"),
            ("license_document_scan_status", "VARCHAR NOT NULL DEFAULT 'pending'"),
            ("license_document_scanned_at", "TIMESTAMP NULL"),
            ("license_document_scan_result", "VARCHAR NOT NULL DEFAULT ''"),
            ("license_document_scanner_version", "VARCHAR NOT NULL DEFAULT ''"),
        ],
        "nurses": [
            ("certificate_storage_key", "VARCHAR NULL"),
            ("certificate_scan_status", "VARCHAR NOT NULL DEFAULT 'pending'"),
            ("certificate_scanned_at", "TIMESTAMP NULL"),
            ("certificate_scan_result", "VARCHAR NOT NULL DEFAULT ''"),
            ("certificate_scanner_version", "VARCHAR NOT NULL DEFAULT ''"),
        ],
    }
    for table, columns in additions.items():
        for name, definition in columns:
            op.execute(
                f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {name} {definition}"
            )

    checks = [
        ("consent_records", "ck_consent_granted", "granted IN (0, 1)"),
        ("privacy_requests", "ck_privacy_request_type", "request_type IN ('access', 'correction', 'deletion')"),
        ("privacy_requests", "ck_privacy_request_status", "status IN ('submitted', 'in_review', 'approved', 'rejected', 'completed', 'failed')"),
        ("security_incidents", "ck_incident_severity", "severity IN ('low', 'medium', 'high', 'critical')"),
        ("security_incidents", "ck_incident_status", "status IN ('open', 'investigating', 'contained', 'resolved')"),
    ]
    for table, name, expression in checks:
        op.execute(
            "DO $$ BEGIN "
            f"IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '{name}') THEN "
            f"ALTER TABLE {table} ADD CONSTRAINT {name} CHECK ({expression}); "
            "END IF; END $$;"
        )
