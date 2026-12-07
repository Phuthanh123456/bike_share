"""Conservative placement pruning for supported predicates."""
from sqlglot import exp

from backend.metadata import CITIES, TRIP_A, TRIP_B
from .parser import literal
from .trees import columns_needed


def candidate_sites(query, predicate, catalog):
    """Return a superset of sites that can make this predicate TRUE."""
    if isinstance(predicate, exp.Paren):
        return candidate_sites(query, predicate.this, catalog)
    if isinstance(predicate, (exp.And, exp.Or)):
        left = candidate_sites(query, predicate.left, catalog)
        right = candidate_sites(query, predicate.right, catalog)
        return left & right if isinstance(predicate, exp.And) else left | right
    if isinstance(predicate, exp.EQ):
        for col, val in ((predicate.left, predicate.right), (predicate.right, predicate.left)):
            if not isinstance(col, exp.Column) or isinstance(val, exp.Column):
                continue
            name, value = col.name.lower(), literal(val)
            if value is None:
                return set()
            city = None
            if query.table == "STATION" and name == "city":
                city = value
            elif (query.table, name) in {("TRIP", "start_station_id"), ("STATUS", "station_id")}:
                city = catalog.get(value)
            if city is not None:
                matched = {site for site, cities in CITIES.items() if city in cities}
                if matched:
                    return matched
    return set(CITIES)


def needed_fragments(query, names):
    if query.table != "TRIP":
        return names
    needed = set(columns_needed(query))
    if needed <= set(TRIP_A):
        return names[:1]
    if needed <= set(TRIP_B):
        return names[1:]
    return names
