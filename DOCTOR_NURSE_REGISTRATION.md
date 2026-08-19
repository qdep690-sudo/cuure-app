# Doctor & Nurse Self-Registration System

## Overview

The CUURE app now supports **self-registration for doctors and nurses**. They no longer need to be pre-seeded in the database - any doctor or nurse can sign up directly through the app.

## How It Works

### Registration Flow

#### 1. Doctor Registration (Sign-up)
- Doctor opens the app and selects "Doctor" role
- Clicks "Sign up" tab
- Enters:
  - Full name
  - Email address
  - Specialization (e.g., "Cardiologist", "General Physician")
  - (Optional) Clinic, initials, fee, experience, availability
- Clicks "Sign up as Doctor"
- **Backend creates new doctor record with unique ID (format: `doc-{uuid}`)**
- Doctor is logged in and can view bookings

#### 2. Nurse/Caretaker Registration (Sign-up)
- Nurse opens the app and selects "Nurse/Caretaker" role
- Clicks "Sign up" tab
- Enters:
  - Full name
  - Email address
  - (Optional) Role type, clinic, fee, experience, availability
- Clicks "Sign up as Nurse/Caretaker"
- **Backend creates new nurse record with unique ID (format: `nurse-{uuid}`)**
- Nurse is logged in and can view bookings

### Login Flow

#### For Existing Providers
- Click "Login" tab
- Select role (Doctor or Nurse)
- Enter email and password
- Enter provider ID or email (to look up which provider they are)
- System verifies and logs them in

#### For Patients
- Click "Login" tab
- Select "Patient" role
- Enter email and password
- System logs them in

## Backend API Endpoints

### New Endpoints

#### POST `/api/doctors/register`
Register a new doctor

**Request:**
```json
{
  "name": "Dr. John Smith",
  "email": "john@example.com",
  "specialization": "Cardiologist",
  "clinic": "Heart Care Center",
  "initials": "JS",
  "fee": 800,
  "experience_years": 10,
  "experience_months": 6,
  "about": "Experienced cardiologist",
  "available_from": "09:00",
  "available_to": "18:00"
}
```

**Response (201 Created):**
```json
{
  "role": "doctor",
  "id": "doc-a1b2c3d4",
  "name": "Dr. John Smith",
  "email": "john@example.com",
  "title": "Cardiologist"
}
```

**Errors:**
- `409 Conflict`: Email already registered as a doctor
- `400 Bad Request`: Invalid time format or validation error

---

#### POST `/api/nurses/register`
Register a new nurse/caretaker

**Request:**
```json
{
  "name": "Ananya Sharma",
  "email": "ananya@example.com",
  "role": "Nurse",
  "clinic": "Home Care Services",
  "fee": 400,
  "experience_years": 5,
  "about": "Skilled in elderly care"
}
```

**Response (201 Created):**
```json
{
  "role": "care",
  "id": "nurse-e5f6g7h8",
  "name": "Ananya Sharma",
  "email": "ananya@example.com",
  "title": "Nurse"
}
```

**Errors:**
- `409 Conflict`: Email already registered as a nurse
- `400 Bad Request`: Invalid data or validation error

---

## Frontend Changes

### Updated Components

#### ContinueAsScreen.tsx
- **Sign-up flow updated:**
  - Doctors now enter "Specialization" instead of "License number"
  - Calls `registerDoctor()` or `registerNurse()` on submit
  - Creates provider in backend and logs them in
  
- **Login flow unchanged:**
  - Doctors/nurses provide email and password
  - Must provide provider ID or email to look up which provider they are
  - Existing system validates credentials

#### providerApi.ts
- **New functions added:**
  - `registerDoctor(data)` - POST to `/api/doctors/register`
  - `registerNurse(data)` - POST to `/api/nurses/register`
  - Exports types: `DoctorRegistrationData`, `NurseRegistrationData`

### UI Changes

**Sign-up Screen (Doctors):**
```
[Full name]                  (required)
[Email]                      (required)
[Specialization]             (required) ← Changed from "License number"
[Password]                   (required)
[Confirm password]           (required)
[Sign up as Doctor button]
```

**Sign-up Screen (Nurses):**
```
[Full name]                  (required)
[Email]                      (required)
[Password]                   (required)
[Confirm password]           (required)
[Sign up as Nurse button]
```

**Login Screen (Doctors):**
```
[Email]                      (required)
[Doctor ID or email]         (required) ← To look up provider
[Password]                   (required)
[Login as Doctor button]
```

---

## Database Changes

### Doctor Table
- **New:** Email uniqueness constraint added
- All other columns remain the same
- New doctors start with:
  - `rating = 0.0`
  - `recommendation = 0`
  - `photo = NULL`
  - `resume_image = NULL`
  - `certificate_image = NULL`

