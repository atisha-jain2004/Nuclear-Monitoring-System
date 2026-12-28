import csv
import io
from datetime import datetime, timedelta
from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import desc
from .database import Base, engine, get_db
from .models import User, Sensor, Reading, Alert, AuditLog
from .security import hash_password, verify_password, create_token, current_user
from .simulator import seed_sensors, generate_readings, CONFIG
from .detection import detect_anomalies

app = FastAPI(title="Facility Monitoring Simulation API", version="2.0.0",
              description="Educational synthetic-data monitoring API. Not a real facility safety system.")
app.add_middleware(CORSMiddleware, allow_origins=[
    "http://localhost:5173",
    "https://nuclear-monitoring-system.vercel.app"
],
                   allow_credentials=True, allow_methods=["GET", "POST"], allow_headers=["*"])

@app.on_event("startup")
def startup():
    Base.metadata.create_all(bind=engine)
    db = next(get_db())
    try:
        seed_sensors(db)
        if not db.query(User).filter_by(email="admin@example.com").first():
            db.add(User(email="admin@example.com", password_hash=hash_password("ChangeMe123!"), role="admin"))
            db.commit()
        if db.query(Reading).count() == 0:
            generate_readings(db, 25)
    finally:
        db.close()

@app.get("/api/health")
def health():
    return {"status": "ok", "message": "Simulation API is running", "mode": "synthetic_demo"}

@app.post("/api/auth/login")
def login(payload: dict, db: Session = Depends(get_db)):
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    user = db.query(User).filter_by(email=email).first()
    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    db.add(AuditLog(user_email=user.email, action="Signed in"))
    db.commit()
    return {"access_token": create_token(user), "token_type": "bearer"}

@app.get("/api/me")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "email": user.email, "role": user.role}

@app.get("/api/sensors")
def sensors(db: Session = Depends(get_db), user: User = Depends(current_user)):
    result = []
    for sensor in db.query(Sensor).order_by(Sensor.id).all():
        latest = db.query(Reading).filter_by(sensor_id=sensor.id).order_by(desc(Reading.recorded_at)).first()
        result.append({"id": sensor.id, "name": sensor.name, "kind": sensor.kind, "unit": sensor.unit,
                       "last_seen": latest.recorded_at.isoformat() if latest else None,
                       "status": "Online" if latest and (datetime.utcnow() - latest.recorded_at).total_seconds() < 300 else ("Stale" if latest else "No data")})
    return result

@app.post("/api/simulation/tick")
def tick(db: Session = Depends(get_db), user: User = Depends(current_user)):
    created = generate_readings(db, 1)
    db.add(AuditLog(user_email=user.email, action="Generated synthetic sensor readings"))
    db.commit()
    return {"created": len(created), "message": "Synthetic readings generated"}

@app.get("/api/readings")
def readings(sensor_id: int | None = None, limit: int = Query(150, ge=1, le=5000),
             start: datetime | None = None, end: datetime | None = None,
             db: Session = Depends(get_db), user: User = Depends(current_user)):
    query = db.query(Reading)
    if sensor_id is not None:
        query = query.filter(Reading.sensor_id == sensor_id)
    if start:
        query = query.filter(Reading.recorded_at >= start)
    if end:
        query = query.filter(Reading.recorded_at <= end)
    rows = query.order_by(desc(Reading.recorded_at)).limit(limit).all()
    return [{"id": r.id, "sensor_id": r.sensor_id, "value": r.value,
             "recorded_at": r.recorded_at.isoformat()} for r in rows]

@app.get("/api/alerts")
def alerts(status: str = Query("all", pattern="^(all|open|acknowledged)$"),
           db: Session = Depends(get_db), user: User = Depends(current_user)):
    query = db.query(Alert)
    if status == "open": query = query.filter(Alert.acknowledged.is_(False))
    if status == "acknowledged": query = query.filter(Alert.acknowledged.is_(True))
    rows = query.order_by(desc(Alert.created_at)).limit(500).all()
    return [{"id": a.id, "sensor_id": a.sensor_id, "reading_id": a.reading_id,
             "severity": a.severity, "message": a.message, "acknowledged": a.acknowledged,
             "created_at": a.created_at.isoformat()} for a in rows]

