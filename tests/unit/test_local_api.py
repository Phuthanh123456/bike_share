import datetime as dt

from fastapi.testclient import TestClient

from backend.api.app import create_app
from backend.config import Settings
from backend.result import QueryResult


def make_client():
    calls = []

    def runner(sql, params):
        calls.append((sql, params))
        return QueryResult(columns=["CITY"], rows=[{"CITY": params.get("p0")}])

    settings = Settings(site_id=3, site_urls={1: None, 2: None, 3: None})
    app = create_app(
        settings,
        query_runner=runner,
        db_health_checker=lambda: False,
    )
    return TestClient(app), calls


def test_health_reports_local_site():
    client, _ = make_client()
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "site_id": 3}


def test_cors_allows_browser_dashboard_origin():
    client, _ = make_client()
    response = client.get("/health", headers={"Origin": "http://localhost:5173"})
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "*"


def test_db_health_reports_unavailable_without_leaking_details():
    client, _ = make_client()
    response = client.get("/db/health")
    assert response.status_code == 200
    assert response.json() == {"site_id": 3, "status": "unavailable"}


def test_sites_lists_all_sites_with_unconfigured_peers():
    client, _ = make_client()
    response = client.get("/sites")
    assert response.status_code == 200
    sites = response.json()["sites"]
    assert [site["site_id"] for site in sites] == [1, 2, 3]
    assert sites[2]["status"] == "ok"
    assert sites[0]["status"] == "unknown"


def test_local_query_validates_then_runs_with_bind_params():
    client, calls = make_client()
    response = client.post(
        "/local-query",
        json={"sql": "SELECT city FROM STATION_3 WHERE city = :p0", "params": {"p0": "Palo Alto"}},
    )
    assert response.status_code == 200
    assert response.json() == {
        "columns": ["CITY"],
        "rows": [{"CITY": "Palo Alto"}],
        "row_count": 1,
    }
    assert calls[0][0] == "SELECT city FROM STATION_3 WHERE city = :p0"


def test_local_query_rejects_dml_with_structured_error():
    client, calls = make_client()
    response = client.post("/local-query", json={"sql": "DELETE FROM STATION_3"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "UNSUPPORTED_SQL"
    assert calls == []


def test_local_query_rejects_multiple_statements():
    client, _ = make_client()
    response = client.post(
        "/local-query", json={"sql": "SELECT 1 FROM DUAL; SELECT 2 FROM DUAL"}
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_SQL"


def test_local_query_rejects_missing_bind():
    client, _ = make_client()
    response = client.post(
        "/local-query", json={"sql": "SELECT city FROM STATION_3 WHERE city = :p0"}
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_SQL"


def test_local_query_serializes_iso_date_params():
    client, calls = make_client()
    response = client.post(
        "/local-query",
        json={
            "sql": "SELECT * FROM TRIP_3A WHERE start_date >= :start",
            "params": {"start": "2013-08-29T10:00:00Z"},
        },
    )
    assert response.status_code == 200
    assert calls[0][1]["start"] == dt.datetime(2013, 8, 29, 10, 0, 0)


def test_invalid_request_body_uses_structured_error():
    client, _ = make_client()
    response = client.post("/local-query", json={"sql": 123})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_REQUEST"
