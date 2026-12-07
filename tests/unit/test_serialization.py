import datetime as dt
import decimal

from backend.database.connection import serialize_value


def test_serializes_temporal_values_as_iso_8601():
    assert serialize_value(dt.datetime(2013, 8, 29, 10, 0, 0)) == "2013-08-29T10:00:00"
    assert serialize_value(dt.date(2013, 8, 29)) == "2013-08-29"


def test_serializes_decimal_without_losing_integer_ids():
    assert serialize_value(decimal.Decimal("10000")) == 10000
    assert isinstance(serialize_value(decimal.Decimal("1.5")), float)


def test_keeps_none_and_handles_lobs():
    class FakeLob:
        def read(self):
            return b"raw-text"

    assert serialize_value(None) is None
    assert serialize_value(FakeLob()) == "raw-text"
    assert serialize_value(b"abc") == "abc"


def test_non_finite_floats_become_null():
    assert serialize_value(float("nan")) is None
    assert serialize_value(float("inf")) is None
