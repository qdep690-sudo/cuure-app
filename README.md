## Cuure.health

Medical appointment platform: patients book doctors and nurses, providers manage their schedules and bookings, and admins verify providers and handle privacy requests.

| App | Folder | Stack |
| --- | --- | --- |
| API | `backend/` | FastAPI · SQLAlchemy · Alembic · SQLite (dev) / PostgreSQL (prod) |
| Patient & provider app | `frontend/` | React Native · Expo (Android, iOS, web) |
| Admin portal | `admin-web/` | React · Vite · MUI |

All three apps use the same backend and database.

## Prerequisites

- Python 3.11+
- Node.js 18+
- Expo Go or an Android emulator (optional, for device testing)

## Quick start

```bash
npm run install:all          # root, frontend and admin-web node modules
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt        # Windows: .venv\Scripts\pip install -r requirements.txt
cp .env.example .env                              # then fill in the values (see below)
cd ..
npm run start:win            # or: npm run start:mac
```

`start:win` / `start:mac` run pre-flight checks (Node, Python, venv, `.env` files) and then start the backend and the Expo app together. Run `npm run start:check` to run only the checks.

## Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

- API docs: <http://localhost:8000/docs>
- Health check: <http://localhost:8000/health>
- From the repo root, `npm run backend` does the same on macOS/Linux. It uses `.venv/bin/python`, so on Windows start uvicorn from the activated venv as shown above.

> If `pip install -r requirements.txt` is skipped or partial, Alembic will be missing and `python -m alembic` fails with *"'alembic' is a package and cannot be directly executed"*: Python picks up the local `alembic/` migrations folder instead. Reinstall the requirements to fix this.

### Configuration (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`. Main settings:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | `sqlite:///./hospital.db` for local dev, or `postgresql://postgres:PASSWORD@localhost:5432/hospital_db` |
| `SECRET_KEY` | JWT signing key. **Required in production**; without it a random key is used per process and sessions don't survive a restart |
| `DEBUG`, `LOG_LEVEL` | `LOG_LEVEL=DEBUG` for verbose logs |
| `CORS_ALLOWED_ORIGINS` | Comma-separated origins allowed to call the API |
| `GOOGLE_*_CLIENT_ID`, `GOOGLE_WEB_CLIENT_SECRET`, `GOOGLE_*_REDIRECT_URI` | Google sign-in (web, Android, iOS) |
| `GEMINI_API_KEY` | AI health-story analysis. Server-side only, never an `EXPO_PUBLIC_*` variable |
| `SUSHMITHA_ADMIN_PASSWORD`, `NIKHIL_ADMIN_PASSWORD`, `ADMIN_TOKEN_TTL_SECONDS` | Admin portal logins |
| `SMTP_*` | Booking confirmation emails. For Gmail, use an [App Password](https://myaccount.google.com/apppasswords) |
| `MEDICAL_STORAGE_BACKEND` | `local` (default) or `s3`. With S3, also set `MEDICAL_STORAGE_S3_BUCKET`, `AWS_REGION` and `MEDICAL_STORAGE_KMS_KEY_ID` |
| `CLAMAV_HOST`, `CLAMAV_PORT` | Virus scanning for uploaded medical documents |
| `SERVICE_ZONES_FILE`, `REQUIRE_BOOKING_LOCATION` | Serviceable areas (GeoJSON) and whether bookings must fall inside them |

Never commit `.env` files. They are git-ignored.

### Database migrations

The schema is managed with Alembic (`backend/alembic/`):

```bash
cd backend
python -m alembic upgrade head          # apply migrations
python -m alembic upgrade --sql head    # print the SQL instead (offline mode)
```

### Sample data (optional)

```bash
cd backend
python seed_doctors.py            # sample doctors
python seed_demo_accounts.py      # demo patient / doctor / nurse / caretaker logins
python seed_test_credentials.py   # test accounts for each role
python reset_and_seed.py          # wipe the local DB and reseed everything
```

Generated credential files (`test-credentials.*`, `backend/DEMO_CREDENTIALS.local`) are git-ignored.

### Logs

Backend logs print as `TIME | LEVEL | cuure.* | message`.

## Frontend (Expo app)

```bash
cd frontend
npm install --legacy-peer-deps
cp .env.example .env
npm start            # or from the repo root: npm run frontend
```

`frontend/.env`:

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | Backend URL, e.g. `http://localhost:8000` (the `/api` suffix is added automatically). On a physical device, use your machine's LAN IP instead of `localhost` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google sign-in. If one is empty, the Google button on that platform shows "not configured" |
| `EXPO_PUBLIC_GOOGLE_WEB_REDIRECT_URI` | Optional web OAuth redirect override |
| `EXPO_PUBLIC_LOG_LEVEL` | `debug` for verbose Metro logs (`[Cuure:tag] …`) |

Other commands:

```bash
npm run web            # run in the browser
npm run android        # native Android build (uses native Google Sign-In)
npm run build:apk      # EAS preview APK
npm run build:aab      # EAS production bundle
npx tsc --noEmit       # type-check
```

Build the web version and copy it into the backend (served as static files):

```bash
npm run build-frontend   # from the repo root
```

## Admin portal

```bash
cd admin-web
npm install
cp .env.example .env
npm run dev            # http://localhost:4173, or from the repo root: npm run admin
npm run build          # type-check and production build
```

`admin-web/.env`:

```env
VITE_API_BASE_URL=http://localhost:8000/api   # must include /api
```

Sign in with an admin username and the matching `*_ADMIN_PASSWORD` set in `backend/.env`. The portal covers dashboards, appointments, patients, doctor and nurse verification, the care team, and privacy requests.

## Testing

```bash
cd backend
.venv/bin/python -m pytest          # full suite (Windows: .venv\Scripts\python -m pytest)
.venv/bin/python -m pytest -m e2e   # end-to-end flows only (same as `npm run test:e2e` on macOS/Linux)
```

The suite covers authorization, booking and rescheduling, doctor and nurse verification, Google OAuth, privacy and account-deletion workflows, sensitive-data access, service zones, and migrations. The end-to-end suite also runs in GitHub Actions on pushes and pull requests ([.github/workflows/e2e.yml](.github/workflows/e2e.yml)).

Frontend checks:

```bash
cd frontend && npx tsc --noEmit
cd frontend && npm run test:serviceability
cd admin-web && npm run build
```

## Project layout

```
backend/
  main.py              FastAPI app, middleware, router registration
  app/controllers/     API routes (bookings, identity, privacy, admin, ...)
  app/models/          SQLAlchemy models
  app/schemas/         Pydantic request/response models
  app/services/        Mailer, service areas, doctor services
  app/core/            Config, auth, security, medical storage, verification
  alembic/             Database migrations
  tests/               Pytest suite
frontend/
  src/screens/         App screens (patient, doctor, nurse, care)
  src/components/      Shared UI components
  src/navigation/      Stack and tab navigators
  src/services/        API clients
  plugins/             Expo config plugins
admin-web/src/         Admin portal (pages, layout, services)
scripts/               Cross-platform start helpers
```

## Features

- Browse doctors by specialization and find nearby doctors and nurses
- Book video, in-clinic or at-home appointments, and book nurse care visits
- Slot availability with double-booking prevention; provider schedule management
- Rescheduling, visit outcomes, prescriptions and reports
- Google and Apple sign-in, with native Google Sign-In on Android
- Doctor license and nurse certificate verification, reviewed in the admin portal
- Privacy consent, data-export and deletion requests
- Encrypted medical document storage with virus scanning
- Booking confirmation emails (SMTP)
- AI health story bot (Gemini)
