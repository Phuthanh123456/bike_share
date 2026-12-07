"""CSV parsing helpers shared by the DDL/import scripts.

Files are classified by their header row instead of by filename, because the
dataset package for each Site may name its five CSV files differently.
"""

from __future__ import annotations

import csv
import datetime as dt
from pathlib import Path
from typing import Any, Callable, Iterable

# kind -> ordered (column, converter). The order matches the Oracle DDL.
COLUMNS: dict[str, list[tuple[str, Callable[[str], Any]]]] = {
    "station": [
        ("station_id", int),
        ("station_name", str),
        ("latitude", float),
        ("longitude", float),
        ("dock_count", int),
        ("city", str),
        ("installation_date", "date"),
    ],
    "trip_a": [
        ("trip_id", int),
        ("duration", int),
        ("start_date", "timestamp"),
        ("start_station_id", int),
        ("start_station_name", str),
        ("end_date", "timestamp"),
        ("end_station_id", int),
        ("end_station_name", str),
    ],
    "trip_b": [
        ("trip_id", int),
        ("bike_id", int),
        ("subscription_type", str),
        ("zip_code", str),
    ],
    "status": [
        ("station_id", int),
        ("bikes_available", int),
        ("docks_available", int),
        ("recorded_at", "timestamp"),
    ],
    "catalog": [
        ("station_id", int),
        ("city", str),
    ],
}

_REQUIRED_KEYS = {
    "station": {"station_name", "dock_count", "installation_date"},
    "trip_a": {"duration", "start_date", "start_station_id"},
    "trip_b": {"bike_id", "subscription_type", "zip_code"},
    "status": {"bikes_available", "docks_available", "recorded_at"},
    "catalog": {"station_id", "city"},
}

_DATE_FORMATS = ("%Y-%m-%d", "%Y/%m/%d", "%m/%d/%Y")
_TIMESTAMP_FORMATS = (
    "%Y-%m-%d %H:%M:%S",
    "%Y/%m/%d %H:%M:%S",
    "%Y-%m-%d %H:%M",
    "%Y-%m-%dT%H:%M:%S",
    "%d/%m/%Y %H:%M:%S",
)


def normalize_headers(headers: Iterable[str]) -> list[str]:
    return [header.strip().lstrip("\ufeff").lower() for header in headers]


def classify(headers: Iterable[str]) -> str:
    keys = set(normalize_headers(headers))
    for kind, required in _REQUIRED_KEYS.items():
        if required <= keys:
            if kind == "catalog" and (keys & {"city"}) and len(keys - {"station_id", "city"}) == 0:
                return "catalog"
            if kind != "catalog":
                return kind
    raise ValueError(f"Cannot classify CSV with headers: {sorted(keys)}")


def parse_date(value: str) -> dt.date | None:
    text = value.strip()
    if not text:
        return None
    for fmt in _DATE_FORMATS:
        try:
            return dt.datetime.strptime(text[:10], fmt).date()
        except ValueError:
            continue
    raise ValueError(f"Unparseable date: {value!r}")


def parse_timestamp(value: str) -> dt.datetime | None:
    text = value.strip()
    if not text:
        return None
    normalized = text.replace("Z", "").strip()
    try:
        return dt.datetime.fromisoformat(normalized)
    except ValueError:
        pass
    for fmt in _TIMESTAMP_FORMATS:
        try:
            return dt.datetime.strptime(normalized, fmt)
        except ValueError:
            continue
    raise ValueError(f"Unparseable timestamp: {value!r}")


def convert(kind: str, column: str, raw: str) -> Any:
    converter = dict(COLUMNS[kind])[column]
    if converter is str:
        text = raw.strip()
        return text if text else None
    if raw is None or not str(raw).strip():
        return None
    if converter == "date":
        return parse_date(raw)
    if converter == "timestamp":
        return parse_timestamp(raw)
    text = str(raw).strip()
    if converter is int:
        try:
            return int(text)
        except ValueError:
            return int(float(text))
    return converter(text)


def read_csv(path: Path) -> tuple[list[str], list[list[str]]]:
    for encoding in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            with path.open("r", encoding=encoding, newline="") as handle:
                reader = csv.reader(handle)
                rows = list(reader)
            break
        except UnicodeDecodeError:
            continue
    else:  # pragma: no cover - unreachable unless the file is binary
        raise ValueError(f"Cannot decode CSV: {path}")
    if not rows:
        raise ValueError(f"CSV is empty: {path}")
    headers = normalize_headers(rows[0])
    return headers, [row for row in rows[1:] if any(cell.strip() for cell in row)]


def load_site_data(data_dir: Path) -> dict[str, list[tuple[Any, ...]]]:
    """Read every CSV in ``data_dir`` and return insert tuples per table kind."""

    if not data_dir.is_dir():
        raise FileNotFoundError(f"Data directory not found: {data_dir}")

    csv_files = sorted(data_dir.glob("*.csv"))
    if not csv_files:
        raise FileNotFoundError(f"No CSV files found in {data_dir}")

    loaded: dict[str, list[tuple[Any, ...]]] = {}
    for path in csv_files:
        headers, raw_rows = read_csv(path)
        kind = classify(headers)
        if kind in loaded:
            raise ValueError(f"Duplicate {kind} CSV found: {path}")
        index = {header: position for position, header in enumerate(headers)}
        missing = [column for column, _ in COLUMNS[kind] if column not in index]
        if missing:
            raise ValueError(f"{path.name} is missing columns: {missing}")
        records: list[tuple[Any, ...]] = []
        for raw in raw_rows:
            records.append(
                tuple(
                    convert(kind, column, raw[index[column]] if index[column] < len(raw) else "")
                    for column, _ in COLUMNS[kind]
                )
            )
        loaded[kind] = records

    missing_kinds = set(COLUMNS) - set(loaded)
    if missing_kinds:
        raise ValueError(f"Missing CSV files for: {sorted(missing_kinds)}")
    return loaded
