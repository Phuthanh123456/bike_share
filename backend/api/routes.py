"""Local API endpoints owned by the database/network role."""

from __future__ import annotations

import asyncio
from typing import Any

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field

from backend.config import SITE_NAMES, VALID_SITE_IDS
from backend.database.sql_guard import validate_local_query

router = APIRouter()


class LocalQueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sql: str
    params: dict[str, Any] = Field(default_factory=dict)


@router.get("/health")
def health(request: Request) -> dict[str, Any]:
    settings = request.app.state.settings
    return {"status": "ok", "site_id": settings.site_id}


@router.get("/db/health")
def db_health(request: Request) -> dict[str, Any]:
    settings = request.app.state.settings
    checker = request.app.state.db_health_checker
    status = "ok" if checker() else "unavailable"
    return {"site_id": settings.site_id, "status": status}


@router.get("/sites")
async def sites(request: Request) -> dict[str, Any]:
    settings = request.app.state.settings
    factory = request.app.state.peer_client_factory
    peer_ids = [site_id for site_id in VALID_SITE_IDS if site_id != settings.site_id]

    async with factory(settings) as client:
        peer_statuses = await asyncio.gather(
            *(client.health(site_id) for site_id in peer_ids),
            return_exceptions=True,
        )

    entries: list[dict[str, Any]] = []
    for site_id in VALID_SITE_IDS:
        entry: dict[str, Any] = {
            "site_id": site_id,
            "name": SITE_NAMES[site_id],
            "status": "ok" if site_id == settings.site_id else "unavailable",
        }
        api_url = settings.site_url(site_id)
        if api_url:
            entry["api_url"] = api_url
        if site_id != settings.site_id:
            index = peer_ids.index(site_id)
            status = peer_statuses[index]
            entry["status"] = status if isinstance(status, str) else "unavailable"
        entries.append(entry)
    return {"sites": entries}


@router.post("/local-query")
def local_query(payload: LocalQueryRequest, request: Request) -> dict[str, Any]:
    validated = validate_local_query(payload.sql, payload.params)
    runner = request.app.state.query_runner
    result = runner(validated.sql, validated.params)
    return result.to_dict()
