"""Partial-plan executor used by the global query endpoint.

A plan is the JSON shape produced by the query engine planner::

    {"steps": [
        {"site_id": 1, "sql": "SELECT ...", "params": {"p0": "San Jose"},
         "fragment_id": "STATION_1"}
    ]}

Steps for this Site run in-process; all other steps are sent to peer
``/local-query`` endpoints in parallel. Any failed required Site aborts the
whole query with ``SITE_UNAVAILABLE`` - partial rows are never returned.
"""

from __future__ import annotations

import asyncio
import inspect
import json
import time
from collections import Counter
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Mapping

from backend.config import Settings, VALID_SITE_IDS, get_settings
from backend.errors import AppError, QueryExecutionFailed, SiteUnavailableError
from backend.execution.metrics import ExecutionMetrics
from backend.network.p2p_client import PeerClient, PeerQueryResult
from backend.result import QueryResult

LocalRunner = Callable[[str, Mapping[str, Any]], QueryResult | Awaitable[QueryResult]]


@dataclass(frozen=True)
class PlanStep:
    site_id: int
    sql: str
    params: dict[str, Any]
    fragment_id: str | None = None


@dataclass
class PlanExecution:
    columns: list[str]
    rows: list[dict[str, Any]]
    sites_accessed: list[int]
    fragments_accessed: list[dict[str, Any]]
    metrics: ExecutionMetrics

    @property
    def row_count(self) -> int:
        return len(self.rows)

    def to_dict(self) -> dict[str, Any]:
        return {
            "columns": self.columns,
            "rows": self.rows,
            "row_count": self.row_count,
            "sites_accessed": self.sites_accessed,
            "fragments_accessed": self.fragments_accessed,
            "metrics": self.metrics.to_dict(),
        }


def parse_plan(plan: Mapping[str, Any] | None, *, label: str = "plan") -> list[PlanStep]:
    if not isinstance(plan, Mapping):
        raise QueryExecutionFailed(f"Invalid {label}: expected an object")
    raw_steps = plan.get("steps")
    if not isinstance(raw_steps, list) or not raw_steps:
        raise QueryExecutionFailed(f"Invalid {label}: 'steps' must be a non-empty list")

    steps: list[PlanStep] = []
    for index, raw in enumerate(raw_steps):
        if not isinstance(raw, Mapping):
            raise QueryExecutionFailed(f"Invalid {label} step {index}: expected an object")
        site_id = raw.get("site_id")
        if isinstance(site_id, bool) or not isinstance(site_id, int) or site_id not in VALID_SITE_IDS:
            raise QueryExecutionFailed(f"Invalid {label} step {index}: bad site_id {site_id!r}")
        sql = raw.get("sql")
        if not isinstance(sql, str) or not sql.strip():
            raise QueryExecutionFailed(f"Invalid {label} step {index}: empty sql")
        params = raw.get("params") or {}
        if not isinstance(params, Mapping):
            raise QueryExecutionFailed(f"Invalid {label} step {index}: params must be an object")
        fragment_id = raw.get("fragment_id")
        if fragment_id is not None and not isinstance(fragment_id, str):
            raise QueryExecutionFailed(
                f"Invalid {label} step {index}: fragment_id must be a string"
            )
        steps.append(
            PlanStep(
                site_id=site_id,
                sql=sql,
                params=dict(params),
                fragment_id=fragment_id,
            )
        )
    return steps


def _column_key(columns: list[str]) -> list[str]:
    return [column.upper() for column in columns]


def _canonical_row(row: Mapping[str, Any]) -> tuple[tuple[str, str], ...]:
    return tuple(
        sorted(
            (str(key), json.dumps(value, sort_keys=True, ensure_ascii=False, default=str))
            for key, value in row.items()
        )
    )


