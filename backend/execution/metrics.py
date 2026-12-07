"""Execution metrics following the fields in ``docs/api-contract.md``."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass
class ExecutionMetrics:
    execution_time_ms: float | None = None
    network_bytes: int | None = None
    remote_requests: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "execution_time_ms": self.execution_time_ms,
            "network_bytes": self.network_bytes,
            "remote_requests": self.remote_requests,
        }
