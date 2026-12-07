import asyncio
import json

import httpx
import pytest

from backend.config import Settings
from backend.errors import SiteUnavailableError
from backend.network.p2p_client import PeerClient


def make_settings(**overrides):
    values = {
        "site_id": 1,
        "site_urls": {1: None, 2: "http://peer-2:8000", 3: "http://peer-3:8000"},
    }
    values.update(overrides)
    return Settings(**values)


def test_query_measures_wire_bytes_and_parses_result():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["body"] = request.content
        response = httpx.Response(
            200,
            json={"columns": ["CITY"], "rows": [{"CITY": "San Jose"}], "row_count": 1},
        )
        captured["response"] = response
        return response

    async def run():
        async with PeerClient(make_settings(), transport=httpx.MockTransport(handler)) as client:
            return await client.query(2, "SELECT city FROM STATION_2", {"p0": "San Jose"})

    result = asyncio.run(run())
    assert result.result.to_dict() == {
        "columns": ["CITY"],
        "rows": [{"CITY": "San Jose"}],
        "row_count": 1,
    }
    assert result.request_bytes == len(captured["body"])
    assert result.response_bytes == len(captured["response"].content)
    sent = json.loads(captured["body"].decode("utf-8"))
    assert sent == {"sql": "SELECT city FROM STATION_2", "params": {"p0": "San Jose"}}


def test_missing_peer_url_is_site_unavailable():
    async def run():
        async with PeerClient(make_settings()) as client:
            await client.query(1, "SELECT 1 FROM DUAL")

    with pytest.raises(SiteUnavailableError):
        asyncio.run(run())


def test_connection_error_becomes_site_unavailable():
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ConnectError("boom", request=request)

    async def run():
        async with PeerClient(make_settings(), transport=httpx.MockTransport(handler)) as client:
            await client.query(2, "SELECT 1 FROM DUAL")

    with pytest.raises(SiteUnavailableError):
        asyncio.run(run())
    assert attempts == 2


def test_retry_recovers_from_connection_timeout():
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise httpx.ConnectTimeout("temporary failure", request=request)
        return httpx.Response(200, json={"columns": ["VALUE"], "rows": [{"VALUE": 1}]})

    async def run():
        async with PeerClient(make_settings(), transport=httpx.MockTransport(handler)) as client:
            return await client.query(2, "SELECT 1 AS value FROM DUAL")

    assert asyncio.run(run()).result.rows == [{"VALUE": 1}]
    assert attempts == 2


def test_read_timeout_does_not_resend_sql():
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ReadTimeout("no response", request=request)

    async def run():
        async with PeerClient(make_settings(), transport=httpx.MockTransport(handler)) as client:
            await client.query(2, "SELECT 1 FROM DUAL")

    with pytest.raises(SiteUnavailableError, match="timed out"):
        asyncio.run(run())
    assert attempts == 1


def test_peer_error_status_becomes_site_unavailable():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            500,
            json={"error": {"code": "QUERY_EXECUTION_FAILED", "message": "ORA-00942"}},
        )

    async def run():
        async with PeerClient(make_settings(), transport=httpx.MockTransport(handler)) as client:
            await client.query(2, "SELECT 1 FROM DUAL")

    with pytest.raises(SiteUnavailableError) as excinfo:
        asyncio.run(run())
    assert excinfo.value.details["remote_code"] == "QUERY_EXECUTION_FAILED"


def test_invalid_payload_is_site_unavailable():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"columns": "CITY", "rows": []})

    async def run():
        async with PeerClient(make_settings(), transport=httpx.MockTransport(handler)) as client:
            await client.query(2, "SELECT 1 FROM DUAL")

    with pytest.raises(SiteUnavailableError):
        asyncio.run(run())


def test_health_reports_unknown_for_unconfigured_peer_and_ok_for_healthy_peer():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/health"
        return httpx.Response(200, json={"status": "ok", "site_id": 2})

    async def run():
        async with PeerClient(make_settings(), transport=httpx.MockTransport(handler)) as client:
            return await client.health(1), await client.health(2)

    own, peer = asyncio.run(run())
    assert own == "unknown"
    assert peer == "ok"
