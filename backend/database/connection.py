"""Oracle connector for the local Site.

The pool is created lazily so the API can start (and report ``unavailable``)
while Oracle is down. Query results are converted to JSON-safe values:
``DATE``/``TIMESTAMP`` become ISO 8601 strings, ``Decimal`` becomes a number
and empty database values stay ``None`` (JSON ``null``).
"""

from __future__ import annotations

import datetime as dt
import decimal
import math
import threading
from typing import Any, Mapping

import oracledb

from backend.config import Settings, get_settings
from backend.errors import QueryExecutionFailed
from backend.result import QueryResult
from backend.database.sql_guard import validate_local_query

# Fetch LOB columns inline so rows can be serialized without extra round trips.
oracledb.defaults.fetch_lobs = False

_ACQUIRE_TIMEOUT_MS = 5_000


def serialize_value(value: Any) -> Any:
    """Convert an Oracle column value into something ``json.dumps`` accepts."""

    if value is None or isinstance(value, bool):
        return value
    if isinstance(value, (dt.datetime, dt.date, dt.time)):
        return value.isoformat()
    if isinstance(value, decimal.Decimal):
        if not value.is_finite():
            return None
        if value == value.to_integral_value():
            return int(value)
        return float(value)
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if isinstance(value, (bytes, bytearray)):
        return bytes(value).decode("utf-8", errors="replace")
    if hasattr(value, "read"):  # LOB fetched as an object
        content = value.read()
        if isinstance(content, bytes):
            content = content.decode("utf-8", errors="replace")
        return content
    if isinstance(value, int):
        return value
    if isinstance(value, str):
        return value
    return str(value)


class OraclePool:
    """Thread-safe lazy wrapper around an ``oracledb`` connection pool."""

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()
        self._pool: oracledb.ConnectionPool | None = None
        self._lock = threading.Lock()

    @property
    def settings(self) -> Settings:
        return self._settings

    def get(self) -> oracledb.ConnectionPool:
        if self._pool is not None:
            return self._pool
        with self._lock:
            if self._pool is None:
                try:
                    self._pool = oracledb.create_pool(
                        user=self._settings.oracle_user,
                        password=self._settings.oracle_password,
                        dsn=self._settings.dsn,
                        min=self._settings.oracle_pool_min,
                        max=self._settings.oracle_pool_max,
                        increment=1,
                        getmode=oracledb.POOL_GETMODE_TIMEDWAIT,
                        wait_timeout=_ACQUIRE_TIMEOUT_MS,
                    )
                except oracledb.Error as exc:
                    raise QueryExecutionFailed(
                        "Cannot connect to the local Oracle instance",
                        details={"reason": str(exc)},
                    ) from exc
            return self._pool

    def close(self) -> None:
        with self._lock:
            pool, self._pool = self._pool, None
        if pool is not None:
            try:
                pool.close(force=True)
            except oracledb.Error:  # pragma: no cover - best effort shutdown
                pass

    def healthy(self) -> bool:
        try:
            with self.get().acquire() as connection:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT 1 FROM DUAL")
                    cursor.fetchone()
            return True
        except Exception:
            return False


_default_pool: OraclePool | None = None
_default_pool_lock = threading.Lock()


def get_pool(settings: Settings | None = None) -> OraclePool:
    global _default_pool
    if settings is not None:
        return OraclePool(settings)
    with _default_pool_lock:
        if _default_pool is None:
            _default_pool = OraclePool(get_settings())
        return _default_pool


def close_pool() -> None:
    global _default_pool
    with _default_pool_lock:
        pool, _default_pool = _default_pool, None
    if pool is not None:
        pool.close()


def execute_validated_query(
    sql: str,
    params: Mapping[str, Any] | None = None,
    *,
    settings: Settings | None = None,
    pool: OraclePool | None = None,
) -> QueryResult:
    """Run an already validated SELECT through the local pool."""

    connection_pool = (pool or get_pool(settings)).get()
    try:
        with connection_pool.acquire() as connection:
            with connection.cursor() as cursor:
                cursor.execute(sql, dict(params or {}))
                if cursor.description is None:
                    raise QueryExecutionFailed("Query did not return a result set")
                columns = [str(column[0]) for column in cursor.description]
                rows = [
                    {column: serialize_value(value) for column, value in zip(columns, row)}
                    for row in cursor.fetchall()
                ]
    except QueryExecutionFailed:
        raise
    except oracledb.Error as exc:
        raise QueryExecutionFailed(
            "Oracle query execution failed",
            details={"reason": str(exc)},
        ) from exc
    return QueryResult(columns=columns, rows=rows)


def execute_query(
    sql: str,
    params: Mapping[str, Any] | None = None,
    *,
    settings: Settings | None = None,
) -> QueryResult:
    validated = validate_local_query(sql, params)
    return execute_validated_query(validated.sql, validated.params, settings=settings)


def database_health(settings: Settings | None = None) -> bool:
    try:
        execute_validated_query("SELECT 1 FROM DUAL", {}, settings=settings)
        return True
    except Exception:
        return False
