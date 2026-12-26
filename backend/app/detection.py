import numpy as np
from sklearn.ensemble import IsolationForest

def detect_anomalies(values: list[float]) -> dict:
    if not values:
        return {"results": [], "summary": {"count": 0, "anomalies": 0}}
    data = np.asarray(values, dtype=float)
    mean, std = float(data.mean()), float(data.std()) or 1e-9
    z_flags = np.abs((data - mean) / std) > 2.8
    if len(data) >= 12 and len(np.unique(data)) > 2:
        model = IsolationForest(contamination=0.05, random_state=42)
        ml_flags = model.fit_predict(data.reshape(-1, 1)) == -1
    else:
        ml_flags = np.zeros(len(data), dtype=bool)
    results = [{"value": float(v), "z_score": round(float((v-mean)/std), 3),
                "z_score_flag": bool(z), "isolation_forest_flag": bool(m)}
               for v, z, m in zip(data, z_flags, ml_flags)]
    flagged = sum(x["z_score_flag"] or x["isolation_forest_flag"] for x in results)
    return {"results": results, "summary": {"count": len(results), "anomalies": flagged}}
