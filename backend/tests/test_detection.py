from app.detection import detect_anomalies


def test_empty_input_returns_zero_summary():
    result = detect_anomalies([])
    assert result["summary"]["count"] == 0
    assert result["summary"]["anomalies"] == 0


def test_detection_returns_explanations_and_flags():
    result = detect_anomalies([10.0] * 20 + [100.0])
    assert result["summary"]["count"] == 21
    assert len(result["results"]) == 21
    assert all("explanation" in item for item in result["results"])
    assert result["summary"]["anomalies"] >= 1
