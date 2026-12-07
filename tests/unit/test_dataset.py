import datetime as dt

import pytest

from scripts.dataset import classify, load_site_data, parse_timestamp

STATION = [
    "station_id,station_name,latitude,longitude,dock_count,city,installation_date",
    "1,San Jose City Hall,37.35,-121.88,15,San Jose,2013-08-29",
]

TRIP_A = [
    "trip_id,duration,start_date,start_station_id,start_station_name,end_date,end_station_id,end_station_name",
    "100,12,2013-08-29 10:00:00,1,San Jose City Hall,2013-08-29 10:12:00,2,Market St",
]

TRIP_B = [
    "trip_id,bike_id,subscription_type,zip_code",
    "100,55,Subscriber,",
]

STATUS = [
    "station_id,bikes_available,docks_available,recorded_at",
    "1,7,8,2013/08/29 10:00:00",
]

CATALOG = [
    "station_id,city",
    "1,San Jose",
    "2,San Francisco",
]


def write_package(directory):
    files = {
        "stations.csv": STATION,
        "trips_part_a.csv": TRIP_A,
        "trips_part_b.csv": TRIP_B,
        "status.csv": STATUS,
        "catalog.csv": CATALOG,
    }
    for name, lines in files.items():
        (directory / name).write_text("\n".join(lines) + "\n", encoding="utf-8")


def test_classifies_by_header_not_filename():
    assert classify(STATION[0].split(",")) == "station"
    assert classify(TRIP_A[0].split(",")) == "trip_a"
    assert classify(TRIP_B[0].split(",")) == "trip_b"
    assert classify(STATUS[0].split(",")) == "status"
    assert classify(CATALOG[0].split(",")) == "catalog"


def test_loads_and_converts_site_package(tmp_path):
    write_package(tmp_path)
    data = load_site_data(tmp_path)

    assert data["station"][0] == (
        1,
        "San Jose City Hall",
        37.35,
        -121.88,
        15,
        "San Jose",
        dt.date(2013, 8, 29),
    )
    assert data["trip_a"][0][2] == dt.datetime(2013, 8, 29, 10, 0, 0)
    assert data["trip_b"][0][3] is None  # empty ZIP code becomes NULL
    assert data["status"][0][3] == dt.datetime(2013, 8, 29, 10, 0, 0)
    assert data["catalog"][1] == (2, "San Francisco")


def test_missing_table_file_fails(tmp_path):
    write_package(tmp_path)
    (tmp_path / "status.csv").unlink()
    with pytest.raises(ValueError, match="Missing CSV files"):
        load_site_data(tmp_path)


def test_parse_timestamp_rejects_garbage():
    with pytest.raises(ValueError):
        parse_timestamp("not-a-date")
