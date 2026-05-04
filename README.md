# Cuure.health — Run Locally

A doctor/patient management app with a **FastAPI** backend and an **Expo React Native** frontend.

---

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Python | 3.11+ | [python.org](https://python.org) |
| Node.js | 18+ | [nodejs.org](https://nodejs.org) |
| PostgreSQL | 14+ | Or skip it — the backend falls back to SQLite automatically |
| Expo Go | latest | [iOS](https://apps.apple.com/app/expo-go/id982107779) · [Android](https://play.google.com/store/apps/details?id=host.exp.exponent) — only needed for physical device testing |

---

## 1 — Backend

### 1.1 Install dependencies

```bash
cd App/backend

python -m venv .venv

# macOS / Linux
source .venv/bin/activate

# Windows
.venv\Scripts\activate

pip install -r requirements.txt
```

`requirements.txt` installs:
`fastapi 0.115`, `uvicorn[standard] 0.30`, `sqlalchemy 2.0`, `psycopg2-binary 2.9`, `pydantic 2.9`, `pydantic-settings 2.5`, `python-dotenv 1.0`

---

### 1.2 Set environment variables

Create `App/backend/.env`:

```env
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/medical_app
```

**If you don't have PostgreSQL**, omit `DATABASE_URL` entirely. The backend will automatically fall back to a local SQLite file (`medical_app.db`) with no extra setup needed.

Optional variables (all can be omitted — booking still works, emails are skipped):

```env
APP_NAME=Cuure.health API
DEBUG=false

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=you@gmail.com
SMTP_PASSWORD=your_app_password
SMTP_USE_TLS=true
SMTP_FROM=no-reply@cuure.health
```

---

### 1.3 Create the database (PostgreSQL only)

```sql
CREATE DATABASE medical_app;
```

---

### 1.4 Start the server

```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

The server starts at **`http://localhost:8000`**.
Interactive API docs: **`http://localhost:8000/docs`**

Tables are created automatically on first startup — no migration step needed.

#### Optional: seed sample doctors

```bash
python seed_doctors.py
```

---

## 2 — Frontend

### 2.1 Install dependencies

```bash
cd App/frontend
npm install
```

---

### 2.2 Set environment variables

Create `App/frontend/.env`:

```env
EXPO_PUBLIC_API_BASE_URL=http://YOUR_LOCAL_IP:8000/api
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_key_here
```

**Finding your local IP:**

```bash
# macOS / Linux
ifconfig | grep "inet "

# Windows
ipconfig
# Look for: IPv4 Address . . . 192.168.x.x
```

> **Do not use `localhost`** — physical devices and emulators can't reach it.
> Use your machine's actual LAN IP, e.g. `http://192.168.1.100:8000/api`.
>
> `EXPO_PUBLIC_GEMINI_API_KEY` is optional. The app works without it — only the AI chatbot feature is disabled.

---

### 2.3 Start Expo

```bash
npm start
```

| Target | Command | Notes |
|---|---|---|
| All platforms (QR code) | `npm start` | Scan with Expo Go on your phone |
| Android emulator | `npm run android` | Runs `expo start --android` |
| iOS simulator | `npm run ios` | macOS only, runs `expo start --ios` |
| Web browser | `npm run web` | Runs `expo start --web` |

---

## 3 — Verify everything is working

Once both are running, open a browser and check:

```
http://localhost:8000/docs        ← Swagger UI with all API endpoints
http://localhost:8000/            ← Returns { "status": "ok" }
```

On your device, the app should load the doctor list from the backend. If it doesn't, double-check that `EXPO_PUBLIC_API_BASE_URL` uses your correct local IP and that both terminals are running.

---

## Project layout (quick reference)

```
App/
├── backend/
│   ├── main.py              # FastAPI app entry point
│   ├── requirements.txt     # Python dependencies
│   ├── seed_doctors.py      # Optional sample data script
│   ├── .env                 # Your local environment variables
│   └── app/
│       ├── controllers/     # Route handlers
│       ├── models/          # SQLAlchemy table definitions
│       ├── schemas/         # Pydantic validation models
│       ├── services/        # Business logic + email sender
│       ├── db/database.py   # DB engine (PostgreSQL or SQLite)
│       └── core/config.py   # Settings loaded from .env
│
└── frontend/
    ├── App.tsx              # Root component
    ├── package.json         # Node dependencies + scripts
    ├── .env                 # Your local environment variables
    └── src/
        ├── screens/         # One file per screen
        ├── components/      # Reusable UI components
        ├── navigation/      # Tab and stack navigators
        ├── services/        # Axios API client (api.ts, bookingApi.ts)
        ├── context/         # UserContext global state
        └── styles/          # colors.ts, spacing.ts
```
