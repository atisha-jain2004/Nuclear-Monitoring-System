import random
from datetime import datetime
from sqlalchemy.orm import Session
from .models import Sensor, Reading, Alert

# Invented synthetic demo channels and thresholds, not real engineering limits.
CONFIG = [
    ("Loop temperature", "temperature", "°C", 42.0, 2.8, 55.0),
    ("Line pressure", "pressure", "kPa", 180.0, 12.0, 225.0),
    ("Radiation monitor A", "radiation", "µSv/h", 0.18, 0.035, 0.32),
]

def seed_sensors(db: Session):
    if db.query(Sensor).count() == 0:
        for name, kind, unit, *_ in CONFIG:
            db.add(Sensor(name=name, kind=kind, unit=unit))
        db.commit()

def generate_readings(db: Session, batches: int = 1):
    sensors = db.query(Sensor).order_by(Sensor.id).all()
    created = []
    for _ in range(batches):
        for sensor, config in zip(sensors, CONFIG):
            _, _, _, mean, spread, demo_limit = config
            value = random.gauss(mean, spread)
            if random.random() < 0.035:
                value = demo_limit + random.uniform(spread, spread * 3)
            row = Reading(sensor_id=sensor.id, value=round(value, 4), recorded_at=datetime.utcnow())
            db.add(row)
            db.flush()
            created.append(row)
            if value > demo_limit:
                db.add(Alert(sensor_id=sensor.id, reading_id=row.id,
                    severity="high" if value > demo_limit + spread * 1.5 else "medium",
                    message=f"Illustrative demo threshold exceeded for {sensor.name}."))
    db.commit()
    return created
