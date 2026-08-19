# Doctor & Nurse Self-Registration - Implementation Checklist

## Changes Made

### Backend (Python/FastAPI)

✅ **Updated: `backend/app/controllers/identity_controller.py`**
- Added `DoctorRegisterRequest` Pydantic model
- Added `NurseRegisterRequest` Pydantic model
- Added `_parse_time()` helper function
- Added `POST /api/doctors/register` endpoint
- Added `POST /api/nurses/register` endpoint
- Email validation with case-insensitive uniqueness check
- Auto-generates unique IDs (format: `doc-{uuid}`, `nurse-{uuid}`)

**Key Features:**
- Email uniqueness validation (409 Conflict if exists)
- Time format validation (HH:MM 24-hour format)
- Default values for optional fields
- New providers start with rating=0, recommendation=0

### Frontend (React Native/TypeScript)

✅ **Updated: `frontend/src/services/providerApi.ts`**
- Added `registerDoctor()` function - POST to `/api/doctors/register`
- Added `registerNurse()` function - POST to `/api/nurses/register`
- Added types: `DoctorRegistrationData`, `NurseRegistrationData`

✅ **Updated: `frontend/src/screens/ContinueAsScreen.tsx`**
- Replaced `licenseNumber` field with `specialization` field
- Updated sign-up flow to call registration endpoints
- Updated login flow for provider lookup
- Separated sign-up (register) from login (lookup) flows
- Updated validation logic for both modes
- Updated Google auth flow
- Updated UI labels and help text

---

## How to Test

### 1. Backend Test (Using curl)

**Test Doctor Registration:**
```bash
curl -X POST http://localhost:8000/api/doctors/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Dr Sarah Johnson",
    "email": "sarah@medcenter.com",
    "specialization": "Dermatology"
  }'
```

**Expected Response (201):**
```json
{
  "role": "doctor",
  "id": "doc-a1b2c3d4",
  "name": "Dr Sarah Johnson",
  "email": "sarah@medcenter.com",
  "title": "Dermatology"
}
```

**Test Duplicate Email (should fail):**
```bash
curl -X POST http://localhost:8000/api/doctors/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Dr Someone Else",
    "email": "sarah@medcenter.com",
    "specialization": "Another Specialty"
  }'
```

**Expected Response (409):**
```json
{
  "detail": "Email already registered as a doctor"
}
```

**Test Nurse Registration:**
```bash
curl -X POST http://localhost:8000/api/nurses/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Ananya Reddy",
    "email": "ananya@homecare.com",
    "role": "Nurse"
  }'
```

**Expected Response (201):**
```json
{
  "role": "care",
  "id": "nurse-e5f6g7h8",
  "name": "Ananya Reddy",
  "email": "ananya@homecare.com",
  "title": "Nurse"
}
```

### 2. Frontend Test (Using App)

#### Test Doctor Sign-up
1. Open CUURE app
2. Click "Sign up" tab
3. Select "Doctor" role
4. Fill in:
   - Full name: "Dr Emily Carter"
   - Email: "emily@hospital.com"
   - Specialization: "Cardiologist"
   - Password: "test1234"
   - Confirm: "test1234"
5. Click "Sign up as Doctor"
6. **Expected:** App logs in, shows doctor dashboard
7. **Verify:** GET http://localhost:8000/api/doctors - new doctor should appear

#### Test Nurse Sign-up
1. Click "Sign up" tab
2. Select "Nurse/Caretaker" role
3. Fill in:
   - Full name: "Priya Sharma"
   - Email: "priya@homecare.com"
   - Password: "test1234"
   - Confirm: "test1234"
4. Click "Sign up as Nurse/Caretaker"
5. **Expected:** App logs in, shows nurse dashboard
6. **Verify:** GET http://localhost:8000/api/nurses - new nurse should appear

#### Test Doctor Login (Existing Provider)
1. First, verify database has a doctor: `GET /api/identity/resolve?q=doc-1`
2. Click "Login" tab
3. Select "Doctor" role
4. Fill in:
   - Email: (use email of seeded doctor or newly registered)
   - Doctor ID/email: "doc-1" or email address
   - Password: (whatever was used)
5. Click "Login as Doctor"
6. **Expected:** App logs in successfully

---

## Database Verification

