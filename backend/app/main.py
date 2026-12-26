import io, csv
from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import desc
from .database import Base, engine, get_db
from .models import User, Sensor, Reading, Alert, AuditLog
from .security import hash_password, verify_password, create_token, current_user
from .simulator import seed_sensors, generate_readings
from .detection import detect_anomalies

app = FastAPI(title="Facility Monitoring Simulation API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"],
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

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
    return {"status": "ok", "message": "Simulation API is running"}

@app.post("/api/auth/login")
def login(payload: dict, db: Session = Depends(get_db)):
    user = db.query(User).filter_by(email=payload.get("email", "").lower()).first()
    if not user or not verify_password(payload.get("password", ""), user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect")
    db.add(AuditLog(user_email=user.email, action="Signed in"))
    db.commit()
    return {"access_token": create_token(user), "token_type": "bearer"}

@app.get("/api/me")
def me(user: User = Depends(current_user)):
    return {"id": user.id, "email": user.email, "role": user.role}

@app.get("/api/sensors")
def sensors(db: Session = Depends(get_db), user: User = Depends(current_user)):
    return [{"id": s.id, "name": s.name, "kind": s.kind, "unit": s.unit}
            for s in db.query(Sensor).order_by(Sensor.id).all()]

@app.post("/api/simulation/tick")
def tick(db: Session = Depends(get_db), user: User = Depends(current_user)):
    return {"created": len(generate_readings(db, 1)), "message": "Synthetic readings generated"}

@app.get("/api/readings")
def readings(sensor_id: int | None = None, limit: int = Query(90, ge=1, le=1000),
             db: Session = Depends(get_db), user: User = Depends(current_user)):
    query = db.query(Reading)
    if sensor_id:
        query = query.filter(Reading.sensor_id == sensor_id)
    rows = query.order_by(desc(Reading.recorded_at)).limit(limit).all()
    return [{"id": r.id, "sensor_id": r.sensor_id, "value": r.value,
             "recorded_at": r.recorded_at.isoformat()} for r in rows]

@app.get("/api/alerts")
def alerts(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.query(Alert).order_by(desc(Alert.created_at)).limit(100).all()
    return [{"id": a.id, "sensor_id": a.sensor_id, "reading_id": a.reading_id,
             "severity": a.severity, "message": a.message, "acknowledged": a.acknowledged,
             "created_at": a.created_at.isoformat()} for a in rows]

@app.post("/api/alerts/{alert_id}/acknowledge")
def acknowledge(alert_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.acknowledged = True
    db.add(AuditLog(user_email=user.email, action=f"Acknowledged alert {alert_id}"))
    db.commit()
    return {"message": "Alert acknowledged"}

@app.get("/api/analytics")
def analytics(db: Session = Depends(get_db), user: User = Depends(current_user)):
    output = []
    for sensor in db.query(Sensor).all():
        rows = db.query(Reading).filter_by(sensor_id=sensor.id).order_by(desc(Reading.recorded_at)).limit(200).all()
        summary = detect_anomalies([r.value for r in rows])["summary"]
        output.append({"sensor_id": sensor.id, "sensor_name": sensor.name, **summary})
    return {"sensors": output}

@app.get("/api/audit")
def audit(db: Session = Depends(get_db), user: User = Depends(current_user)):
    return [{"id": r.id, "user_email": r.user_email, "action": r.action,
             "created_at": r.created_at.isoformat()}
            for r in db.query(AuditLog).order_by(desc(AuditLog.created_at)).limit(100).all()]

@app.get("/api/export/readings.csv")
def export_readings(db: Session = Depends(get_db), user: User = Depends(current_user)):
    stream = io.StringIO()
    writer = csv.writer(stream)
    writer.writerow(["reading_id", "sensor_id", "value", "recorded_at"])
    for r in db.query(Reading).order_by(desc(Reading.recorded_at)).limit(5000).all():
        writer.writerow([r.id, r.sensor_id, r.value, r.recorded_at.isoformat()])
    stream.seek(0)
    return StreamingResponse(iter([stream.getvalue()]), media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=readings.csv"})
