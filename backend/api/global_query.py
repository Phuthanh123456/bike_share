"""FastAPI routes owned by the query engine."""
import logging

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from backend.metadata import fragments, schema
from backend.errors import AppError
from backend.query_engine.parser import QueryError
from backend.query_engine.service import run

router = APIRouter()
logger = logging.getLogger(__name__)


class SQLRequest(BaseModel):
    sql: str


@router.get("/schema")
def get_schema():
    return schema()


@router.get("/fragments")
def get_fragments():
    return fragments()


async def handle(body, request, operation):
    state = request.app.state
    try:
        return await run(body.sql, operation, getattr(state, "site_executor", None),
                         state.site_id, state.station_catalog)
    except QueryError as exc:
        return JSONResponse(status_code=exc.status, content={
            "error": {"code": exc.code, "message": str(exc)},
        })
    except AppError as exc:
        return JSONResponse(status_code=exc.status_code, content=exc.to_dict())
    except Exception:
        logger.exception("Query execution failed")
        return JSONResponse(status_code=500, content={
            "error": {"code": "QUERY_EXECUTION_FAILED", "message": "Query execution failed"},
        })


@router.post("/explain")
async def explain(body: SQLRequest, request: Request):
    return await handle(body, request, "explain")


@router.post("/query")
async def query(body: SQLRequest, request: Request):
    return await handle(body, request, "query")


@router.post("/benchmark")
async def benchmark(body: SQLRequest, request: Request):
    return await handle(body, request, "benchmark")
