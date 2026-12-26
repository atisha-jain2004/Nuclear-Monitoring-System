# Facility Monitoring & Anomaly Detection (Educational Simulation)

A runnable full-stack VS Code project using synthetic sensor readings only. It is not a real nuclear facility monitoring, safety, or control system. All values/thresholds are illustrative.

## Requirements
- Python 3.10+
- Node.js 18+
- VS Code

## Run it

### Backend (Terminal 1)
```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```
If PowerShell blocks activation, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` in that terminal, then activate again.

Backend: http://127.0.0.1:8000  
API documentation: http://127.0.0.1:8000/docs

### Frontend (Terminal 2)
```powershell
cd frontend
npm install
npm run dev
```
Open the localhost URL printed by Vite (usually http://localhost:5173).

Demo login: `admin@example.com` / `ChangeMe123!`

For a real deployment, replace the demo secret/password, configure environment variables, HTTPS, database migrations, rate limiting and security review. This project is for learning and portfolio demonstration only.
