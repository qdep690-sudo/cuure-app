<![CDATA[# 🏥 Cuure — Medical Appointment App

> A full-stack medical appointment booking platform built with **React Native (Expo)** and **FastAPI (Python)**.

---

## ✨ Features

| Area | Highlights |
|------|-----------|
| **Appointment Booking** | Browse doctors by specialization, view available time slots, book appointments with date/time picker |
| **Doctor Directory** | Detailed doctor profiles with ratings, fees, experience, certifications, and about sections |
| **Prescriptions & Reports** | View prescriptions, linked PDF documents, and medical reports in a timeline view |
| **AI Health Bot** | Floating chatbot powered by Google Gemini for quick health queries |
| **Search** | Full-text doctor search modal with specialization filters |
| **Multi-Platform** | Runs on Android, iOS, and web from a single codebase |

---

## 🏗️ Architecture

```
cuure-app/
├── backend/                   # FastAPI REST API
│   ├── app/
│   │   ├── controllers/       # Route handlers (doctors, bookings, patients, prescriptions, documents)
│   │   ├── core/              # App configuration & settings
│   │   ├── db/                # SQLAlchemy engine, session, Base
│   │   ├── models/            # ORM models (Doctor, Patient, Prescription, Document, DoctorSlot, AppointmentRequest)
│   │   ├── schemas/           # Pydantic request/response schemas
│   │   └── services/          # Business logic layer
│   ├── main.py                # FastAPI app entry point with CORS, routers, and auto-migration
│   ├── seed_doctors.py        # Database seeder (5 doctors, slots, patients, prescriptions)
│   └── requirements.txt       # Python dependencies
│
├── frontend/                  # React Native (Expo) mobile + web app
│   ├── src/
│   │   ├── components/        # Reusable UI components
│   │   │   ├── common/        # Button, Card, HamburgerMenu, HealthStoryBot (AI chatbot)
│   │   │   ├── home/          # TopBar, HeroCarousel, QuickActions, ConsultBanner, ClinicBanner
│   │   │   └── prescriptions/ # PrescriptionsReportsTimeline
│   │   ├── context/           # React context (UserContext)
│   │   ├── navigation/        # React Navigation (bottom tabs + stack navigators)
│   │   ├── screens/           # App screens (Home, Doctor, Booking, Availability, Profile, etc.)
│   │   ├── services/          # API client layer (axios-based, with interceptors)
│   │   └── styles/            # Shared color tokens
│   ├── App.tsx                # Root component
│   └── package.json
│
├── scripts/                   # Start scripts (cross-platform launcher)
│   ├── start.js               # Pre-flight checks + concurrent backend/frontend startup
│   └── utils.js               # OS detection, version checks, port availability
│
└── package.json               # Root monorepo package (concurrently)
```

---

## 🛠️ Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| **Frontend** | React Native (Expo) | SDK 54 |
| **UI Navigation** | React Navigation | v7 |
| **HTTP Client** | Axios | 1.15+ |
| **Language** | TypeScript | 5.9 |
| **Backend** | FastAPI | 0.115 |
| **ORM** | SQLAlchemy | 2.0 |
| **Database** | PostgreSQL (recommended) / SQLite | 14+ |
| **Python** | 3.10+ | — |
| **Node.js** | 18+ | — |

---

## 📋 Prerequisites

Make sure the following are installed before you begin. Run the listed command to verify each one.

| Tool | Verify Command | Required? |
|------|---------------|-----------|
| **Git** | `git --version` | ✅ Yes |
| **Node.js 18+** | `node --version` | ✅ Yes |
| **Python 3.10+** | `python --version` | ✅ Yes |
| **PostgreSQL 14+** | `psql --version` | 💡 Recommended (SQLite works too) |
| **Expo Go** (phone) | — | ➖ Optional |

**Download links:**
- [Git](https://git-scm.com/downloads) — On Windows, choose "Git Bash" and "Use Git from the command line"
- [Node.js](https://nodejs.org) — Download the **LTS** version (npm is included)
- [Python](https://python.org/downloads) — **Windows:** tick "Add Python to PATH" during install
- [PostgreSQL](https://www.postgresql.org/download/) — Note the superuser password you set during install
- Expo Go: [Android](https://play.google.com/store/apps/details?id=host.exp.exponent) · [iOS](https://apps.apple.com/app/expo-go/id982107779)

---

## 🚀 Getting Started

### 1. Clone the Repository

```bash
git clone <your-repo-url>
cd cuure-app
```

---

### 2. Backend Setup

```bash
cd backend
```

#### 2a. Create a Virtual Environment

```bash
# macOS / Linux
python3 -m venv .venv

# Windows
python -m venv .venv
```

#### 2b. Install Python Dependencies

```bash
# macOS / Linux
.venv/bin/pip install -r requirements.txt

# Windows
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

#### 2c. Create the `.env` File

Create `backend/.env` with **one** of these options:

**Option A — PostgreSQL (recommended)**
```env
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/hospital_db
```
> Replace `YOUR_PASSWORD` with the password you set during PostgreSQL installation.

**Option B — SQLite (zero setup)**
```env
DATABASE_URL=sqlite:///./medical_app.db
```

#### 2d. Create the Database *(PostgreSQL only — skip for SQLite)*

```sql
CREATE DATABASE hospital_db;
```
> Tables are created **automatically** when the backend starts — no migration scripts needed.

#### 2e. Start the Backend

```bash
# macOS / Linux
.venv/bin/python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Windows
.venv\Scripts\python.exe -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Verify at [http://localhost:8000/docs](http://localhost:8000/docs) — you should see the Swagger API page.

#### 2f. Seed Sample Data

```bash
# macOS / Linux
.venv/bin/python seed_doctors.py

# Windows
.venv\Scripts\python.exe seed_doctors.py
```

The seeder inserts:

| Data | Details |
|------|---------|
| **Doctors** | 5 doctors (General Physician, Dermatologist, Cardiologist) |
| **Slots** | Available time slots for the next 3 days |
| **Patients** | 2 sample patients |
| **Prescriptions** | 2 prescriptions with linked PDF documents |

> **Safe to re-run** — the seeder checks for existing records before inserting.

---

### 3. Frontend Setup

Open a **new terminal** from the project root:

```bash
cd frontend
npm install --legacy-peer-deps
```

> `--legacy-peer-deps` is needed because some packages haven't declared React 19 support yet.

#### 3a. Create the Frontend `.env` File

Create `frontend/.env`:

```env
EXPO_PUBLIC_API_BASE_URL=http://localhost:8000/api
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_key_here
```

| Situation | API URL |
|-----------|---------|
| Web browser / iOS simulator | `http://localhost:8000/api` |
| Android emulator | `http://10.0.2.2:8000/api` |
| Physical phone (same Wi-Fi) | `http://<your-laptop-ip>:8000/api` |

> **Gemini API Key** powers the AI health bot. Get a free key from [Google AI Studio](https://aistudio.google.com/apikey). Leave blank if you don't need the bot.

---

### 4. Install Root Dependencies

```bash
cd ..   # back to project root
npm install
```

---

### 5. Run the App

#### Option A — Two Terminals (recommended for first run)

**Terminal 1 — Backend:**
```bash
cd backend

# macOS / Linux
.venv/bin/python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Windows
.venv\Scripts\python.exe -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npx expo start
```

Then press `w` for web, `a` for Android emulator, or `i` for iOS simulator.

#### Option B — One Command (after first successful run)

```bash
# macOS / Linux
npm run start:mac

# Windows
npm run start:win
```

This launches both services with colour-coded output: **cyan** = frontend, **magenta** = backend.

---

## 🔌 API Endpoints

The backend exposes the following REST API routes:

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/` | Health check |
| `GET` | `/api/doctors` | List all doctors |
| `GET` | `/api/doctors/{id}` | Get doctor by ID |
| `GET` | `/api/doctors/{id}/availability` | Get doctor's available slots |
| `POST` | `/api/bookings` | Create a booking |
| `GET` | `/api/patients` | List all patients |
| `GET` | `/api/patients/{id}` | Get patient by ID |
| `GET` | `/api/prescriptions` | List all prescriptions |
| `GET` | `/api/prescriptions/patient/{id}` | Prescriptions for a patient |
| `GET` | `/api/documents/prescription/{id}` | Documents for a prescription |

> Full interactive docs available at [http://localhost:8000/docs](http://localhost:8000/docs) when the backend is running.

---

## 📱 App Screens

| Screen | Description |
|--------|-------------|
| **Home** | Hero carousel, quick action cards (Prescriptions, Appointments, Health), specialization grid, consultation banners |
| **Doctor Directory** | Browse all doctors with search, filter by specialization |
| **Doctor Profile** | Detailed view with rating, fee, experience, about, certificates |
| **Availability** | Calendar date picker + time slot grid for a selected doctor |
| **Booking** | Confirm appointment details and submit booking request |
| **Prescriptions & Reports** | Timeline view of prescriptions and reports with downloadable PDFs |
| **Profile** | User profile screen |

---

## 🐛 Troubleshooting

| Problem | Solution |
|---------|----------|
| `python` not found on Windows | Reinstall Python and tick **"Add Python to PATH"** |
| Can't connect from phone | Ensure same Wi-Fi. Set `EXPO_PUBLIC_API_BASE_URL` to your laptop's LAN IP |
| PostgreSQL connection refused | Verify the service is running and the password in `backend/.env` matches |
| `ModuleNotFoundError` | Use `.venv/bin/python` (macOS/Linux) or `.venv\Scripts\python.exe` (Windows) — not system Python |
| `EXPO_PUBLIC_*` not picked up | File must be named exactly `.env` inside `frontend/`. Restart Expo after changes |
| npm install fails with peer errors | Add `--legacy-peer-deps` in the frontend folder |
| Port 8000 in use | **macOS/Linux:** `lsof -ti:8000 \| xargs kill -9` · **Windows:** `netstat -ano \| findstr :8000` then `taskkill /PID <PID> /F` |

---

## 📄 License

This project is private and not licensed for public distribution.
]]>