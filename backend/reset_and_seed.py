#!/usr/bin/env python3
"""
Reset and reseed the database with test data.
Usage: python reset_and_seed.py
"""

import os
import sys
import subprocess
from pathlib import Path

def run_command(cmd, description):
    """Run a shell command and report status."""
    print(f"\n{'='*70}")
    print(f"[RUNNING] {description}")
    print(f"{'='*70}")
    result = subprocess.run(cmd, shell=True)
    if result.returncode != 0:
        print(f"\n[FAILED] {description}")
        return False
    print(f"[OK] {description}")
    return True


def main():
    backend_dir = Path(__file__).parent
    os.chdir(backend_dir)

    print("\n")
    print("=" * 70)
    print(" " * 15 + "CUURE DATABASE RESET AND SEED")
    print("=" * 70)

    # Step 1: Reset database
    db_file = "cuure.db"
    if Path(db_file).exists():
        print(f"\n[REMOVING] Existing database: {db_file}")
        os.remove(db_file)
        print(f"[OK] Removed {db_file}")
    else:
        print(f"\n[INFO] Database file not found: {db_file}")

    # Step 2: Seed doctors
    if not run_command("python seed_doctors.py", "Seeding doctors, nurses, and slots"):
        sys.exit(1)

    # Step 3: Seed test credentials
    if not run_command("python seed_test_credentials.py", "Creating test user credentials"):
        sys.exit(1)

    # Step 4: Show doctor service areas
    if not run_command("python show_doctor_service_areas.py", "Displaying doctor service area assignments"):
        sys.exit(1)

    # Success summary
    print("\n")
    print("=" * 70)
    print(" " * 20 + "[SUCCESS] DATABASE RESET COMPLETE")
    print("=" * 70)

    print("\n[TEST CREDENTIALS READY]")
    print("  - Patient: patient@test.com / TestPatient123!")
    print("  - Doctor:  doc-1 (Dr Shreyas) / TestDoctor123!")
    print("  - Nurse:   nurse-1 (Ananya Reddy) / TestNurse123!")

    print("\n[REFERENCE FILES]")
    print("  - TEST_CREDENTIALS.md")
    print("  - QUICK_TEST_REFERENCE.txt")
    print("  - test-credentials.json")

    print("\n[NEXT STEPS]")
    print("  Start the backend with:")
    print("  uvicorn main:app --reload --port 8000")
    print()


if __name__ == "__main__":
    main()
