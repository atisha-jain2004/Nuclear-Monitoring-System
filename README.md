# Facility Monitor — Nuclear Facility Monitoring Simulation

A full-stack educational monitoring dashboard using **synthetic sensor readings only**. It demonstrates REST API development, authentication, time-series visualization, anomaly-screening methods, alert workflows, audit records and CSV reporting.

> **Safety boundary:** This is not a nuclear facility system. It does not connect to real equipment, radiation instrumentation, industrial control networks or safety systems. All channels, values and thresholds are invented for software demonstration. Z-score and Isolation Forest outputs are not validated safety or hazard detections.

## Stack
- Frontend: React 18, Vite, Axios, Recharts, Lucide React
- Backend: Python, FastAPI, SQLAlchemy, SQLite, JWT
- Analytics: NumPy, scikit-learn (Z-score + Isolation Forest)
- Optional packaging: Docker Compose

## Project structure

```text
nuclear-monitoring-system/
├── backend/
│   ├── app/                 # API, database, models, auth, simulation, detection
│   ├── tests/               # Detection unit tests
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/                 # React app, API client, styles
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

## Run locally in VS Code on Windows

### Prerequisites
- Python 3.10 or newer
- Node.js 18 or newer (Node 20 recommended)
- VS Code

Open the extracted project root folder in VS Code. Open two separate terminals.

### Terminal 1 — backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

If PowerShell blocks activation, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` and activate again. If `python` is not recognized, install Python from https://www.python.org/downloads/windows/ and enable **Add Python to PATH**, then restart VS Code. The `py` launcher is optional; the instructions use `python`.

Backend: http://127.0.0.1:8000
API docs: http://127.0.0.1:8000/docs

### Terminal 2 — frontend

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL, normally http://localhost:5173.

## Demo login
- Email: `admin@example.com`
- Password: `ChangeMe123!`

Change the demo password and use a strong secret before exposing the application beyond your local machine. Set `FACILITY_JWT_SECRET` in the backend environment. Never commit `.env` files or production secrets.

## Features
- JWT login and protected API endpoints
- Responsive dark navy / teal dashboard
- Dedicated Overview, Sensor Monitoring, Alerts, Analytics & Reports, and Audit Records pages
- Synthetic sensor reading generation and SQLite persistence
- Per-channel history chart and date filtering
- Sensor status and latest sample information
- Z-score and Isolation Forest screening with per-sample explanations
- Alert filtering and acknowledgement with audit trail
- CSV export and print-to-PDF report workflow
- Five-second dashboard refresh
- Dockerfiles and Docker Compose
- Unit tests for anomaly detection

## API routes
- `GET /api/health`
- `POST /api/auth/login`
- `GET /api/me`
- `GET /api/sensors`
- `POST /api/simulation/tick`
- `GET /api/readings?limit=500&sensor_id=1&start=...&end=...`
- `GET /api/alerts?status=all|open|acknowledged`
- `POST /api/alerts/{alert_id}/acknowledge`
- `GET /api/analytics`
- `GET /api/anomalies?limit=300&sensor_id=1`
- `GET /api/audit`
- `GET /api/export/readings.csv`

All routes except `/api/health` and `/api/auth/login` require a Bearer token.

## Tests
From the `backend` directory:

```powershell
python -m pip install pytest
python -m pytest
```

## Docker Compose (optional)
From the project root:

```powershell
docker compose up --build
```

Frontend: http://localhost:5173
Backend API: http://localhost:8000/docs

For a real deployment, configure a unique `FACILITY_JWT_SECRET`, replace the demo credentials, use HTTPS, configure a production database and review CORS, rate limiting, logging and access policies. This educational project must not be adapted as a real facility safety/control system.