### Nurse Table
- **New:** Email uniqueness constraint added
- All other columns remain the same
- New nurses start with:
  - `rating = 0.0`
  - `recommendation = 0`
  - `photo = NULL`
  - `certificate_image = NULL`

---

## Example Workflow

### Step 1: Doctor Signs Up
```
App → Sign up tab → Select "Doctor"
Enter: John Doe, john@hospital.com, Dermatologist
Submit →
Backend creates: Doctor(id="doc-abc123", email="john@hospital.com", specialization="Dermatologist")
Response: {role: "doctor", id: "doc-abc123", name: "John Doe", title: "Dermatologist"}
→ App logs doctor in with this identity
```

### Step 2: Doctor Logs In Later
```
App → Login tab → Select "Doctor"
Enter: john@hospital.com, password, doctor ID "doc-abc123"
Submit →
Backend validates email + password match local account
Backend looks up doctor by ID
Response: {role: "doctor", id: "doc-abc123", ...}
→ App logs doctor in
```

### Step 3: Doctor Can Now
- View pending appointments (GET `/api/bookings/doctor/doc-abc123`)
- Mark visit outcomes
- Update profile information
- View prescriptions they've issued

---

## API Documentation Updates

### New Endpoints Summary

| Method | Endpoint | Purpose | Auth |
|--------|----------|---------|------|
| POST | `/api/doctors/register` | Register new doctor | Public |
| POST | `/api/nurses/register` | Register new nurse | Public |
| GET | `/api/identity/resolve` | Look up provider by ID/email | Public |
| POST | `/api/bookings` | Create appointment | Public |
| GET | `/api/doctors` | List all doctors | Public |
| GET | `/api/nurses` | List all nurses | Public |

---

## Email Validation

Emails are validated and stored in lowercase to prevent duplicates:
- `JOHN@EXAMPLE.COM` → `john@example.com`
- System checks for case-insensitive duplicates during registration
- Returns `409 Conflict` if email already exists

---

## Default Values

### New Doctors
```python
fee: 500 (default)
experience_years: 0 (default)
experience_months: 0 (default)
available_from: "09:00"
available_to: "18:00"
clinic: "" (optional)
about: "" (optional)
```

### New Nurses
```python
fee: 400 (default)
experience_years: 0 (default)
experience_months: 0 (default)
available_from: "09:00"
available_to: "18:00"
clinic: "" (optional)
about: "" (optional)
role: "Nurse" (default, can be "Nurse", "Caretaker", etc.)
```

---

## Testing

### Test Doctor Registration
```bash
curl -X POST http://localhost:8000/api/doctors/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Dr Test",
    "email": "test@example.com",
    "specialization": "Test Specialty"
  }'

# Response:
# {"role": "doctor", "id": "doc-a1b2c3d4", "name": "Dr Test", "email": "test@example.com", "title": "Test Specialty"}
```

### Test Nurse Registration
```bash
curl -X POST http://localhost:8000/api/nurses/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Nurse Test",
    "email": "nurse@example.com",
    "role": "Nurse"
  }'

# Response:
# {"role": "care", "id": "nurse-e5f6g7h8", "name": "Nurse Test", "email": "nurse@example.com", "title": "Nurse"}
```

### Test Duplicate Email
```bash
# Try registering with same email twice
curl -X POST http://localhost:8000/api/doctors/register \
  -H "Content-Type: application/json" \
  -d '{"name": "Dr Duplicate", "email": "test@example.com", "specialization": "Test"}'

# Response: 409 Conflict
# {"detail": "Email already registered as a doctor"}
```

---

## Migration from Pre-Seeded to Registration-Based

### Old System (Pre-seeded)
1. Run `seed_doctors.py`
2. Doctors/nurses from seed appear in app
3. Doctors/nurses must look themselves up to log in

### New System (Self-Registration)
1. No need to pre-seed doctors/nurses
2. New doctors/nurses sign up through app
3. They get a unique ID immediately
4. They log in with their email and password

### Transition
- **Keep existing seed data:** Existing doctors/nurses can still log in using their seeded IDs
- **Allow new registrations:** New doctors/nurses can sign up directly
- **Migration optional:** Can remove `seed_doctors.py` or keep for test data

---

## Future Enhancements

- [ ] Email verification (send verification link)
- [ ] Profile completion (photo upload, documents)
- [ ] License/certification verification
- [ ] Two-factor authentication
- [ ] Password reset flow
- [ ] Profile editing endpoint
- [ ] Rate limiting on registration
- [ ] Admin approval workflow (optional)
