## PostgreSQL setup (local) for Doctors + Slots

This project already uses PostgreSQL via `DATABASE_URL` (see `app/core/config.py`).

### 1) Install PostgreSQL
- Install PostgreSQL 14+ (Windows installer is fine).
- Ensure you remember your **postgres username/password**.

### 2) Create a database
Create a database named `hospital_db`.

You can do it from pgAdmin, or with `psql`:

```sql
CREATE DATABASE hospital_db;
```

### 3) Configure `DATABASE_URL`
Create a file `D:\App\linqway_app_backend\.env` (or edit it if it exists) and set:

```bash
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/hospital_db
```

### 4) Create tables
The backend calls `Base.metadata.create_all()` on startup, so just start the API once and it will create tables (including `doctors` and `doctor_slots`).

### 5) Seed doctors + slots (development)
Run:

```bash
python seed_doctors.py
```

This inserts/updates:
- Doctors with fields required by the new Doctor UI
- A small sample of slots for a few doctors for the next few dates

### 6) Point the mobile app to the backend
In the Expo app, set `EXPO_PUBLIC_API_BASE_URL` to your backend machine’s IP, e.g.:

```bash
EXPO_PUBLIC_API_BASE_URL=http://192.168.x.x:8000/api/v1
```

Then the app will call:
- `GET //v1/doctors`
- `GET /api/v1/doctors/{id}`
- `GET /api/v1/doctors/{id}/slots?from=YYYY-MM-DD&days=7`

### Notes (important)
- If you had an older `doctors` table schema already created, the fastest dev reset is to **drop the table** and restart the backend so it recreates it.\n
  Example:\n
  ```sql\n
  DROP TABLE IF EXISTS doctor_slots;\n
  DROP TABLE IF EXISTS doctors;\n
  ```\n
- For production, you should add Alembic migrations instead of relying on `create_all()`.

