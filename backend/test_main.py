import os
import tempfile

os.environ["EMI_DB_PATH"] = os.path.join(tempfile.mkdtemp(), "test.db")

from fastapi.testclient import TestClient  # noqa: E402

from main import app, calculate_emi  # noqa: E402


def test_known_value():
    # 10,00,000 @ 8.5% for 20 years -> EMI ~ 8678.23
    res = calculate_emi(1_000_000, 8.5, 240)
    assert abs(res.emi - 8678.23) < 0.05


def test_zero_rate():
    res = calculate_emi(120_000, 0, 12)
    assert res.emi == 10_000 and res.total_interest == 0


def test_api_and_history():
    with TestClient(app) as client:
        r = client.post("/api/emi", json={"amount": 500000, "annual_rate": 9, "tenure_months": 60})
        assert r.status_code == 200
        assert r.json()["emi"] > 0
        assert len(client.get("/api/history").json()) == 1


def test_validation():
    with TestClient(app) as client:
        bad = {"amount": -1, "annual_rate": 9, "tenure_months": 60}
        assert client.post("/api/emi", json=bad).status_code == 422
        bad = {"amount": 1000, "annual_rate": 99, "tenure_months": 60}
        assert client.post("/api/emi", json=bad).status_code == 422
