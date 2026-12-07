"""Replace logical relations with reconstructed physical fragments."""
from backend.metadata import CITIES


def placements(table, local_site):
    if table == "STATION_CATALOG":
        return {local_site: ("STATION_CATALOG",)}
    if table == "TRIP":
        return {site: (f"TRIP_{site}A", f"TRIP_{site}B") for site in CITIES}
    return {site: (f"{table}_{site}",) for site in CITIES}


def physical_tree(trees, site, names):
    relations = [trees.node("relation", name, site_id=site) for name in names]
    if len(relations) == 2:
        return trees.node("join", "A.trip_id = B.trip_id", *relations, site_id=site)
    return relations[0]


def union(trees, children):
    return children[0] if len(children) == 1 else trees.node("union_all", "UNION ALL", *children)


def localized_tree(trees, query, local_site):
    parts = placements(query.table, local_site)
    root = union(trees, [physical_tree(trees, site, names) for site, names in parts.items()])
    return trees.project(query.columns, trees.select(query.where, root))
