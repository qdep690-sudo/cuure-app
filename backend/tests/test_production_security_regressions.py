"""Synthetic regression coverage for production security boundaries."""

import io
import os
import sys
import subprocess
from pathlib import Path

import pytest
from fastapi import HTTPException, UploadFile
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core import medical_storage  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.db.database import Base  # noqa: E402
from app.models.patient import Patient  # noqa: E402,F401
from app.models.privacy import ConsentRecord  # noqa: E402
from app.schemas.doctor import DoctorResponse  # noqa: E402
from app.schemas.nurse import NurseOut  # noqa: E402
from app.services.mailer import _send_email  # noqa: E402


def _pdf_upload(content: bytes = b"%PDF-1.7 synthetic") -> UploadFile:
    return UploadFile(
        filename="synthetic.pdf",
        file=io.BytesIO(content),
        headers={"content-type": "application/pdf"},
    )


def test_disabled_scanner_keeps_upload_pending_and_not_downloadable(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "MEDICAL_STORAGE_ROOT", str(tmp_path))
    monkeypatch.setattr(settings, "DOCUMENT_SCANNER_MODE", "disabled")
    monkeypatch.setattr(settings, "DEBUG", False)

    original, content_type = medical_storage.validate_upload(
        _pdf_upload(), b"%PDF-1.7 synthetic"
    )
    quarantined = medical_storage.quarantine(b"%PDF-1.7 synthetic", original, content_type)

    assert quarantined.scan_status == "pending"
    assert quarantined.storage_key.startswith("quarantine/")
    with pytest.raises(HTTPException) as exc_info:
        medical_storage.approved_path(quarantined.storage_key)
    assert exc_info.value.status_code == 404


def test_synthetic_scanner_rejects_test_signature_and_never_approves(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "MEDICAL_STORAGE_ROOT", str(tmp_path))
    monkeypatch.setattr(settings, "DOCUMENT_SCANNER_MODE", "synthetic_test")
    monkeypatch.setattr(settings, "DEBUG", True)

    original, content_type = medical_storage.validate_upload(
        _pdf_upload(b"%PDF-1.7 synthetic-malware"), b"%PDF-1.7 synthetic-malware"
    )
    quarantined = medical_storage.quarantine(
        b"%PDF-1.7 synthetic-malware", original, content_type
    )

    assert quarantined.scan_status == "rejected"
    assert quarantined.storage_key.startswith("quarantine/")
    with pytest.raises(HTTPException):
        medical_storage.approved_path(quarantined.storage_key)


def test_consent_check_constraint_rejects_invalid_granted_state():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine)
    db = session_factory()
    patient = Patient(name="Synthetic Constraint Patient", age=30, phone_no="8904613730")
    db.add(patient)
    db.commit()

    db.add(
        ConsentRecord(
            patient_id=patient.id,
            purpose="marketing",
            version="2026-01",
            granted=2,
        )
    )
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()
    db.close()
    Base.metadata.drop_all(engine)


def test_clamav_failure_is_failed_closed(monkeypatch):
    class BrokenSocket:
        def __enter__(self):
            raise OSError("synthetic scanner outage")

        def __exit__(self, *args):
            return False

    monkeypatch.setattr(medical_storage.socket, "create_connection", lambda *args, **kwargs: BrokenSocket())
    monkeypatch.setattr(settings, "CLAMAV_VERSION", "clamav-synthetic")
    result = medical_storage.ClamAVScanner().scan("quarantine/test.pdf", b"%PDF-", "application/pdf")
    assert result.status == "failed"
    assert result.scanner_version == "clamav-synthetic"


def test_s3_storage_requires_kms_and_sets_private_encryption(monkeypatch):
    calls = []

    class FakeClient:
        def put_object(self, **kwargs):
            calls.append(kwargs)

    class FakeBoto3:
        @staticmethod
        def client(*args, **kwargs):
            return FakeClient()

    monkeypatch.setitem(sys.modules, "boto3", FakeBoto3)
    monkeypatch.setattr(settings, "MEDICAL_STORAGE_S3_BUCKET", "synthetic-private-bucket")
    monkeypatch.setattr(settings, "MEDICAL_STORAGE_KMS_KEY_ID", "alias/synthetic")
    monkeypatch.setattr(settings, "AWS_REGION", "ap-south-1")
    backend = medical_storage.S3StorageBackend()
    backend.put("quarantine/synthetic.pdf", b"%PDF-", "application/pdf")
    assert calls[0]["ServerSideEncryption"] == "aws:kms"
    assert calls[0]["SSEKMSKeyId"] == "alias/synthetic"


def test_offline_postgresql_migration_contains_real_ddl():
    backend_dir = Path(__file__).resolve().parents[1]
    env = os.environ.copy()
    env["DATABASE_URL"] = "postgresql+psycopg2://user:password@localhost:5432/cuure"
    result = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "--sql", "head"],
        cwd=backend_dir,
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )
    sql = result.stdout
    assert "CREATE TABLE IF NOT EXISTS consent_records" in sql
    assert "ALTER TABLE documents ADD COLUMN IF NOT EXISTS scanner_version" in sql
    assert "ck_privacy_request_status" in sql


def test_public_provider_models_do_not_expose_legacy_document_urls():
    assert "resume_image" not in DoctorResponse.model_fields
    assert "certificate_image" not in DoctorResponse.model_fields
    assert "certificate_image" not in NurseOut.model_fields


def test_mailer_logs_do_not_contain_recipient_identifiers(caplog):
    recipient = "synthetic.patient@example.com"
    _send_email(
        to_email=recipient,
        subject="Synthetic appointment",
        text_body="Synthetic body",
        html_body="<p>Synthetic</p>",
    )
    assert recipient not in caplog.text
