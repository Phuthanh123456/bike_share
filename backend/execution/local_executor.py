"""Local step execution through the Site's Oracle connector."""

from __future__ import annotations

from typing import Any, Callable, Mapping

from backend.database.connection import execute_validated_query
from backend.result import QueryResult


class LocalExecutor:
    """Runs a validated physical SELECT against the local Oracle instance."""

    def __init__(
        self,
        runner: Callable[[str, Mapping[str, Any]], QueryResult] | None = None,
    ) -> None:
        self._runner = runner or execute_validated_query

    def execute(self, sql: str, params: Mapping[str, Any] | None = None) -> QueryResult:
        return self._runner(sql, dict(params or {}))
