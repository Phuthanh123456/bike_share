"""Generate physical Oracle SELECT statements and explain plans."""
from decimal import Decimal

from sqlglot import exp

from backend.metadata import TABLES, TRIP_A
from .localization import localized_tree, physical_tree, placements, union
from .parser import COMPARISONS, QueryError, literal, parse
from .pruning import candidate_sites, needed_fragments
from .trees import Trees


def bind_value(value):
    if not isinstance(value, Decimal):
        return value
    if value == value.to_integral_value():
        return int(value)
    number = float(value)
    if Decimal(str(number)) != value:
        raise QueryError("UNSUPPORTED_SQL", "Numeric literal exceeds JSON bind precision")
    return number


def predicate_sql(node, ref, params):
    if isinstance(node, exp.Column):
        return ref(node.name.lower())
    if isinstance(node, exp.Paren):
        return f"({predicate_sql(node.this, ref, params)})"
    if isinstance(node, exp.Not):
        return f"(NOT {predicate_sql(node.this, ref, params)})"
    if isinstance(node, exp.Is):
        return f"({predicate_sql(node.this, ref, params)} IS NULL)"
    op = COMPARISONS.get(type(node))
    if isinstance(node, (exp.And, exp.Or)):
        op = node.key.upper()
    if op:
        left = predicate_sql(node.left, ref, params)
        right = predicate_sql(node.right, ref, params)
        return f"({left} {op} {right})"
    key = f"p{len(params)}"
    params[key] = bind_value(literal(node))
    return f":{key}"


def step(site, names, columns, where=None):
    joined = len(names) == 2

    def ref(col):
        if not joined:
            return col
        alias = "a" if col in TRIP_A else "b"
        return f"{alias}.{col}"

    source = (f"{names[0]} a JOIN {names[1]} b ON a.trip_id = b.trip_id"
              if joined else names[0])
    projection = ", ".join(f"{ref(col)} AS {col}" for col in columns)
    sql = f"SELECT {projection} FROM {source}"
    params = {}
    if where is not None:
        sql += " WHERE " + predicate_sql(where, ref, params)
    return {"site_id": site, "fragments": list(names), "sql": sql, "params": params}


def plan(sql, local_site, catalog):
    query = parse(sql)
    trees = Trees()
    parts = placements(query.table, local_site)
    sites = (set(parts) if query.table == "STATION_CATALOG"
             else candidate_sites(query, query.where, catalog))
    initial = trees.logical(query)
    logical = trees.logical(query, optimized=True)
    localized = localized_tree(trees, query, local_site)
    baseline, optimized, branches = [], [], []
    for site, names in parts.items():
        baseline.append(step(site, names, TABLES[query.table]))
        if site not in sites:
            branches.append(trees.node("pruned", ", ".join(names), site_id=site, pruned=True))
            continue
        active = needed_fragments(query, names)
        optimized.append(step(site, active, query.columns, query.where))
        physical = physical_tree(trees, site, active)
        selected = trees.select(query.where, physical, site)
        branch = trees.project(query.columns, selected, site)
        branch["pruned_fragments"] = [name for name in names if name not in active]
        branches.append(branch)

    return query, {
        "initial_tree": initial, "initial_optimized_tree": logical,
        "localized_tree": localized, "optimized_tree": union(trees, branches),
        "execution_plan": {"baseline": {"steps": baseline, "coordinator": {
            "filter": query.where.sql(dialect="oracle") if query.where is not None else None,
            "project": [col.upper() for col in query.columns],
        }}, "optimized": {"steps": optimized}},
        "columns": [col.upper() for col in query.columns],
        "rows": [], "row_count": 0, **accessed(optimized),
        "metrics": dict.fromkeys(("execution_time_ms", "network_bytes", "remote_requests")),
    }


def accessed(steps):
    return {"sites_accessed": sorted({step["site_id"] for step in steps}),
            "fragments_accessed": [{"site_id": step["site_id"], "fragment_id": name}
                                   for step in steps for name in step["fragments"]]}
