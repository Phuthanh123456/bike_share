"""FastAPI application factory for a BikeShare Site."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Any, Callable

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from backend.api.routes import router
from backend.api.global_query import router as global_query_router
from backend.config import Settings, get_settings
from backend.database.connection import OraclePool, execute_validated_query
from backend.execution.distributed import DistributedExecutor
from backend.metadata import settings as query_settings
from backend.errors import AppError
from backend.network.p2p_client import PeerClient

logger = logging.getLogger(__name__)


def create_app(
    settings: Settings | None = None,
    *,
    query_runner: Callable[[str, dict[str, Any]], Any] | None = None,
    db_health_checker: Callable[[], bool] | None = None,
    peer_client_factory: Callable[[Settings], PeerClient] | None = None,
) -> FastAPI:
    settings = settings or get_settings()
    oracle_pool = OraclePool(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        yield
        oracle_pool.close()

    app = FastAPI(
        title="BikeShare Site API",
        version="0.2.0",
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.oracle_pool = oracle_pool
    # The dashboard runs on its own Vite origin and calls this API directly.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_allow_origins or ["*"],
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )
    if query_runner is None:
        query_runner = lambda sql, params: execute_validated_query(  # noqa: E731
            sql, params, pool=oracle_pool
        )
    app.state.query_runner = query_runner
    app.state.db_health_checker = db_health_checker or oracle_pool.healthy
    app.state.peer_client_factory = peer_client_factory or PeerClient

    _, configured_catalog = query_settings(site_id=settings.site_id)
    app.state.site_id = settings.site_id
    app.state.station_catalog = configured_catalog

    async def execute_site(site_id: int, sql: str, params: dict[str, Any]):
        async with app.state.peer_client_factory(settings) as client:
            executor = DistributedExecutor(
                settings, peer_client=client, local_runner=app.state.query_runner,
            )
            result = await executor.execute_plan({
                "steps": [{"site_id": site_id, "sql": sql, "params": params}],
            })
        return {**result.to_dict(), **result.metrics.to_dict()}

    app.state.site_executor = execute_site
    app.include_router(router)
    app.include_router(global_query_router)

    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=exc.to_dict())

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=400,
            content={
                "error": {
                    "code": "INVALID_REQUEST",
                    "message": "Request body failed validation",
                    "details": {"errors": exc.errors()},
                }
            },
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": f"HTTP_{exc.status_code}",
                    "message": str(exc.detail),
                }
            },
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "QUERY_EXECUTION_FAILED",
                    "message": "Unexpected server error",
                }
            },
        )

    return app
