"""Global schema and placement of physical tables."""
import csv
import os
from pathlib import Path

CITIES = {
    1: ("San Francisco",),
    2: ("San Jose",),
    3: ("Mountain View", "Palo Alto", "Redwood City"),
}
TRIP_A = tuple("trip_id duration start_date start_station_id start_station_name end_date end_station_id end_station_name".split())
TRIP_B = tuple("trip_id bike_id subscription_type zip_code".split())
TABLES = {
    "STATION": tuple("station_id station_name latitude longitude dock_count city installation_date".split()),
    "TRIP": TRIP_A + TRIP_B[1:],
    "STATUS": ("station_id", "bikes_available", "docks_available", "recorded_at"),
    "STATION_CATALOG": ("station_id", "city"),
}
KEYS = {"STATION": ["station_id"], "TRIP": ["trip_id"],
        "STATUS": ["station_id", "recorded_at"], "STATION_CATALOG": ["station_id"]}
LINKS = {
    "TRIP": {"start_station_id": "STATION", "end_station_id": "STATION_CATALOG"},
    "STATUS": {"station_id": "STATION"},
}


def column_type(name):
    if name == "installation_date":
        return "DATE"
    if name in {"start_date", "end_date", "recorded_at"}:
        return "TIMESTAMP"
    if name.endswith("_name") or name in {"city", "subscription_type", "zip_code"}:
        return "VARCHAR2"
    return "NUMBER"


def schema():
    return {"tables": [
        {"name": table, "columns": [{"name": col, "type": column_type(col)} for col in cols],
         "primary_key": KEYS[table],
         "foreign_keys": [{"column": col, "table": target, "references_column": "station_id"}
                          for col, target in LINKS.get(table, {}).items()]}
        for table, cols in TABLES.items()
    ]}


def fragments():
    result = []
    for site, cities in CITIES.items():
        city_list = ", ".join(repr(city) for city in cities)
        for table, physical, cols, predicate in [
            ("STATION", f"STATION_{site}", TABLES["STATION"], f"city IN ({city_list})"),
            ("TRIP", f"TRIP_{site}A", TRIP_A, f"start_station_id in STATION_{site}"),
            ("TRIP", f"TRIP_{site}B", TRIP_B, f"trip_id in TRIP_{site}A"),
            ("STATUS", f"STATUS_{site}", TABLES["STATUS"], f"station_id in STATION_{site}"),
            ("STATION_CATALOG", "STATION_CATALOG", TABLES["STATION_CATALOG"], None),
        ]:
            result.append({"global_table": table, "fragment_id": physical, "site_id": site,
                           "columns": list(cols), "predicate": predicate,
                           "primary_key": KEYS[table],
                           "replicated": table == "STATION_CATALOG",
                           "foreign_keys": {
                               f"TRIP_{site}A": {"start_station_id": f"STATION_{site}.station_id",
                                                 "end_station_id": "STATION_CATALOG.station_id"},
                               f"TRIP_{site}B": {"trip_id": f"TRIP_{site}A.trip_id"},
                               f"STATUS_{site}": {"station_id": f"STATION_{site}.station_id"},
                           }.get(physical, {})})
    return {"fragments": result}


def settings(site_id=None):
    from dotenv import load_dotenv
    load_dotenv()
    site = site_id if site_id is not None else int(os.getenv("SITE_ID", "3"))
    if site not in CITIES:
        raise ValueError("SITE_ID must be 1, 2 or 3")
    catalog = {}
    path = os.getenv("STATION_CATALOG_CSV")
    if path:
        with Path(path).open(encoding="utf-8-sig", newline="") as source:
            for row in csv.DictReader(source):
                station = int(row["station_id"])
                city = row["city"]
                if station in catalog and catalog[station] != city:
                    raise ValueError("Conflicting cities in station catalog")
                catalog[station] = city
    return site, catalog
