"""Async HTTP client used to call ``/local-query`` on peer Sites."""

from __future__ import annotations

import asyncio
import json
import logging
from dataclasses import dataclass
from typing import Any, Mapping

import httpx

from backend.config import Settings, VALID_SITE_IDS, get_settings
from backend.errors import SiteUnavailableError
from backend.result import QueryResult

logger = logging.getLogger(__name__)
CONNECT_RETRY_DELAY_SECONDS = 0.25


@dataclass
class PeerQueryResult:
    result: QueryResult
    request_bytes: int
    response_bytes: int


class PeerClient:
    """Send physical SELECTs to peer Sites over the group VPN.

    Request/response sizes are measured from the exact bytes written to and
    read from the wire, so the distributed executor can report
    ``network_bytes`` without estimating JSON length twice.
    """

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
        timeout: float | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.timeout = timeout if timeout is not None else self.settings.peer_timeout_seconds
        self._client = httpx.AsyncClient(
            transport=transport,
            timeout=httpx.Timeout(self.timeout, connect=min(self.timeout, 3.0)),
            headers={"Content-Type": "application/json"},
        )

    async def __aenter__(self) -> "PeerClient":
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        await self.aclose()

    async def aclose(self) -> None:
        await self._client.aclose()

    def _base_url(self, site_id: int) -> str:
        if site_id not in VALID_SITE_IDS:
            raise SiteUnavailableError(f"Unknown site_id {site_id}")
        base_url = self.settings.site_url(site_id)
        if not base_url:
            raise SiteUnavailableError(
                f"Peer Site {site_id} URL is not configured",
                details={"site_id": site_id},
            )
        return base_url

    @staticmethod
    def _encode_payload(sql: str, params: Mapping[str, Any] | None) -> bytes:
        payload = {"sql": sql, "params": dict(params or {})}
        return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")

    async def query(
        self,
        site_id: int,
        sql: str,
        params: Mapping[str, Any] | None = None,
    ) -> PeerQueryResult:
        base_url = self._base_url(site_id)
        body = self._encode_payload(sql, params)
        url = f"{base_url}/local-query"
        try:
            try:
                response = await self._client.post(url, content=body)
            except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
                # A connection failure occurs before the SQL request is sent.
                # Retrying here adds no HTTP request or JSON bytes to the metrics.
                logger.warning("Retrying connection to peer Site %s (%s)", site_id, type(exc).__name__)
                await asyncio.sleep(CONNECT_RETRY_DELAY_SECONDS)
                response = await self._client.post(url, content=body)
        except httpx.TimeoutException as exc:
            logger.warning("Peer Site %s timed out (%s)", site_id, type(exc).__name__)
            raise SiteUnavailableError(
                f"Peer Site {site_id} timed out",
                details={"site_id": site_id},
            ) from exc
        except httpx.HTTPError as exc:
            logger.warning("Peer Site %s transport failed (%s)", site_id, type(exc).__name__)
            raise SiteUnavailableError(
                f"Peer Site {site_id} is unreachable",
                details={"site_id": site_id},
            ) from exc

        if response.status_code >= 400:
            remote_code = None
            remote_message = response.text[:500]
            try:
                error = response.json().get("error", {})
                remote_code = error.get("code")
                remote_message = error.get("message", remote_message)
            except (ValueError, AttributeError):
                pass
            raise SiteUnavailableError(
                f"Peer Site {site_id} failed the query: {remote_message}",
                details={
                    "site_id": site_id,
                    "http_status": response.status_code,
                    "remote_code": remote_code,
                },
            )

        try:
            data = response.json()
        except ValueError as exc:
            raise SiteUnavailableError(
                f"Peer Site {site_id} returned invalid JSON",
                details={"site_id": site_id},
            ) from exc

        columns = data.get("columns")
        rows = data.get("rows")
        if not isinstance(columns, list) or not isinstance(rows, list):
            raise SiteUnavailableError(
                f"Peer Site {site_id} returned an invalid result payload",
                details={"site_id": site_id},
            )
        if not all(isinstance(row, dict) for row in rows):
            raise SiteUnavailableError(
                f"Peer Site {site_id} returned non-object rows",
                details={"site_id": site_id},
            )

        return PeerQueryResult(
            result=QueryResult(columns=[str(column) for column in columns], rows=rows),
            request_bytes=len(body),
            response_bytes=len(response.content),
        )

    async def health(self, site_id: int) -> str:
        base_url = self.settings.site_url(site_id)
        if not base_url:
            return "unknown"
        try:
            response = await self._client.get(
                f"{base_url}/health",
                timeout=httpx.Timeout(self.settings.peer_health_timeout_seconds),
            )
        except httpx.HTTPError:
            return "unavailable"
        if response.status_code != 200:
            return "unavailable"
        try:
            payload = response.json()
        except ValueError:
            return "unavailable"
        return "ok" if payload.get("status") == "ok" else "unavailable"
