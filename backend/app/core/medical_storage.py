"""Private medical-file storage and malware-scanning boundaries."""

from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4
import shutil
import socket
import struct

from fastapi import HTTPException, UploadFile, status
from fastapi.responses import FileResponse, RedirectResponse

from app.core.config import settings

MAX_MEDICAL_FILE_BYTES = 8 * 1024 * 1024
ALLOWED_TYPES = {
    "application/pdf": (b"%PDF-",),
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/jpg": (b"\xff\xd8\xff",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/webp": (b"RIFF",),
}
ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}


@dataclass(frozen=True)
class ScanResult:
    status: str
    result: str
    scanner_version: str


@dataclass(frozen=True)
class QuarantinedFile:
    storage_key: str
    original_name: str
    content_type: str
    scan_status: str
    scan_result: str
    scanner_version: str
    scanned_at: datetime | None


class ScannerAdapter:
    def scan(self, storage_key: str, content: bytes, content_type: str) -> ScanResult:
        raise NotImplementedError


class DisabledScanner(ScannerAdapter):
    def scan(self, storage_key: str, content: bytes, content_type: str) -> ScanResult:
        return ScanResult("pending", "No production scanner is configured", "")


class SyntheticTestScanner(ScannerAdapter):
    """Local-only scanner for synthetic test fixtures; never use in production."""

    def scan(self, storage_key: str, content: bytes, content_type: str) -> ScanResult:
        if b"synthetic-malware" in content:
            return ScanResult("rejected", "Synthetic test signature detected", "synthetic-test-1")
        return ScanResult("approved", "Synthetic test scan passed", "synthetic-test-1")


class ClamAVScanner(ScannerAdapter):
    """Minimal clamd INSTREAM client; scanner errors fail closed."""

    def scan(self, storage_key: str, content: bytes, content_type: str) -> ScanResult:
        version = settings.CLAMAV_VERSION.strip() or "clamav-configured"
        try:
            with socket.create_connection(
                (settings.CLAMAV_HOST, settings.CLAMAV_PORT),
                timeout=settings.CLAMAV_TIMEOUT_SECONDS,
            ) as connection:
                connection.sendall(b"zINSTREAM\0")
                for offset in range(0, len(content), 1024 * 1024):
                    chunk = content[offset : offset + 1024 * 1024]
                    connection.sendall(struct.pack(">I", len(chunk)) + chunk)
                connection.sendall(struct.pack(">I", 0))
                response = connection.recv(4096).decode("utf-8", errors="replace").strip()
            if "FOUND" in response:
                return ScanResult("rejected", response[:500], version)
            if response.endswith("OK"):
                return ScanResult("approved", response[:500], version)
            return ScanResult("failed", "Scanner returned an indeterminate result", version)
        except (OSError, socket.timeout):
            return ScanResult("failed", "Scanner unavailable", version)


def scanner() -> ScannerAdapter:
    if settings.DOCUMENT_SCANNER_MODE == "synthetic_test" and settings.DEBUG:
        return SyntheticTestScanner()
    if settings.DOCUMENT_SCANNER_MODE == "clamav":
        return ClamAVScanner()
    return DisabledScanner()


class StorageBackend:
    def put(self, storage_key: str, content: bytes, content_type: str) -> None:
        raise NotImplementedError

    def promote(self, storage_key: str) -> str:
        raise NotImplementedError

    def response(self, storage_key: str, filename: str, media_type: str):
        raise NotImplementedError


class LocalStorageBackend(StorageBackend):
    def __init__(self):
        self.root = Path(settings.MEDICAL_STORAGE_ROOT).resolve()

    def _path(self, storage_key: str) -> Path:
        if not storage_key.startswith(("quarantine/", "approved/")):
            raise HTTPException(status_code=404, detail="Document not available")
        path = (self.root / storage_key).resolve()
        if self.root not in path.parents:
            raise HTTPException(status_code=404, detail="Document not available")
        return path

    def put(self, storage_key: str, content: bytes, content_type: str) -> None:
        path = self._path(storage_key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)

    def promote(self, storage_key: str) -> str:
        source = self._path(storage_key)
        approved_key = f"approved/{Path(storage_key).name}"
        destination = self._path(approved_key)
        if not source.is_file():
            raise HTTPException(status_code=404, detail="Quarantined file not found")
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(source), str(destination))
        return approved_key

    def response(self, storage_key: str, filename: str, media_type: str):
        path = self._path(storage_key)
        if not path.is_file():
            raise HTTPException(status_code=404, detail="Document not available")
        return FileResponse(
            path=str(path),
            filename=filename or path.name,
            media_type=media_type,
            content_disposition_type="inline",
        )


