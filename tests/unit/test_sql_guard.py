import datetime as dt

import pytest

from backend.database.sql_guard import validate_local_query
from backend.errors import InvalidSqlError, UnsupportedSqlError


def test_accepts_single_select_and_extracts_binds():
    query = validate_local_query(
        "SELECT city FROM STATION_2 WHERE city = :p0 AND station_id > :p1;",
        {"p0": "San Jose", "p1": 10},
    )
    assert query.sql.endswith(":p1")
    assert not query.sql.endswith(";")
    assert query.params == {"p0": "San Jose", "p1": 10}


def test_ignores_binds_and_keywords_inside_string_literals():
    query = validate_local_query(
        "SELECT city FROM STATION WHERE city = 'delete :p0' AND name = 'O''Brien'"
    )
    assert query.params == {}


def test_rejects_multiple_statements():
    with pytest.raises(InvalidSqlError):
        validate_local_query("SELECT 1 FROM DUAL; SELECT 2 FROM DUAL")


def test_rejects_dml():
    with pytest.raises(UnsupportedSqlError):
        validate_local_query("DELETE FROM STATION_1")


def test_rejects_for_update():
    with pytest.raises(UnsupportedSqlError):
        validate_local_query("SELECT city FROM STATION_1 FOR UPDATE")


def test_rejects_comments():
    with pytest.raises(UnsupportedSqlError):
        validate_local_query("SELECT city FROM STATION_1 -- trailing")


def test_rejects_missing_and_extra_binds():
    with pytest.raises(InvalidSqlError):
        validate_local_query("SELECT * FROM STATION_1 WHERE city = :p0", {})
    with pytest.raises(InvalidSqlError):
        validate_local_query("SELECT * FROM STATION_1", {"p0": "x"})


def test_rejects_non_scalar_binds():
    with pytest.raises(InvalidSqlError):
        validate_local_query("SELECT * FROM STATION_1 WHERE city = :p0", {"p0": ["x"]})


def test_rejects_unterminated_literal():
    with pytest.raises(InvalidSqlError):
        validate_local_query("SELECT * FROM STATION_1 WHERE city = 'San Jose")


def test_coerces_iso_date_strings():
    query = validate_local_query(
        "SELECT * FROM TRIP_1A WHERE start_date >= :start", {"start": "2013-08-29T10:00:00Z"}
    )
    assert query.params["start"] == dt.datetime(2013, 8, 29, 10, 0, 0)
