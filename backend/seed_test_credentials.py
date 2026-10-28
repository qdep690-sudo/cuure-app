"""Create test user accounts for patient, doctor, and nurse roles."""

from app.db.database import SessionLocal
from app.models.patient import Patient
from app.models.doctor import Doctor
from app.models.nurse import Nurse
from app.core.security import hash_password


def seed_test_credentials(db) -> None:
    # Test Patient
    test_patient_email = "patient@test.com"
    test_patient_password = "TestPatient123!"

    existing_patient = db.query(Patient).filter(Patient.email == test_patient_email).first()
    if not existing_patient:
        patient = Patient(
            name="Test Patient",
            email=test_patient_email,
            age=35,
            phone_no="+919876543210",
            address="123 Test Lane, Mysuru",
            password_hash=hash_password(test_patient_password),
            auth_provider="password",
        )
        db.add(patient)
        print(f"✓ Created test patient: {test_patient_email}")
    else:
        print(f"✓ Test patient already exists: {test_patient_email}")

    # Test Doctor - Add password to existing doctor (doc-1: Dr Shreyas)
    test_doctor_id = "doc-1"
    test_doctor_password = "TestDoctor123!"

    doctor = db.query(Doctor).filter(Doctor.id == test_doctor_id).first()
    if doctor:
        doctor.password_hash = hash_password(test_doctor_password)
        doctor.auth_provider = "password"
        print(f"✓ Set password for doctor: {test_doctor_id} ({doctor.name})")
    else:
        print(f"✗ Doctor {test_doctor_id} not found")

    # Test Nurse - Add password to existing nurse (nurse-1: Ananya Reddy)
    test_nurse_id = "nurse-1"
    test_nurse_password = "TestNurse123!"

    nurse = db.query(Nurse).filter(Nurse.id == test_nurse_id).first()
    if nurse:
        nurse.password_hash = hash_password(test_nurse_password)
        nurse.auth_provider = "password"
        print(f"✓ Set password for nurse: {test_nurse_id} ({nurse.name})")
    else:
        print(f"✗ Nurse {test_nurse_id} not found")

    db.commit()


def main() -> None:
    from app.core.logging_config import setup_logging, get_logger

    setup_logging("INFO")
    logger = get_logger("seed_credentials")
    logger.info("Creating test user credentials...")

    db = SessionLocal()
    try:
        seed_test_credentials(db)
        logger.info("Test credentials seeding complete")
    except Exception as e:
        logger.exception("Failed to seed test credentials")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
