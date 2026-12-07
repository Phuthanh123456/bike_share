"""Real-Oracle checks. Skipped unless RUN_ORACLE_TESTS=1.

Run on a machine with the local Site database imported:

    $env:RUN_ORACLE_TESTS=1; python -m pytest tests/integration -q
"""

import os

import pytest

from backend.config import get_settings, table_names
from backend.database.connection import database_health, execute_query
from backend.execution.local_executor import LocalExecutor

pytestmark = pytest.mark.skipif(
    os.environ.get("RUN_ORACLE_TESTS") != "1",
    reason="Set RUN_ORACLE_TESTS=1 to run checks against local Oracle",
)


def test_local_oracle_is_reachable():
    assert database_health() is True


def test_local_select_returns_json_ready_rows():
    result = execute_query("SELECT 1 AS answer FROM DUAL")
    assert result.columns == ["ANSWER"]
    assert result.rows == [{"ANSWER": 1}]


def test_executor_reads_station_fragment():
    settings = get_settings()
    station = table_names(settings.site_id)["station"]
    executor = LocalExecutor()
    result = executor.execute(f"SELECT station_id, city FROM {station} WHERE ROWNUM <= 3")
    assert result.columns == ["STATION_ID", "CITY"]
    assert result.row_count == len(result.rows)


def test_database_health_failure_is_reported_as_false(monkeypatch):
    import backend.database.connection as connection

    def broken(*args, **kwargs):
        raise connection.QueryExecutionFailed("down")

    monkeypatch.setattr(connection, "execute_validated_query", broken)
    assert database_health() is False
