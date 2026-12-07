"""Validation for physical SELECT statements executed on the local Oracle.

The local endpoint accepts only one read-only SELECT with named bind
parameters. Everything else is rejected before reaching the database.
"""

from __future__ import annotations

import datetime as dt
import re
from dataclasses import dataclass
from typing import Any, Mapping

from backend.errors import InvalidSqlError, UnsupportedSqlError

_BIND_RE = re.compile(r":([A-Za-z][A-Za-z0-9_]*)")
_PARAM_NAME_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_]*$")
_SELECT_RE = re.compile(r"^select\b", re.IGNORECASE)
_WRITE_KEYWORDS_RE = re.compile(
    r"\b(insert|update|delete|merge|drop|alter|create|truncate|grant|revoke|"
    r"commit|rollback|savepoint|begin|declare|call|execute|rename|comment|"
    r"lock|analyze|audit|purge|flashback|explain)\b",
    re.IGNORECASE,
)
_ISO_DATETIME_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$"
)
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

_MAX_SQL_LENGTH = 200_000


@dataclass(frozen=True)
class ValidatedQuery:
    sql: str
    params: dict[str, Any]


def _skeleton(sql: str) -> str:
    """Return the statement with string literals and quoted identifiers blanked.

    Keyword and bind detection must not look inside literals; for example
    ``WHERE city = 'delete'`` is a plain string value, and ``':p0'`` is not a
    bind placeholder.
    """

    out: list[str] = []
    i = 0
    length = len(sql)
    while i < length:
        ch = sql[i]
        if ch == "'":
            i += 1
            while i < length:
                if sql[i] == "'":
                    if i + 1 < length and sql[i + 1] == "'":
                        i += 2
                        continue
                    i += 1
                    break
                i += 1
            else:
                raise InvalidSqlError("Unterminated string literal")
            out.append(" ")
        elif ch == '"':
            i += 1
            while i < length:
                if sql[i] == '"':
                    if i + 1 < length and sql[i + 1] == '"':
                        i += 2
                        continue
                    i += 1
                    break
                i += 1
            else:
                raise InvalidSqlError("Unterminated quoted identifier")
            out.append(" ")
        elif ch == "-" and i + 1 < length and sql[i + 1] == "-":
            raise UnsupportedSqlError("SQL comments are not supported")
        elif ch == "/" and i + 1 < length and sql[i + 1] == "*":
            raise UnsupportedSqlError("SQL comments are not supported")
        else:
            out.append(ch)
            i += 1
    return "".join(out)


def _coerce_temporal(value: str) -> dt.datetime | str:
    text = value.strip()
    if _ISO_DATE_RE.match(text):
        try:
            parsed_date = dt.date.fromisoformat(text)
        except ValueError:
            return value
        return dt.datetime(parsed_date.year, parsed_date.month, parsed_date.day)
    if _ISO_DATETIME_RE.match(text):
        normalized = text[:-1] + "+00:00" if text.endswith("Z") else text
        try:
            parsed = dt.datetime.fromisoformat(normalized)
        except ValueError:
            return value
        if parsed.tzinfo is not None:
            parsed = parsed.astimezone(dt.timezone.utc).replace(tzinfo=None)
        return parsed
    return value


def coerce_param_value(value: Any) -> Any:
    if isinstance(value, str):
        return _coerce_temporal(value)
    return value


def validate_local_query(sql: str, params: Mapping[str, Any] | None = None) -> ValidatedQuery:
    if not isinstance(sql, str) or not sql.strip():
        raise InvalidSqlError("SQL statement is empty")
    if len(sql) > _MAX_SQL_LENGTH:
        raise InvalidSqlError("SQL statement is too long")

    statement = sql.strip()
    if statement.endswith(";"):
        statement = statement[:-1].rstrip()
    if not statement:
        raise InvalidSqlError("SQL statement is empty")

    skeleton = _skeleton(statement)
    if ";" in skeleton:
        raise InvalidSqlError("Only a single SQL statement is allowed")
    if not _SELECT_RE.match(skeleton):
        raise UnsupportedSqlError("Only SELECT statements are supported")
    keyword = _WRITE_KEYWORDS_RE.search(skeleton)
    if keyword:
        raise UnsupportedSqlError(f"Keyword {keyword.group(1).upper()} is not allowed")

    bind_names = set(_BIND_RE.findall(skeleton))
    provided = dict(params or {})
    for name, value in provided.items():
        if not isinstance(name, str) or not _PARAM_NAME_RE.match(name):
            raise InvalidSqlError(f"Invalid bind parameter name: {name!r}")
        if isinstance(value, (dict, list, tuple, set)):
            raise InvalidSqlError(f"Bind parameter {name!r} must be a scalar value")

    missing = bind_names - set(provided)
    if missing:
        raise InvalidSqlError(f"Missing bind parameters: {', '.join(sorted(missing))}")
    extra = set(provided) - bind_names
    if extra:
        raise InvalidSqlError(f"Unused bind parameters: {', '.join(sorted(extra))}")

    coerced = {name: coerce_param_value(value) for name, value in provided.items()}
    return ValidatedQuery(sql=statement, params=coerced)
