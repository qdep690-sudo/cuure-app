# Cuure — Medical Appointment App

A full-stack medical appointment booking app.

- **Frontend** — React Native (Expo) — runs on Android, iOS, and web browser
- **Backend** — FastAPI (Python) — REST API server
- **Database** — PostgreSQL (or SQLite for quick local testing)

---

## Before You Begin — Install These First

If you are setting this project up for the first time, make sure every tool below is installed on your machine **before** you run any setup commands. Skip a tool only if you already have it.

---

### 1. Git
Used to clone (download) this repository.

- **Check if you have it:** open a terminal and run `git --version`
- **Download:** https://git-scm.com/downloads
- Install with default options. On Windows, choose *"Git Bash"* and *"Use Git from the command line"* when prompted.

---

### 2. Node.js (version 18 or higher)
Runs the frontend (React Native / Expo) and the root scripts that start both services at once.

- **Check if you have it:** `node --version` — must show `v18.x.x` or higher
- **Download:** https://nodejs.org — grab the **LTS** version
- Install with default options. npm is included automatically.

---

### 3. Python (version 3.10 or higher)
Runs the backend API server.

- **Check if you have it:** `python --version` (Windows) or `python3 --version` (macOS/Linux) — must show `3.10.x` or higher
- **Download:** https://python.org/downloads
- **Windows:** tick **"Add Python to PATH"** on the first installer screen — this is easy to miss and causes problems if skipped.
- **macOS:** Python 3.10+ can also be installed via Homebrew: `brew install python`

---

### 4. PostgreSQL (version 14 or higher) — *recommended, but SQLite works too*
The production database. If you just want to run the app quickly without installing a database, you can use SQLite instead (see Step 2c).

- **Check if you have it:** `psql --version`
- **Download:** https://www.postgresql.org/download/
- During installation you will be asked to create a **postgres superuser password** — write it down, you will need it in Step 2c.
- After installation, make sure the PostgreSQL service is **running** (it usually starts automatically).

---

### 5. Expo Go (on your phone) — *optional, only needed for physical device testing*
The app that lets your phone run Expo projects during development.

