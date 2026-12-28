import numpy as np
from sklearn.ensemble import IsolationForest


def detect_anomalies(values: list[float]) -> dict:
    """Educational anomaly screening over synthetic readings; not a safety detector."""
    if not values:
        return {"results": [], "summary": {"count": 0, "anomalies": 0, "z_score_anomalies": 0, "iforest_anomalies": 0}}
    data = np.asarray(values, dtype=float)
    mean = float(data.mean())
    std = float(data.std()) or 1e-9
    z_scores = (data - mean) / std
    z_flags = np.abs(z_scores) > 2.8
    if len(data) >= 12 and len(np.unique(data)) > 2:
        model = IsolationForest(contamination=0.05, random_state=42)
        ml_flags = model.fit_predict(data.reshape(-1, 1)) == -1
    else:
        ml_flags = np.zeros(len(data), dtype=bool)
    results = []
    for value, z, z_flag, ml_flag in zip(data, z_scores, z_flags, ml_flags):
        reasons = []
        if z_flag:
            reasons.append("Z-score exceeded the illustrative 2.8 threshold")
        if ml_flag:
            reasons.append("Isolation Forest marked this sample as unusual")
        results.append({"value": float(value), "z_score": round(float(z), 3),
                        "z_score_flag": bool(z_flag), "isolation_forest_flag": bool(ml_flag),
                        "is_anomaly": bool(z_flag or ml_flag),
                        "explanation": "; ".join(reasons) if reasons else "No anomaly rule was triggered"})
    combined = np.logical_or(z_flags, ml_flags)
    return {"results": results, "summary": {
        "count": len(results), "anomalies": int(combined.sum()),
        "z_score_anomalies": int(z_flags.sum()), "iforest_anomalies": int(ml_flags.sum()),
        "method": "Z-score + Isolation Forest", "educational_only": True}}
