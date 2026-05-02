# 🏥 Cuure.health — Medical Appointment App

A full-stack mobile application for booking doctor appointments, managing prescriptions, and viewing patient records. Built with a **React Native (Expo)** frontend and a **FastAPI + PostgreSQL** backend.

---

## 📋 Table of Contents

- [Overview](#overview)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Backend Setup](#backend-setup)
  - [Frontend Setup](#frontend-setup)
- [Environment Variables](#environment-variables)
- [API Documentation](#api-documentation)
- [Database](#database)
- [Features](#features)

---

## Overview

Cuure.health allows patients to:

- Browse doctors by specialization
- View doctor profiles (photo, experience, ratings, fee)
- Book appointments with available time slots
- Choose a consultation mode (Video, In-Clinic, At-Home)
- Receive email confirmation after booking
- View prescriptions and medical reports

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Mobile Frontend** | React Native, Expo (SDK 54), TypeScript |
| **Navigation** | React Navigation (Bottom Tabs + Stack) |
| **HTTP Client** | Axios |
| **Backend Framework** | FastAPI (Python 3.11) |
| **ORM** | SQLAlchemy 2.0 |
| **Database** | PostgreSQL |
| **Data Validation** | Pydantic v2 |
| **Email Service** | SMTP (via Python `smtplib`) |
| **Date Utilities** | Day.js |

---

## Project Structure

```
App/
├── backend/
│   ├── app/
│   │   ├── controllers/         # API route handlers
│   │   │   ├── availability_controller.py
│   │   │   ├── bookings_controller.py
│   │   │   ├── appointmentrequests_contoller.py
│   │   │   ├── doctor_controller.py
│   │   │   ├── patient_controller.py
│   │   │   ├── prescription_controller.py
│   │   │   └── document_controller.py
│   │   ├── models/              # SQLAlchemy database models
│   │   │   ├── doctor.py
│   │   │   ├── AppointmentRequest.py
│   │   │   ├── patient.py
│   │   │   ├── prescription.py
│   │   │   ├── document.py
│   │   │   └── doctor_slot.py
│   │   ├── schemas/             # Pydantic request/response schemas
│   │   ├── services/            # Business logic
│   │   │   ├── mailer.py        # Email confirmation service
│   │   │   ├── doctor_service.py
│   │   │   ├── patient_service.py
│   │   │   └── prescription_service.py
│   │   ├── db/
│   │   │   └── database.py      # SQLAlchemy engine & session
│   │   └── core/
│   │       └── config.py        # App settings (loaded from .env)
│   ├── main.py                  # FastAPI app entry point
│   ├── seed_doctors.py          # Database seeder script
│   ├── requirements.txt
│   └── .env                     # Backend environment variables
│
└── frontend/
    ├── src/
    │   ├── screens/             # Full-page screen components
    │   │   ├── HomeScreen.tsx
    │   │   ├── DoctorScreen.tsx
    │   │   ├── DoctorsProfile.tsx
    │   │   ├── Booking.tsx
    │   │   ├── Availability.tsx
    │   │   ├── PrescriptionsReportsScreen.tsx
    │   │   └── ProfileScreen.tsx
    │   ├── components/          # Reusable UI components
    │   │   ├── common/
    │   │   ├── home/
    │   │   └── prescriptions/
    │   ├── navigation/          # React Navigation setup
    │   │   ├── AppNavigator.tsx
    │   │   ├── HomeStackNavigator.tsx
    │   │   └── DoctorStackNavigator.tsx
    │   ├── services/            # API client layer
    │   │   ├── api.ts           # Axios instance + all API calls
    │   │   └── bookingApi.ts
    │   ├── context/
    │   │   └── UserContext.tsx  # Global user state
    │   └── styles/
    │       ├── colors.ts
    │       └── spacing.ts
    ├── App.tsx
    ├── index.ts
    ├── app.json
    ├── package.json
    └── .env                     # Frontend environment variables
```

---

## Getting Started

### Prerequisites

Make sure you have the following installed:

- **Python 3.11+**
- **Node.js 18+** and **npm**
- **PostgreSQL 14+**
- **Expo CLI** — `npm install -g expo-cli`
- **Expo Go** app on your mobile device (for testing), or an Android/iOS emulator

---

### Backend Setup

**1. Navigate to the backend directory:**

```bash
cd App/backend
```

**2. Create and activate a virtual environment:**

```bash
# Create virtual environment
python -m venv .venv

# Activate on Windows
.venv\Scripts\activate

# Activate on macOS/Linux
source .venv/bin/activate
```

**3. Install dependencies:**

```bash
pip install -r requirements.txt
```

**4. Set up PostgreSQL:**

Create a PostgreSQL database:

```sql
CREATE DATABASE medical_app;
```

**5. Configure environment variables:**

Create a `.env` file in `App/backend/` (or update the existing one):

```env
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/medical_app
```

**6. Start the backend server:**

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

> The server will automatically create all database tables on first startup via `Base.metadata.create_all()`.

**7. (Optional) Seed the database with sample doctors:**

```bash
python seed_doctors.py
```

The API will now be available at: `http://localhost:8000`  
Interactive docs: `http://localhost:8000/docs`

---

### Frontend Setup

**1. Navigate to the frontend directory:**

```bash
cd App/frontend
```

**2. Install dependencies:**

```bash
npm install
```

**3. Configure environment variables:**

Create a `.env` file in `App/frontend/` (or update the existing one):

```env
EXPO_PUBLIC_API_BASE_URL=http://YOUR_LOCAL_IP:8000/api
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_api_key_here
```

> Replace `YOUR_LOCAL_IP` with your machine's local network IP (e.g., `192.168.1.100`). You can find it with `ipconfig` (Windows) or `ifconfig` / `ip addr` (macOS/Linux). Do **not** use `localhost` — the mobile device needs to reach your machine over the network.

**4. Start the Expo development server:**

```bash
npm start
```

To target a specific platform:

```bash
npm run android   # Android emulator or device
npm run ios       # iOS simulator (macOS only)
npm run web       # Browser
```

> Scan the QR code with the **Expo Go** app on your phone to run the app on a real device.

---

## Environment Variables

### Backend (`App/backend/.env`)

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:123456@localhost:5432/medical_app` |
| `SMTP_HOST` | SMTP server host for emails | `smtp.gmail.com` |
| `SMTP_PORT` | SMTP server port | `587` |
| `SMTP_USER` | SMTP login username/email | `you@gmail.com` |
| `SMTP_PASSWORD` | SMTP login password or app password | `your_smtp_password` |
| `SMTP_USE_TLS` | Enable TLS for SMTP | `true` |
| `SMTP_FROM` | Sender email address | `no-reply@cuure.health` |
| `APP_NAME` | Application name shown in API title | `Cuure.health API` |
| `DEBUG` | Enable FastAPI debug mode | `false` |

> **Note:** SMTP variables are optional. If not set, email confirmations will be silently skipped.

### Frontend (`App/frontend/.env`)

| Variable | Description | Example |
|---|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | Base URL for backend API calls | `http://192.168.1.100:8000/api` |
| `EXPO_PUBLIC_GEMINI_API_KEY` | Google Gemini API key (for AI features) | `AIzaSy...` |

> All frontend variables must be prefixed with `EXPO_PUBLIC_` to be accessible in Expo.

---

## API Documentation

Once the backend is running, visit **`http://localhost:8000/docs`** for the full interactive Swagger UI.

### Base URL

```
http://localhost:8000/api
```

### Endpoints

#### Doctors

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/doctors` | List all doctors (supports `?date=` and `?mode=` filters) |
| `GET` | `/api/doctors/{doctor_id}` | Get a single doctor by ID |
| `GET` | `/api/doctors/{doctor_id}/available-slots?date=YYYY-MM-DD` | Get available time slots for a doctor on a given date |

#### Bookings

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/bookings` | Create a new booking (sends email confirmation) |
| `GET` | `/api/bookings/doctor/{doctor_id}` | List all bookings for a doctor |

#### Appointment Requests

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/appointment-requests` | Create an appointment request |
| `GET` | `/api/appointment-requests/doctor/{doctor_id}` | List appointment requests for a doctor |
| `GET` | `/api/appointment-requests/availability?doctor_id=&date=&slot=` | Check if a slot is available |

#### Patients

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/patients` | List all patients |
| `GET` | `/api/patients/{patient_id}` | Get a patient by ID |

#### Prescriptions

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/prescriptions` | List all prescriptions |
| `GET` | `/api/prescriptions/patient/{patient_id}` | Get prescriptions for a patient |

#### Documents

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/documents/prescription/{prescription_id}` | Get documents for a prescription |

#### Health Check

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Returns app status and name |

### Sample Booking Request Body

```json
{
  "doctor_id": "doc-1",
  "patient_name": "Jane Doe",
  "patient_phone": "+91 9876543210",
  "patient_email": "jane@example.com",
  "date": "2026-05-10",
  "slot": "10:00 AM",
  "mode": "In-Clinic"
}
```

Supported values for `mode`: `Video`, `In-Clinic`, `At-Home`

---

## Database

The app uses **PostgreSQL** with the following main tables:

| Table | Description |
|---|---|
| `doctors` | Doctor profiles with availability, fees, specialization |
| `appointment_requests` | Appointment bookings (with unique constraint on doctor/date/slot) |
| `patients` | Patient records |
| `prescriptions` | Prescription and report records linked to patients and doctors |
| `documents` | Files/documents attached to prescriptions |

### Schema Management

- Tables are **auto-created** on startup via SQLAlchemy's `create_all()`.
- The backend also runs a migration helper on startup to backfill any missing columns for existing databases.
- For production, it is recommended to use **Alembic** for proper database migrations.

### Reset the Database (Development)

```sql
DROP TABLE IF EXISTS appointment_requests;
DROP TABLE IF EXISTS doctor_slots;
DROP TABLE IF EXISTS doctors;
DROP TABLE IF EXISTS prescriptions;
DROP TABLE IF EXISTS documents;
DROP TABLE IF EXISTS patients;
```

Then restart the backend to recreate all tables cleanly.

---

## Features

- **Doctor Discovery** — Browse and search doctors by specialization with ratings, fees, and experience
- **Real-time Slot Availability** — Only shows free time slots based on existing bookings
- **Multi-mode Booking** — Supports Video, In-Clinic, and At-Home consultations
- **Email Confirmations** — Sends HTML confirmation emails to both patient and doctor after a booking
- **Prescriptions & Reports Timeline** — Patients can view their prescriptions and attached documents
- **AI Health Story Bot** — Integrated Gemini-powered chatbot component (`HealthStoryBot`)
- **Double-booking Prevention** — Database-level unique constraint ensures no two bookings occupy the same doctor/date/slot

---

## Notes for Production

- Replace `allow_origins=["*"]` in `main.py` with specific allowed origins for CORS security.
- Store all secrets (database credentials, SMTP password, API keys) in a secrets manager — never commit `.env` files.
- Switch from `create_all()` to Alembic migrations for safe schema changes.
- Use a process manager like **Gunicorn** with **Uvicorn workers** to run the backend in production.#   c u u r e - a p p  
 #   c u u r e - a p p  
 