- **Android:** [Expo Go on Google Play](https://play.google.com/store/apps/details?id=host.exp.exponent)
- **iOS:** [Expo Go on App Store](https://apps.apple.com/app/expo-go/id982107779)

> You do **not** need Expo Go if you plan to test only in a web browser (`w` key) or an Android emulator.

---

### Summary checklist

| Tool | Required? | Purpose |
|------|-----------|---------|
| Git | Yes | Clone the repo |
| Node.js 18+ | Yes | Frontend + root scripts |
| Python 3.10+ | Yes | Backend API server |
| PostgreSQL 14+ | Recommended | Production database |
| Expo Go (phone) | Optional | Test on a real device |

Once all tools are installed, continue with the steps below.

---

## Step 1 — Clone the Repo

```bash
git clone <your-repo-url>
cd cuure-app
```

---

## Step 2 — Backend Setup

Open a terminal and follow every sub-step in order.

### 2a. Go into the backend folder

```bash
cd backend
```

### 2b. Create a Python Virtual Environment

A virtual environment keeps the project's Python packages isolated from the rest of your system — this avoids version conflicts.

```bash
# macOS / Linux
python3 -m venv .venv

# Windows
python -m venv .venv
```

You should now see a `.venv` folder inside `backend/`.

### 2c. Install Python Dependencies

```bash
# macOS / Linux
.venv/bin/pip install -r requirements.txt

# Windows
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

This installs FastAPI, SQLAlchemy, and all other backend libraries listed in `requirements.txt`.

### 2d. Create the `.env` File

The backend reads configuration (like the database password) from a `.env` file that you create locally — it is never committed to Git.

Create a new file called `.env` inside the `backend/` folder and paste one of the blocks below:

**Option A — PostgreSQL (recommended)**
```env
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/hospital_db
```
Replace `YOUR_PASSWORD` with the postgres superuser password you set during PostgreSQL installation.

**Option B — SQLite (no database installation needed)**
```env
DATABASE_URL=sqlite:///./medical_app.db
```
SQLite stores everything in a single file on disk. Good for a quick test, but PostgreSQL is recommended for full testing.

### 2e. Create the Database *(PostgreSQL only — skip if using SQLite)*

Open **pgAdmin** (installed with PostgreSQL) or the `psql` command-line tool and run:

```sql
CREATE DATABASE hospital_db;
```

> Tables inside the database are created **automatically** the first time the backend starts. You do not need to run any migration scripts.

### 2f. Verify the Backend Starts

```bash
# macOS / Linux
.venv/bin/python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Windows
.venv\Scripts\python.exe -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Open [http://localhost:8000/docs](http://localhost:8000/docs) in a browser — you should see the interactive Swagger API page. If you see it, the backend is working correctly.

### 2g. Seed the Database with Sample Data

Stop the server with **`Ctrl+C`**, then run:

```bash
# macOS / Linux
.venv/bin/python seed_doctors.py

# Windows
.venv\Scripts\python.exe seed_doctors.py
```

Expected output:
```
✅ Seed complete: doctors + slots inserted.
```

The seed script inserts the following sample data:

| Data | What gets added |
|------|----------------|
| **Doctors** | 5 doctors (General Physician, Dermatologist, Cardiologist) |
| **Slots** | Available time slots for the next 3 days |
| **Patients** | 2 sample patients |
| **Prescriptions** | 2 prescriptions with linked PDF documents |

> **Safe to re-run** — the seed script checks for existing records before inserting. Running it again will not create duplicates.

---

## Step 3 — Frontend Setup

Open a **new terminal**. Navigate to the frontend folder from the project root:

```bash
cd frontend
npm install --legacy-peer-deps
```

> `--legacy-peer-deps` is required because some packages (`react-native-linear-gradient`, `@react-navigation`) have not yet officially declared support for React 19. Without this flag npm throws a peer dependency conflict and refuses to install.

### 3a. Create the Frontend `.env` File

Create a new file called `.env` inside the `frontend/` folder with the following content:

```env
EXPO_PUBLIC_API_BASE_URL=http://localhost:8000/api
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_key_here
```

**Which API URL should I use?**

| Situation | Use this URL |
|-----------|-------------|
| Web browser or iOS simulator | `http://localhost:8000/api` |
| Android emulator | `http://10.0.2.2:8000/api` |
| Physical phone on same Wi-Fi | `http://192.168.x.x:8000/api` ← replace with your laptop's IP |

> To find your laptop's IP — macOS/Linux: run `ifconfig | grep "inet "` · Windows: run `ipconfig` and look for the IPv4 address under your Wi-Fi adapter.

**`EXPO_PUBLIC_GEMINI_API_KEY`** is used by the AI health bot. Get a free key from [Google AI Studio](https://aistudio.google.com/apikey) and paste it here. You can leave it blank for now if you don't need the bot.

---

## Step 4 — Install Root Dependencies

Go back to the root folder and install the root package:

```bash
# from anywhere, go to the project root
cd ..        # if you are inside frontend/
npm install
```

This installs `concurrently`, which is used by the one-command start script in Step 5. This is a **one-time** step.

---

## Step 5 — First Run

You need **two terminals** open at the same time.

**Terminal 1 — Start the backend**

```bash
cd backend

# macOS / Linux
.venv/bin/python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Windows
.venv\Scripts\python.exe -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

The backend is ready when you see `Uvicorn running on http://0.0.0.0:8000`.

**Terminal 2 — Start the frontend**

```bash
cd frontend
npx expo start
```

Expo will print a QR code and a menu in the terminal.

| Option | What to do |
|--------|------------|
| Android / iOS device | Open the Expo Go app, tap "Scan QR Code", point at the QR code in the terminal |
| Android emulator | Press `a` in the Expo terminal |
| iOS simulator *(macOS only)* | Press `i` in the Expo terminal |
| Web browser | Press `w` in the Expo terminal — no phone or emulator needed |

Confirm the app loads without errors. Once both services are running correctly, stop them both with `Ctrl+C`.

---

## Step 6 — From Next Time, One Command

After the first successful run, you can start everything with a single command from the **project root**:

```bash
# macOS / Linux
npm run start:mac

# Windows
npm run start:win
```

This launches both the frontend and backend together in one terminal with colour-coded output:
- **cyan** → frontend (Expo)
- **magenta** → backend (FastAPI)

Press `Ctrl+C` once to stop both.

---

## Troubleshooting

**`python` command not found on Windows**
Make sure you ticked "Add Python to PATH" during installation. If you missed it, reinstall Python and tick that option.

**Cannot connect to backend on a physical device**
Your phone and laptop must be on the same Wi-Fi network. Set `EXPO_PUBLIC_API_BASE_URL` in `frontend/.env` to your laptop's LAN IP (e.g. `http://192.168.1.42:8000/api`) and restart Expo.

**PostgreSQL connection refused**
Make sure the PostgreSQL service is running (check Services on Windows or `brew services list` on macOS). Verify the password in `backend/.env` matches what you set during Postgres installation. Or switch to SQLite.

**`ModuleNotFoundError` on backend start**
You ran `python` instead of the virtual environment Python. Always use `.venv/bin/python` (macOS/Linux) or `.venv\Scripts\python.exe` (Windows).

**`EXPO_PUBLIC_*` variables not picked up**
The file must be named exactly `.env` (not `.env.local` or `.env.txt`) inside the `frontend/` folder. Restart Expo after any `.env` change.

**npm install fails with peer dependency errors**
Always add `--legacy-peer-deps` when installing in the `frontend/` folder:
```bash
npm install --legacy-peer-deps
```

**Port 8000 already in use**
```bash
# macOS / Linux
lsof -ti:8000 | xargs kill -9

# Windows
netstat -ano | findstr :8000   # note the PID
taskkill /PID <PID> /F
```