class DistributedExecutor:
    """Executes baseline and optimized plans with consistent measurement."""

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        peer_client: PeerClient | None = None,
        local_runner: LocalRunner | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._peer_client = peer_client
        self._local_runner = local_runner

    async def execute_plan(self, plan: Mapping[str, Any], *, label: str = "plan") -> PlanExecution:
        if self._peer_client is not None:
            return await self._execute(plan, label=label, client=self._peer_client)
        async with PeerClient(self.settings) as client:
            return await self._execute(plan, label=label, client=client)

    async def execute_benchmark(
        self,
        baseline_plan: Mapping[str, Any],
        optimized_plan: Mapping[str, Any],
    ) -> dict[str, Any]:
        baseline = await self.execute_plan(baseline_plan, label="baseline plan")
        optimized = await self.execute_plan(optimized_plan, label="optimized plan")
        equal = Counter(_canonical_row(row) for row in baseline.rows) == Counter(
            _canonical_row(row) for row in optimized.rows
        )
        baseline_metrics = baseline.metrics.to_dict()
        optimized_metrics = optimized.metrics.to_dict()
        return {
            "baseline": baseline.to_dict(),
            "optimized": optimized.to_dict(),
            "benchmark": {
                "baseline": {**baseline_metrics, "row_count": baseline.row_count},
                "optimized": {**optimized_metrics, "row_count": optimized.row_count},
                "results_equal": equal,
            },
        }

    async def _execute(
        self,
        plan: Mapping[str, Any],
        *,
        label: str,
        client: PeerClient,
    ) -> PlanExecution:
        steps = parse_plan(plan, label=label)
        started = time.perf_counter()
        outcomes = await asyncio.gather(
            *(self._run_step(step, client) for step in steps),
            return_exceptions=True,
        )
        elapsed_ms = (time.perf_counter() - started) * 1000.0

        for outcome in outcomes:
            if isinstance(outcome, BaseException):
                if isinstance(outcome, AppError):
                    raise outcome
                raise QueryExecutionFailed(f"Unexpected failure while executing {label}") from outcome

        results: list[QueryResult] = []
        network_bytes = 0
        remote_requests = 0
        for outcome in outcomes:
            assert isinstance(outcome, _StepOutcome)
            results.append(outcome.result)
            network_bytes += outcome.network_bytes
            remote_requests += outcome.remote_requests

        columns = results[0].columns
        expected_columns = _column_key(columns)
        for result in results[1:]:
            if _column_key(result.columns) != expected_columns:
                raise QueryExecutionFailed(
                    f"Site results for {label} have different column sets"
                )

        rows: list[dict[str, Any]] = []
        for result in results:
            for row in result.rows:
                normalized = {key.lower(): value for key, value in row.items()}
                rows.append({column: normalized.get(column.lower()) for column in columns})

        sites_accessed = sorted({step.site_id for step in steps})
        fragments_accessed: list[dict[str, Any]] = []
        seen_fragments: set[tuple[int, str]] = set()
        for step in steps:
            if step.fragment_id is None:
                continue
            key = (step.site_id, step.fragment_id)
            if key in seen_fragments:
                continue
            seen_fragments.add(key)
            fragments_accessed.append(
                {"site_id": step.site_id, "fragment_id": step.fragment_id}
            )

        return PlanExecution(
            columns=columns,
            rows=rows,
            sites_accessed=sites_accessed,
            fragments_accessed=fragments_accessed,
            metrics=ExecutionMetrics(
                execution_time_ms=round(elapsed_ms, 3),
                network_bytes=network_bytes,
                remote_requests=remote_requests,
            ),
        )

    async def _run_step(self, step: PlanStep, client: PeerClient) -> "_StepOutcome":
        if step.site_id == self.settings.site_id:
            result = await self._run_local(step)
            return _StepOutcome(result=result, network_bytes=0, remote_requests=0)

        try:
            peer_result: PeerQueryResult = await client.query(step.site_id, step.sql, step.params)
        except SiteUnavailableError:
            raise
        except Exception as exc:
            raise SiteUnavailableError(
                f"Peer Site {step.site_id} failed the query",
                details={"site_id": step.site_id},
            ) from exc
        if peer_result.result.row_count != len(peer_result.result.rows):
            raise QueryExecutionFailed(
                f"Peer Site {step.site_id} returned an inconsistent row_count"
            )
        return _StepOutcome(
            result=peer_result.result,
            network_bytes=peer_result.request_bytes + peer_result.response_bytes,
            remote_requests=1,
        )

    async def _run_local(self, step: PlanStep) -> QueryResult:
        from backend.database.sql_guard import validate_local_query

        validated = validate_local_query(step.sql, step.params)
        runner = self._local_runner
        if runner is None:
            from backend.database.connection import execute_validated_query

            runner = execute_validated_query

        if inspect.iscoroutinefunction(runner):
            result = await runner(validated.sql, validated.params)
        else:
            result = await asyncio.to_thread(runner, validated.sql, validated.params)

        if not isinstance(result, QueryResult):
            raise QueryExecutionFailed("Local executor returned an invalid result")
        return result


@dataclass
class _StepOutcome:
    result: QueryResult
    network_bytes: int
    remote_requests: int