@app.post("/api/alerts/{alert_id}/acknowledge")
def acknowledge(alert_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    alert = db.get(Alert, alert_id)
    if not alert: raise HTTPException(status_code=404, detail="Alert not found")
    if not alert.acknowledged:
        alert.acknowledged = True
        db.add(AuditLog(user_email=user.email, action=f"Acknowledged alert {alert_id}"))
        db.commit()
    return {"message": "Alert acknowledged", "alert_id": alert_id}

@app.get("/api/analytics")
def analytics(db: Session = Depends(get_db), user: User = Depends(current_user)):
    output = []
    for sensor in db.query(Sensor).order_by(Sensor.id).all():
        rows = db.query(Reading).filter_by(sensor_id=sensor.id).order_by(desc(Reading.recorded_at)).limit(500).all()
        result = detect_anomalies([r.value for r in reversed(rows)])
        output.append({"sensor_id": sensor.id, "sensor_name": sensor.name, **result["summary"]})
    return {"sensors": output, "note": "Analysis is performed on recent synthetic readings and is not a validated safety method."}

@app.get("/api/anomalies")
def anomalies(sensor_id: int | None = None, limit: int = Query(200, ge=1, le=1000),
              db: Session = Depends(get_db), user: User = Depends(current_user)):
    query = db.query(Reading)
    if sensor_id is not None: query = query.filter(Reading.sensor_id == sensor_id)
    rows = query.order_by(desc(Reading.recorded_at)).limit(limit).all()
    rows.reverse()
    # Never combine unlike measurement units into one statistical population.
    grouped = {}
    for row in rows:
        grouped.setdefault(row.sensor_id, []).append(row)
    results = []
    summaries = []
    for channel_id, channel_rows in grouped.items():
        detection = detect_anomalies([row.value for row in channel_rows])
        summaries.append(detection["summary"])
        results.extend({"reading_id": row.id, "sensor_id": row.sensor_id,
                        "recorded_at": row.recorded_at.isoformat(), **item}
                       for row, item in zip(channel_rows, detection["results"]))
    results.sort(key=lambda item: item["recorded_at"])
    summary = {"count": sum(item["count"] for item in summaries),
               "anomalies": sum(item["anomalies"] for item in summaries),
               "z_score_anomalies": sum(item["z_score_anomalies"] for item in summaries),
               "iforest_anomalies": sum(item["iforest_anomalies"] for item in summaries),
               "method": "Per-channel Z-score + Isolation Forest", "educational_only": True}
    return {"summary": summary, "results": results,
            "disclaimer": "Synthetic educational analysis only; not a safety or hazard detector."}

@app.get("/api/audit")
def audit(db: Session = Depends(get_db), user: User = Depends(current_user)):
    return [{"id": r.id, "user_email": r.user_email, "action": r.action,
             "created_at": r.created_at.isoformat()}
            for r in db.query(AuditLog).order_by(desc(AuditLog.created_at)).limit(250).all()]

@app.get("/api/export/readings.csv")
def export_readings(db: Session = Depends(get_db), user: User = Depends(current_user)):
    stream = io.StringIO(); writer = csv.writer(stream)
    writer.writerow(["reading_id", "sensor_id", "value", "recorded_at"])
    for r in db.query(Reading).order_by(desc(Reading.recorded_at)).limit(10000).all():
        writer.writerow([r.id, r.sensor_id, r.value, r.recorded_at.isoformat()])
    stream.seek(0)
    db.add(AuditLog(user_email=user.email, action="Exported sensor readings CSV")); db.commit()
    return StreamingResponse(iter([stream.getvalue()]), media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=facility-readings.csv"})
