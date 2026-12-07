"""Compose the query engine API and provide the executor integration point."""
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from backend.api.global_query import router
from backend.metadata import settings


def create_app(site_executor=None, *, site_id=None, catalog=None):
    if site_id is None:
        site_id, configured_catalog = settings()
        if catalog is None:
            catalog = configured_catalog
    app = FastAPI(title="BikeShare")
    app.state.site_executor = site_executor
    app.state.site_id = site_id
    app.state.station_catalog = catalog or {}
    app.include_router(router)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request, _exc):
        return JSONResponse(status_code=422, content={
            "error": {"code": "INVALID_REQUEST", "message": "Expected a JSON object with a SQL string"},
        })

    return app


app = create_app()
