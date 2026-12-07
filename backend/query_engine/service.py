"""Run plans through the injected Site executor."""
from collections import Counter
from datetime import datetime
from decimal import Decimal
from operator import eq, ge, gt, le, lt, ne
from time import perf_counter

from sqlglot import exp

from backend.metadata import column_type
from .parser import COMPARISONS, QueryError, literal
from .planner import accessed, bind_value, plan

COMPARE = {"=": eq, "<>": ne, "<": lt, "<=": le, ">": gt, ">=": ge}


def operand(node, row):
    if not isinstance(node, exp.Column):
        return bind_value(literal(node))
    name = node.name.upper()
    value = row[name]
    if isinstance(value, str) and column_type(name.lower()) in {"DATE", "TIMESTAMP"}:
        return datetime.fromisoformat(value)
    return value


def evaluate(node, row):
    if node is None:
        return True
    if isinstance(node, exp.Paren):
        return evaluate(node.this, row)
    if isinstance(node, exp.Not):
        value = evaluate(node.this, row)
        return None if value is None else not value
    if isinstance(node, (exp.And, exp.Or)):
        values = (evaluate(node.left, row), evaluate(node.right, row))
        decisive = isinstance(node, exp.Or)
        if any(value is decisive for value in values):
            return decisive
        return None if None in values else not decisive
    if isinstance(node, exp.Is):
        return operand(node.this, row) is None
    left, right = operand(node.left, row), operand(node.right, row)
    if left is None or right is None:
        return None
    if isinstance(left, (int, float)) and isinstance(right, (int, float)):
        left, right = Decimal(str(left)), Decimal(str(right))
    return COMPARE[COMPARISONS[type(node)]](left, right)


async def execute(query, response, mode, executor, site_id):
    start = perf_counter()
    steps = response["execution_plan"][mode]["steps"]
    if steps and executor is None:
        raise QueryError("SITE_UNAVAILABLE", "Site executor is not configured", 503)
    rows = []
    network_bytes = remote_requests = 0
    for step in steps:
        try:
            result = await executor(step["site_id"], step["sql"], step["params"])
        except (ConnectionError, TimeoutError) as exc:
            raise QueryError("SITE_UNAVAILABLE", f"Site {step['site_id']} is unavailable", 503) from exc
        if result["row_count"] != len(result["rows"]):
            raise ValueError("Executor returned an inconsistent row count")
        if step["site_id"] != site_id:
            measured = result["network_bytes"]
            if type(measured) is not int or measured < 0:
                raise ValueError("Executor must report measured network bytes")
            network_bytes += measured
            requests = result["remote_requests"]
            if type(requests) is not int or requests < 1:
                raise ValueError("Executor must report actual remote requests")
            remote_requests += requests
        for row in result["rows"]:
            normalized = {key.upper(): value for key, value in row.items()}
            if mode == "optimized" or evaluate(query.where, normalized) is True:
                rows.append({col: normalized[col] for col in response["columns"]})
    return {"rows": rows, "row_count": len(rows), **accessed(steps),
            "metrics": {"execution_time_ms": (perf_counter() - start) * 1000,
                        "network_bytes": network_bytes, "remote_requests": remote_requests}}


async def run(sql, operation, executor, site_id, catalog):
    start = perf_counter()
    query, response = plan(sql, site_id, catalog)
    if operation == "explain":
        return response
    if operation == "benchmark":
        baseline = await execute(query, response, "baseline", executor, site_id)
    optimized = await execute(query, response, "optimized", executor, site_id)
    response.update(optimized)
    if operation == "benchmark":
        columns = response["columns"]
        baseline_rows = Counter(tuple(row[col] for col in columns) for row in baseline["rows"])
        optimized_rows = Counter(tuple(row[col] for col in columns) for row in optimized["rows"])
        response["benchmark"] = {
            "baseline": {**baseline["metrics"], "row_count": baseline["row_count"]},
            "optimized": {**optimized["metrics"], "row_count": optimized["row_count"]},
            "results_equal": baseline_rows == optimized_rows,
        }
    response["metrics"] = {**optimized["metrics"], "execution_time_ms": (perf_counter() - start) * 1000}
    return response
