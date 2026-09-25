# Test Credentials for Cuure Application

**⚠️ WARNING:** These are test credentials for local development and testing only. Do NOT use these for production environments.

---

## Patient Login

| Field | Value |
|-------|-------|
| **Email** | `patient@test.com` |
| **Password** | `TestPatient123!` |
| **Name** | Test Patient |
| **Age** | 35 |
| **Phone** | +919876543210 |
| **Address** | 123 Test Lane, Mysuru |

### Use Cases
- Test patient appointment booking flow
- Test patient profile management
- Test appointment history and consultation features
- Test prescription viewing

---

## Doctor Login

| Field | Value |
|-------|-------|
| **ID** | `doc-1` |
| **Email** | `udbhavinm@gmail.com` |
| **Password** | `TestDoctor123!` |
| **Name** | Dr Shreyas |
| **Specialization** | General Physician |
| **Experience** | 4 years 6 months |
| **Fee** | ₹500 |
| **Rating** | 4.8 ⭐ |

### Assigned Service Areas
- Mysuru City Center
- Mandi Mohalla
- Vijayanagar
- Vidyaranyapuram

### Use Cases
- Test doctor profile management
- Test slot management and availability
- Test appointment handling and consultations
- Test service area selection
- Test prescription creation

---

## Nurse/Care Staff Login

| Field | Value |
|-------|-------|
| **ID** | `nurse-1` |
| **Email** | `ananya.nurse@cuure.health` |
| **Password** | `TestNurse123!` |
| **Name** | Ananya Reddy |
| **Role** | Nurse |
| **Experience** | 6 years |
| **Fee** | ₹450 |
| **Rating** | 4.9 ⭐ |

### Use Cases
- Test nurse profile management
- Test booking requests and acceptance
- Test service scheduling
- Test patient interaction workflows

---

## API Authentication

All authenticated API requests should include the Authorization header with a bearer token:

```
Authorization: Bearer <access_token>
```

### Getting Access Token

Send a POST request to the login endpoint with the credentials:

```bash
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "patient@test.com",
    "password": "TestPatient123!",
    "role": "patient"
  }'
```

Response will include an access token to use for subsequent requests.

---

## Testing Checklist

- [ ] Patient can log in and view profile
- [ ] Patient can search for doctors by service area
- [ ] Patient can book appointments with doctors
- [ ] Patient can view appointments and prescriptions
- [ ] Doctor can log in and view profile
- [ ] Doctor can manage availability and slots
- [ ] Doctor can view and handle appointment requests
- [ ] Doctor can view assigned service areas
- [ ] Nurse can log in and view profile
- [ ] Nurse can accept/reject booking requests
- [ ] Nurse can manage their availability
- [ ] Provider/location matching works correctly
- [ ] Multiple doctors appear for same service area
- [ ] Different doctors appear for different areas

---

## Service Area Mapping Reference

| Service Area | Doctor Coverage |
|---|---|
| Mysuru City Center | doc-1, doc-4, doc-7 |
| Mandi Mohalla | doc-1, doc-3 |
| Vijayanagar | doc-1, doc-2, doc-8 |
| Vidyaranyapuram | doc-1, doc-6 |
| JP Nagar | doc-2, doc-7 |
| Dattagalli | doc-2, doc-6 |
| Kuvempu Nagar | doc-2, doc-3 |
| Siddhartha Layout | doc-3, doc-8 |
| Jayalakshmipuram | doc-3, doc-5 |
| Saraswathipuram | doc-4, doc-5 |
| Hebbal | doc-4, doc-7 |
| Bannur Road | doc-4, doc-8 |
| Bogadi | doc-5, doc-6 |
| Hootagalli | doc-5, doc-7 |
| Hebbal Industrial Area | doc-6, doc-8 |

---

## Database Reset Instructions

To reset the database and reseed with test data:

1. **Reset database:**
   ```bash
   cd backend
   rm cuure.db  # Delete SQLite database (or drop PostgreSQL DB)
   ```

2. **Reseed doctors, nurses, and slots:**
   ```bash
   python seed_doctors.py
   ```

3. **Seed test credentials:**
   ```bash
   python seed_test_credentials.py
   ```

---

## Notes

- All service areas are within Mysuru city for local testing
- Test patient can book with any of the 8 seeded doctors
- Service areas enable testing of location-based filtering
- Password hashing uses PBKDF2-SHA256 with 260,000 iterations
- Tokens expire after configured TTL (typically 24 hours)

---

**Last Updated:** 2026-09-23
