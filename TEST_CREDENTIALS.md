# Test Credentials

## Doctor

- Email: `doctor.test@cuure.health`
- Password: `Test@123`
- Doctor ID: `doc-6`

## Patient

- No seeded backend login exists.
- Use this patient test profile by creating it once in the app:
  - Name: `Test Patient`
  - Email: `patient.test@cuure.health`
  - Phone: `9876543210`
  - Password: `Test@123`
- After creating it, you can use the same values to log back in on flows where local account storage is available.

## Nurse / Care

- No backend password login endpoint exists yet for nurse/care accounts.
- Existing seeded records in the local database:
  - `nurse-1` / `ananya.nurse@cuure.health`
  - `nurse-2` / `priya.nurse@cuure.health`
  - `care-1` / `ravi.care@cuure.health`
  - `care-2` / `lakshmi.care@cuure.health`
- These are not enough for full password login in the current app flow.
- Current nurse/care login depends on a previously created local account on that device.

## Notes

- Doctor password login is supported.
- Patient auth is currently app-local, not backend-backed.
- Nurse/care supports registration, but not a dedicated backend login endpoint yet.
- Google OAuth provider login depends on configured Google client IDs and backend audiences.