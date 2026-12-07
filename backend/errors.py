"""Structured errors shared by the local API, P2P client and executor.

The JSON shape follows ``docs/api-contract.md``:
``{"error": {"code": "...", "message": "...", "details": {}}}``.
"""

from __future__ import annotations

from typing import Any


class AppError(Exception):
    status_code = 500
    code = "INTERNAL_ERROR"

    def __init__(self, message: str, *, details: dict[str, Any] | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details or {}

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {"code": self.code, "message": self.message}
        if self.details:
            payload["details"] = self.details
        return {"error": payload}


class InvalidSqlError(AppError):
    status_code = 400
    code = "INVALID_SQL"


class UnsupportedSqlError(AppError):
    status_code = 422
    code = "UNSUPPORTED_SQL"


class UnknownTableError(AppError):
    status_code = 422
    code = "UNKNOWN_TABLE"


class UnknownColumnError(AppError):
    status_code = 422
    code = "UNKNOWN_COLUMN"


class SiteUnavailableError(AppError):
    status_code = 503
    code = "SITE_UNAVAILABLE"


class QueryExecutionFailed(AppError):
    status_code = 500
    code = "QUERY_EXECUTION_FAILED"
