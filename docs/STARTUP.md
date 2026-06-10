# Startup Guide

This document explains how to start the Cuure Medical App (frontend + backend) and troubleshoot common startup issues.

---

## Quick Start

```bash
# Start both frontend and backend with one command
npm run start:win        # Windows
npm run start:mac        # macOS/Linux

# Auto-detect OS
npm run start            # Automatically detects your OS
```

The startup process will:
1. Run pre-flight checks (Node.js, Python, ports, venv, dependencies)
2. Start the backend (FastAPI on port 8000)
3. Start the frontend (Expo on port 3000)
4. Display both services' output with clear prefixes

Press **Ctrl+C** to cleanly shut down both services.

---

## Pre-flight Checks

Before starting the services, the startup script automatically validates:

- ✓ Node.js version ≥ 18
- ✓ Python version ≥ 3.10
- ✓ Backend `.venv` exists
- ✓ Backend `requirements.txt` exists
- ✓ Frontend `node_modules` installed
- ✓ Root `node_modules` installed
- ✓ Port 3000 available (frontend)
- ✓ Port 8000 available (backend)
- ✓ Backend `.env` file exists
- ✓ Frontend `.env` file exists

If any check fails, you'll see a clear error message with instructions to fix it.

### Run Pre-flight Checks Only

```bash
npm run start:check
```

This runs all checks without starting services. Useful for diagnosing setup issues.

---

## Configuration

### Backend Setup (`.env`)

The backend needs a `.env` file with database and SMTP configuration:

```bash
# Copy the example
cp backend/.env.example backend/.env

# Edit with your settings
nano backend/.env          # Linux/Mac
notepad backend\.env       # Windows
```

**Required variables:**
- `DATABASE_URL` — PostgreSQL connection string
- `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` — Email configuration

See `backend/.env.example` for detailed documentation.

### Frontend Setup (`.env`)

The frontend needs a `.env` file with API configuration:

```bash
# Copy the example
cp frontend/.env.example frontend/.env

# Edit with your settings
nano frontend/.env          # Linux/Mac
notepad frontend\.env       # Windows
```

**Required variables:**
- `EXPO_PUBLIC_API_BASE_URL` — Backend API URL (e.g., `http://localhost:8000/api`)

See `frontend/.env.example` for detailed documentation.

---

## Initial Setup

### First Time Setup

```bash
# 1. Install dependencies
npm install
npm install --prefix ./frontend

# 2. Create Python virtual environment (backend)
cd backend
python -m venv .venv
pip install -r requirements.txt
cd ..

# 3. Setup environment variables
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
# Edit both .env files with your configuration

# 4. Start the app
npm run start:win        # Windows
npm run start:mac        # macOS/Linux
```

### Or use the shortcut:

```bash
# Install all dependencies at once
npm run install:all

# Then setup venv and .env as above
```

---

## Troubleshooting

### Error: "Python venv not found"

**Problem:** `backend/.venv` directory doesn't exist

**Fix:**
```bash
cd backend
python -m venv .venv
pip install -r requirements.txt
cd ..
```

### Error: "Port 8000 is already in use"

**Problem:** Another process is using port 8000 (backend)

**Fix (Windows):**
```bash
netstat -ano | findstr :8000
taskkill /PID <PID> /F
```

**Fix (macOS/Linux):**
```bash
lsof -ti:8000 | xargs kill -9
```

### Error: "Port 3000 is already in use"

**Problem:** Another process is using port 3000 (frontend)

**Fix (Windows):**
```bash
netstat -ano | findstr :3000
taskkill /PID <PID> /F
```

**Fix (macOS/Linux):**
```bash
lsof -ti:3000 | xargs kill -9
```

### Error: "Node.js version 18+ required"

**Problem:** Your Node.js version is too old

**Fix:** Update Node.js from https://nodejs.org (LTS version recommended)

### Error: "Python 3.10+ required"

**Problem:** Your Python version is too old

**Fix:** Update Python from https://python.org

### Error: "Backend .env not found"

**Problem:** Missing `backend/.env` configuration file

**Fix:**
```bash
cp backend/.env.example backend/.env
nano backend/.env      # Edit with your SMTP and database settings
```

### Error: "Frontend .env not found"

**Problem:** Missing `frontend/.env` configuration file

**Fix:**
```bash
cp frontend/.env.example frontend/.env
nano frontend/.env     # Edit with your API URL
```

### Backend starts but SMTP emails not sending

**Problem:** SMTP credentials or configuration incorrect

**Check:**
1. Verify `backend/.env` has correct SMTP settings
2. Check backend logs for error messages
3. For Gmail: Use an "App Password", not your main password (https://myaccount.google.com/apppasswords)
4. Run backend separately to see detailed error output:
   ```bash
   cd backend
   .venv\Scripts\python.exe -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
   ```

### Services start but are slow

**Problem:** Development mode is enabled (`--reload` for backend, watch for frontend)

**Expected:** First startup takes 30-60 seconds. Subsequent starts are faster.

**To optimize:** Create `.env` with `DEBUG=false` (though reload will still be on in dev)

### Ctrl+C doesn't cleanly shut down

**Problem:** Processes may be stuck

**Fix (Windows):**
```bash
taskkill /F /IM node.exe
taskkill /F /IM python.exe
```

**Fix (macOS/Linux):**
```bash
killall node
killall python
```

---

## Development Workflow

### Running Only Backend

```bash
cd backend
.venv\Scripts\python.exe -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### Running Only Frontend

```bash
npm start --prefix ./frontend
```

### Accessing the App

- **Frontend:** http://localhost:3000 (Expo)
- **Backend API:** http://localhost:8000 (FastAPI docs at /docs)
- **API Endpoint:** http://localhost:8000/api

---

## Environment Variables Reference

See:
- `backend/.env.example` — Backend configuration
- `frontend/.env.example` — Frontend configuration

---

## Getting Help

If the startup script shows an error:
1. Read the error message carefully (it should be actionable)
2. Follow the suggested fix
3. Run `npm run start:check` to diagnose
4. Check this guide's Troubleshooting section

For persistent issues:
- Check both `.env` files are correctly configured
- Verify ports 3000 and 8000 are available
- Ensure all dependencies are installed (`npm install` and `pip install -r requirements.txt`)
- Try running services separately to isolate issues