class S3StorageBackend(StorageBackend):
    def __init__(self):
        if not settings.MEDICAL_STORAGE_S3_BUCKET or not settings.MEDICAL_STORAGE_KMS_KEY_ID:
            raise RuntimeError("Private S3 storage requires bucket and KMS key configuration")
        try:
            import boto3
        except ImportError as exc:
            raise RuntimeError("boto3 is required for S3 medical storage") from exc
        self.client = boto3.client("s3", region_name=settings.AWS_REGION or None)
        self.bucket = settings.MEDICAL_STORAGE_S3_BUCKET

    @staticmethod
    def _validate_key(storage_key: str) -> None:
        if not storage_key.startswith(("quarantine/", "approved/")) or ".." in Path(storage_key).parts:
            raise HTTPException(status_code=404, detail="Document not available")

    def put(self, storage_key: str, content: bytes, content_type: str) -> None:
        self._validate_key(storage_key)
        self.client.put_object(
            Bucket=self.bucket,
            Key=storage_key,
            Body=content,
            ContentType=content_type,
            ServerSideEncryption="aws:kms",
            SSEKMSKeyId=settings.MEDICAL_STORAGE_KMS_KEY_ID,
        )

    def promote(self, storage_key: str) -> str:
        self._validate_key(storage_key)
        approved_key = f"approved/{Path(storage_key).name}"
        self.client.copy_object(
            Bucket=self.bucket,
            CopySource={"Bucket": self.bucket, "Key": storage_key},
            Key=approved_key,
            ServerSideEncryption="aws:kms",
            SSEKMSKeyId=settings.MEDICAL_STORAGE_KMS_KEY_ID,
        )
        self.client.delete_object(Bucket=self.bucket, Key=storage_key)
        return approved_key

    def response(self, storage_key: str, filename: str, media_type: str):
        self._validate_key(storage_key)
        url = self.client.generate_presigned_url(
            "get_object",
            Params={
                "Bucket": self.bucket,
                "Key": storage_key,
                "ResponseContentType": media_type,
                "ResponseContentDisposition": f'inline; filename="{_safe_name(filename)}"',
            },
            ExpiresIn=settings.MEDICAL_STORAGE_PRESIGNED_TTL_SECONDS,
        )
        return RedirectResponse(url=url, status_code=status.HTTP_307_TEMPORARY_REDIRECT)


def storage_backend() -> StorageBackend:
    if settings.MEDICAL_STORAGE_BACKEND == "s3":
        return S3StorageBackend()
    return LocalStorageBackend()


def _safe_name(filename: str) -> str:
    candidate = (filename or "medical-document").replace("\\", "/").split("/")[-1]
    cleaned = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in candidate)
    if not cleaned or Path(cleaned).name != cleaned:
        raise HTTPException(status_code=400, detail="Invalid file name")
    return cleaned


def validate_upload(file: UploadFile, content: bytes) -> tuple[str, str]:
    if not content:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(content) > MAX_MEDICAL_FILE_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 8MB)")
    content_type = (file.content_type or "").lower().strip()
    original = _safe_name(file.filename or "medical-document")
    if Path(original).suffix.lower() not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Unsupported medical document type")
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported medical document MIME type")
    if not any(content.startswith(signature) for signature in ALLOWED_TYPES[content_type]):
        raise HTTPException(status_code=400, detail="File content does not match its declared type")
    return original, content_type


def quarantine(content: bytes, original_name: str, content_type: str) -> QuarantinedFile:
    backend = storage_backend()
    storage_key = f"quarantine/{uuid4().hex}_{_safe_name(original_name)}"
    backend.put(storage_key, content, content_type)
    result = scanner().scan(storage_key, content, content_type)
    if result.status == "approved":
        storage_key = backend.promote(storage_key)
    return QuarantinedFile(
        storage_key=storage_key,
        original_name=original_name,
        content_type=content_type,
        scan_status=result.status,
        scan_result=result.result,
        scanner_version=result.scanner_version,
        scanned_at=datetime.now(timezone.utc).replace(tzinfo=None)
        if result.status != "pending"
        else None,
    )


def approved_path(storage_key: str) -> Path:
    """Compatibility helper for local callers; S3 callers use approved_response."""
    backend = storage_backend()
    if not isinstance(backend, LocalStorageBackend):
        raise HTTPException(status_code=503, detail="Object storage requires download response handling")
    path = backend._path(storage_key)
    if not storage_key.startswith("approved/") or not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not available")
    return path


def approved_response(storage_key: str, filename: str, media_type: str):
    if not storage_key.startswith("approved/"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not available")
    return storage_backend().response(storage_key, filename, media_type)


def promote_to_approved(storage_key: str) -> str:
    if not storage_key.startswith("quarantine/"):
        raise HTTPException(status_code=400, detail="Invalid quarantine reference")
    return storage_backend().promote(storage_key)