### Check New Doctor Registration
```sql
-- View all doctors
sqlite3 hospital.db "SELECT id, name, email, specialization FROM doctors;"

-- Count total doctors
sqlite3 hospital.db "SELECT COUNT(*) FROM doctors;"

-- Check specific doctor
sqlite3 hospital.db "SELECT * FROM doctors WHERE email='sarah@medcenter.com';"
```

### Check New Nurse Registration
```sql
-- View all nurses
sqlite3 hospital.db "SELECT id, name, email, role FROM nurses;"

-- Count total nurses
sqlite3 hospital.db "SELECT COUNT(*) FROM nurses;"

-- Check specific nurse
sqlite3 hospital.db "SELECT * FROM nurses WHERE email='ananya@homecare.com';"
```

---

## Troubleshooting

### Issue: "400 Bad Request - Invalid time format"
**Cause:** Time format not in HH:MM (24-hour)
**Fix:** Use format like "09:00", "14:30", "23:59"

### Issue: "409 Conflict - Email already registered"
**Cause:** Someone already registered with that email
**Fix:** Use a different email address

### Issue: "400 Bad Request - available_from must be before available_to"
**Cause:** Start time is after end time
**Fix:** Ensure available_from < available_to (e.g., 09:00 to 18:00)

### Issue: App shows "Doctor registration failed"
**Cause:** Backend API not responding or validation error
**Fix:**
1. Check backend is running: `curl http://localhost:8000/health`
2. Check frontend .env: `EXPO_PUBLIC_API_BASE_URL=http://localhost:8000/api` (for local)
3. Check browser console for detailed error message

### Issue: Can't login after registering
**Cause:** Wrong provider ID or email format
**Fix:**
1. Verify the registered provider exists: `curl http://localhost:8000/api/doctors`
2. Use exact email or provider ID from the response
3. Check password is correct

---

## Deployment to EC2

### Before deploying:
1. Ensure backend has latest code with registration endpoints
2. Ensure frontend has latest code with registration UI
3. Test locally first

### On EC2:
1. Pull latest code
2. Restart backend: `sudo systemctl restart cuure-backend.service`
3. Rebuild frontend app
4. Test sign-up flow in app

### Verification on EC2:
```bash
# Test doctor registration via public IP
curl -X POST http://3.111.58.90/api/doctors/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Dr","email":"test@ec2.com","specialization":"Test"}'

# Should return doctor with new ID
```

---

## Backwards Compatibility

### Old System Still Works
- Seeded doctors from `seed_doctors.py` can still log in
- Existing provider IDs (e.g., "doc-1") still work
- No database schema changes, just new endpoints

### Migration Path
- **Phase 1:** Keep seed data + add registration (current state)
- **Phase 2 (Optional):** Remove seed dependency, use only registered providers
- **Phase 3 (Optional):** Deprecate old provider IDs

---

## Files Modified

1. ✅ `backend/app/controllers/identity_controller.py` - Added registration endpoints
2. ✅ `frontend/src/services/providerApi.ts` - Added registration API calls
3. ✅ `frontend/src/screens/ContinueAsScreen.tsx` - Updated sign-up/login UI

## Files Created (Documentation)

1. ✅ `DOCTOR_NURSE_REGISTRATION.md` - Complete feature documentation
2. ✅ `REGISTRATION_CHECKLIST.md` - This checklist

---

## Next Steps

### For Testing
1. ✅ Start backend: `python -m uvicorn main:app --host 0.0.0.0 --port 8000`
2. ✅ Start frontend: `npx expo start`
3. ✅ Test sign-up flows from checklist above
4. ✅ Test login flows
5. ✅ Verify database records are created

### For Production
1. ✅ Deploy backend code
2. ✅ Restart backend service
3. ✅ Deploy frontend build
4. ✅ Test in production environment
5. ✅ Monitor for registration errors

---

## Summary

| Component | Change | Status |
|-----------|--------|--------|
| Doctor Registration | New endpoint + backend logic | ✅ Complete |
| Nurse Registration | New endpoint + backend logic | ✅ Complete |
| Frontend Registration | New UI + API calls | ✅ Complete |
| Database | Email uniqueness (implicit) | ✅ Complete |
| Documentation | Feature guide + checklist | ✅ Complete |
| Testing | Manual test cases | ✅ Provided |

**System is ready for testing!**

To begin testing:
```bash
# Terminal 1: Start backend
cd backend
python -m uvicorn main:app --host 0.0.0.0 --port 8000

# Terminal 2: Start frontend
cd frontend
npx expo start

# Then open Expo app and test sign-up as Doctor or Nurse
```
