import asyncio

import pytest

from backend.config import Settings
from backend.errors import QueryExecutionFailed, SiteUnavailableError
from backend.execution.distributed import DistributedExecutor
from backend.network.p2p_client import PeerQueryResult
from backend.result import QueryResult


class FakePeer:
    def __init__(self, rows_by_site=None, fail_site=None):
        self.rows_by_site = rows_by_site or {}
        self.fail_site = fail_site
        self.calls = []

    async def query(self, site_id, sql, params=None):
        self.calls.append((site_id, sql, params))
        if site_id == self.fail_site:
            raise SiteUnavailableError(f"Site {site_id} down", details={"site_id": site_id})
        rows = self.rows_by_site.get(site_id, [])
        return PeerQueryResult(
            result=QueryResult(columns=["CITY"], rows=rows),
            request_bytes=10,
            response_bytes=20,
        )


def settings():
    return Settings(site_id=3, site_urls={1: "http://s1", 2: "http://s2", 3: None})


def local_runner(sql, params):
    return QueryResult(columns=["city"], rows=[{"city": "Mountain View"}])


def test_executes_local_and_remote_steps_and_merges_rows():
    peer = FakePeer(rows_by_site={1: [{"CITY": "San Francisco"}], 2: [{"CITY": "San Jose"}]})
    executor = DistributedExecutor(settings(), peer_client=peer, local_runner=local_runner)
    plan = {
        "steps": [
            {"site_id": 1, "sql": "SELECT city FROM STATION_1", "fragment_id": "STATION_1"},
            {"site_id": 3, "sql": "SELECT city FROM STATION_3", "fragment_id": "STATION_3"},
            {"site_id": 2, "sql": "SELECT city FROM STATION_2", "fragment_id": "STATION_2"},
        ]
    }

    result = asyncio.run(executor.execute_plan(plan))

    assert result.columns == ["CITY"]
    assert result.rows == [
        {"CITY": "San Francisco"},
        {"CITY": "Mountain View"},
        {"CITY": "San Jose"},
    ]
    assert result.sites_accessed == [1, 2, 3]
    assert result.fragments_accessed == [
        {"site_id": 1, "fragment_id": "STATION_1"},
        {"site_id": 3, "fragment_id": "STATION_3"},
        {"site_id": 2, "fragment_id": "STATION_2"},
    ]
    assert result.metrics.remote_requests == 2
    assert result.metrics.network_bytes == 60  # two peer calls, 10 + 20 each
    assert len(peer.calls) == 2


def test_any_failed_required_site_aborts_the_whole_query():
    peer = FakePeer(rows_by_site={1: [{"CITY": "San Francisco"}]}, fail_site=2)
    executor = DistributedExecutor(settings(), peer_client=peer, local_runner=local_runner)
    plan = {
        "steps": [
            {"site_id": 1, "sql": "SELECT city FROM STATION_1"},
            {"site_id": 2, "sql": "SELECT city FROM STATION_2"},
        ]
    }

    with pytest.raises(SiteUnavailableError):
        asyncio.run(executor.execute_plan(plan))


def test_rejects_mismatched_column_sets():
    class BadPeer(FakePeer):
        async def query(self, site_id, sql, params=None):
            return PeerQueryResult(
                result=QueryResult(columns=["OTHER"], rows=[{"OTHER": 1}]),
                request_bytes=1,
                response_bytes=1,
            )

    executor = DistributedExecutor(
        settings(), peer_client=BadPeer(), local_runner=local_runner
    )
    plan = {
        "steps": [
            {"site_id": 3, "sql": "SELECT city FROM STATION_3"},
            {"site_id": 2, "sql": "SELECT city FROM STATION_2"},
        ]
    }
    with pytest.raises(QueryExecutionFailed):
        asyncio.run(executor.execute_plan(plan))


def test_rejects_empty_or_malformed_plan():
    executor = DistributedExecutor(settings(), peer_client=FakePeer(), local_runner=local_runner)
    with pytest.raises(QueryExecutionFailed):
        asyncio.run(executor.execute_plan({"steps": []}))
    with pytest.raises(QueryExecutionFailed):
        asyncio.run(executor.execute_plan({"steps": [{"site_id": 9, "sql": "SELECT 1"}]}))


def test_benchmark_compares_row_multisets_and_reports_metrics():
    peer = FakePeer(rows_by_site={1: [{"CITY": "San Francisco"}], 2: [{"CITY": "San Jose"}]})
    executor = DistributedExecutor(settings(), peer_client=peer, local_runner=local_runner)
    baseline = {
        "steps": [
            {"site_id": 1, "sql": "SELECT city FROM STATION_1"},
            {"site_id": 3, "sql": "SELECT city FROM STATION_3"},
            {"site_id": 2, "sql": "SELECT city FROM STATION_2"},
        ]
    }
    optimized = {
        "steps": [
            {"site_id": 2, "sql": "SELECT city FROM STATION_2"},
            {"site_id": 1, "sql": "SELECT city FROM STATION_1"},
            {"site_id": 3, "sql": "SELECT city FROM STATION_3"},
        ]
    }

    report = asyncio.run(executor.execute_benchmark(baseline, optimized))

    assert report["benchmark"]["results_equal"] is True
    assert report["benchmark"]["baseline"]["row_count"] == 3
    assert report["benchmark"]["optimized"]["network_bytes"] == 60
    assert report["baseline"]["metrics"]["remote_requests"] == 2
