# Medical App — Setup Guide

A full-stack medical appointment booking app.

- **Frontend** — React Native (Expo)
- **Backend** — FastAPI (Python)
- **Database** — PostgreSQL (or SQLite for quick local testing)

---

## Prerequisites

| Tool | Minimum Version | Download |
|------|----------------|----------|
| Node.js | 18+ | https://nodejs.org |
| Python | 3.10+ | https://python.org |
| PostgreSQL | 14+ | https://postgresql.org *(optional — see SQLite below)* |

---

## Step 1 — Clone the Repo

```bash
git clone <your-repo-url>
cd App
```

---

## Step 2 — Backend Setup

### 2a. Create Virtual Environment

```bash
cd backend

# macOS / Linux
python3 -m venv .venv

# Windows
python -m venv .venv
```

### 2b. Install Python Dependencies

```bash
# macOS / Linux
.venv/bin/pip install -r requirements.txt

# Windows
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

### 2c. Create `.env` File

```bash
# macOS / Linux
cp .env.example .env

# Windows
copy .env.example .env
```

Open `backend/.env` and set your database connection:

```env
# PostgreSQL
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/medical_app

# OR SQLite (no PostgreSQL install needed)
DATABASE_URL=sqlite:///./medical_app.db
```

### 2d. Create the Database *(PostgreSQL only)*

Run this in psql or pgAdmin:

```sql
CREATE DATABASE medical_app;
```

> Tables are created **automatically** when the backend starts. No migrations needed.

### 2e. Verify Backend

Start it manually to confirm it works:

```bash
# macOS / Linux
.venv/bin/python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Windows
.venv\Scripts\python.exe -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Open [http://localhost:8000/docs](http://localhost:8000/docs) — you should see the Swagger API page.

### 2f. Seed the Database

Once you've confirmed the Swagger page loads, go back to the terminal and press **`Ctrl+C` to stop the server**. Then run the seed script:

```bash
# macOS / Linux
.venv/bin/python seed_doctors.py

# Windows
.venv\Scripts\python.exe seed_doctors.py
```

You should see:
```
✅ Seed complete: doctors + slots inserted.
```

This inserts the following sample data into your database:

| Data | What gets added |
|------|----------------|
| **Doctors** | 5 doctors (General Physician, Dermatologist, Cardiologist) |
| **Slots** | Available time slots for the next 3 days |
| **Patients** | 2 sample patients (Tarun Ravi, Ananya R) |
| **Prescriptions** | 2 prescriptions with linked PDF documents |

> **Safe to re-run** — the seed script checks for existing records before inserting. Running it again updates existing data without creating duplicates.

---

## Step 3 — Frontend Setup

```bash
cd ../frontend
npm install --legacy-peer-deps
```

> `--legacy-peer-deps` is required because some packages (like `react-native-linear-gradient` and `@react-navigation`) haven't officially declared support for React 19 yet. Without this flag, npm will throw a peer dependency conflict error and refuse to install.

### 3a. Create `.env` File

```bash
# macOS / Linux
cp .env.example .env

# Windows
copy .env.example .env
```

Open `frontend/.env` and set the backend URL:

```env
EXPO_PUBLIC_API_BASE_URL=http://localhost:8000/api
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_key_here
```

**Which URL to use?**

| Situation | URL |
|-----------|-----|
| Web browser / iOS simulator | `http://localhost:8000/api` |
| Android emulator | `http://10.0.2.2:8000/api` |
| Physical phone (same Wi-Fi) | `http://192.168.x.x:8000/api` ← your laptop's IP |

> Find your IP → macOS/Linux: `ifconfig | grep "inet "` · Windows: `ipconfig`

---

## Step 4 — Install Root Dependencies *(optional)*

The root folder has just **one package** — `concurrently` — which is only needed if you want to run both services with a single command later. If you are happy always using two separate terminals, **skip this step entirely**.

If you want the one-command start:

```bash
cd ..
npm install
```

---

## Step 5 — First Run (Start Separately)

Make sure you are in the root `App/` folder. On the very first run, start frontend and backend in **separate terminals** to confirm each works independently.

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

Scan the QR code with Expo Go on your phone, or press `a` / `i` / `w` to open on emulator or browser. Confirm the app loads correctly.

Once both are working individually, stop both terminals (`Ctrl+C`).

---

## Step 6 — From Next Time, One Command

After the first run, you can launch everything together from the root folder:

```bash
# macOS / Linux
npm run start:mac

# Windows
npm run start:win
```

This launches **both frontend and backend in one terminal** with color-coded output:
- 🔵 **cyan** → frontend (Expo)
- 🟣 **magenta** → backend (FastAPI)

---

## Viewing the App

After running the start command, Expo will print a QR code and menu:

| Option | How |
|--------|-----|
| Android device | Install [Expo Go](https://expo.dev/go), scan QR code |
| iOS device | Install [Expo Go](https://expo.dev/go), scan QR code |
| Android emulator | Press `a` in terminal |
| iOS simulator *(macOS only)* | Press `i` in terminal |
| Web browser | Press `w` in terminal |

---

## Troubleshooting

**Cannot connect to backend on physical device**
Set `EXPO_PUBLIC_API_BASE_URL` to your laptop's LAN IP (e.g. `http://192.168.1.42:8000/api`) and restart Expo.

**PostgreSQL connection refused**
Make sure Postgres is running and the password in `backend/.env` matches your Postgres user. Or switch to SQLite.

**`ModuleNotFoundError` on backend start**
Always run Python via `.venv/bin/python` (macOS) or `.venv\Scripts\python.exe` (Windows) — not a global `python`.

**`EXPO_PUBLIC_*` variables not picked up**
File must be named exactly `.env` inside the `frontend/` folder. Restart Expo after any `.env` change.

**Port 8000 already in use**
```bash
# macOS / Linux
lsof -ti:8000 | xargs kill -9

# Windows
netstat -ano | findstr :8000   # note the PID
taskkill /PID <PID> /F
```