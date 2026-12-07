
"""Nurse/Caretaker verification helpers."""

from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from app.core.medical_storage import quarantine, validate_upload

VERIFICATION_UNSUBMITTED = "unsubmitted"
VERIFICATION_PENDING = "pending"
VERIFICATION_APPROVED = "approved"
VERIFICATION_REJECTED = "rejected"

MAX_FILE_BYTES = 8 * 1024 * 1024

ALLOWED_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "application/pdf",
}

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}

UPLOAD_DIR = (
    Path(__file__).resolve().parents[2]
    / "uploads"
    / "care-certificates"
)


def save_care_certificate(
    nurse_id: str,
    file: UploadFile,
    content: bytes,
) -> tuple[str, str, str, str, object]:

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Please upload your qualification certificate.",
        )

    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=400,
            detail="File too large. Maximum allowed size is 8MB.",
        )

    original = (file.filename or "certificate").replace("\\", "/").split("/")[-1]
    suffix = Path(original).suffix.lower()

    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Upload a JPG, PNG, WEBP, or PDF file.",
        )

    content_type = (file.content_type or "").lower().strip()

    if content_type and content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type.",
        )

    safe_name = "".join(
        ch if ch.isalnum() or ch in "._-" else "_"
        for ch in original
    ) or "certificate"

    original, content_type = validate_upload(file, content)
    quarantined = quarantine(content, original, content_type)
    return "/api/admin/nurses/{}/certificate".format(nurse_id), original, quarantined.storage_key, quarantined.scan_status, quarantined.scanned_at, quarantined.scanner_version


def delete_care_certificate(url: str) -> None:
    """Remove a certificate saved during a submission that could not be committed."""
    prefix = "/uploads/care-certificates/"
    if not url.startswith(prefix):
        return
    path = (UPLOAD_DIR / url[len(prefix) :]).resolve()
    upload_root = UPLOAD_DIR.resolve()
    if upload_root in path.parents and path.is_file():
        path.unlink()
