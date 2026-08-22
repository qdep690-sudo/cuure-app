# Cuure.health

Medical appointment app for booking doctors, managing prescriptions, and viewing patient records.

**Stack:** React Native (Expo) · FastAPI · SQLAlchemy · SQLite/PostgreSQL

## Setup

### Prerequisites

- Python 3.11+
- Node.js 18+
- Expo Go (optional, for device testing)

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Create `backend/.env` (copy from `.env.example`):

```env
DATABASE_URL=sqlite:///./hospital.db
APP_NAME=Cuure.health API
LOG_LEVEL=INFO

# Required for booking confirmation emails
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
SMTP_USE_TLS=true
SMTP_FROM=Cuure Health <your-email@gmail.com>

# Comma-separated list of allowed Google OAuth client IDs
# (web/android/ios/expo) used to verify Google ID token audience.
GOOGLE_OAUTH_CLIENT_IDS=
```

For Gmail, use an [App Password](https://myaccount.google.com/apppasswords) (not your normal password).

For PostgreSQL:

```env
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/hospital_db
```

On booking, the patient receives a confirmation email (and the doctor if they have an email on file).

Start the server:

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Or from the repo root: `npm run backend`

API docs: [http://localhost:8000/docs](http://localhost:8000/docs)

Logs print as `TIME | LEVEL | cuure.* | message`. Set `LOG_LEVEL=DEBUG` for more detail.

Seed sample doctors (optional):

```bash
python seed_doctors.py
```

### Frontend

```bash
cd frontend
npm install --legacy-peer-deps
```

Create `frontend/.env` if needed:

```env
EXPO_PUBLIC_API_BASE_URL=http://localhost:8000/api
EXPO_PUBLIC_GEMINI_API_KEY=your_key_here
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=your-android-client-id.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=your-ios-client-id.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_EXPO_CLIENT_ID=your-expo-client-id.apps.googleusercontent.com
```

Use your machine’s LAN IP instead of `localhost` only when testing on a physical device.

```bash
npm start
```

Or from the repo root: `npm run frontend`

Frontend logs appear in Metro as `[Cuure:tag] …`. Set `EXPO_PUBLIC_LOG_LEVEL=debug` for more detail.

### Run both

```bash
npm install
npm run start:mac   # or: npm run start:win
```

## Project layout

```
backend/     FastAPI app, models, services
frontend/    Expo React Native app
scripts/     Cross-platform start helpers
```

## Features

- Browse doctors by specialization
- Book Video, In-Clinic, or At-Home appointments
- Slot availability with double-booking prevention
- Prescriptions and reports
- Booking confirmation emails (SMTP)
- AI health story bot (Gemini)
