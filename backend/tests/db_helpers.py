import json

from app.core.doctor_verification import VERIFICATION_APPROVED
from app.models.doctor import Doctor


def approve_doctor_row(session_factory, doctor_id: str) -> None:
    db = session_factory()
    try:
        row = db.query(Doctor).filter(Doctor.id == doctor_id).first()
        assert row is not None, f"doctor {doctor_id} missing"
        row.verification_status = VERIFICATION_APPROVED
        row.license_number = row.license_number or "KMC-TEST-1"
        row.license_document_url = row.license_document_url or "/uploads/licenses/test.pdf"
        row.license_document_name = row.license_document_name or "test.pdf"
        db.commit()
    finally:
        db.close()


def set_doctor_location(
    session_factory, doctor_id: str, lat: float, lng: float, service_area_ids: list[str]
) -> None:
    db = session_factory()
    try:
        row = db.query(Doctor).filter(Doctor.id == doctor_id).first()
        assert row is not None, f"doctor {doctor_id} missing"
        row.latitude = lat
        row.longitude = lng
        row.service_areas = json.dumps(service_area_ids)
        db.commit()
    finally:
        db.close()
