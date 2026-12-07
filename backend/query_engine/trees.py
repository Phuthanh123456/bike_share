"""Relational trees exposed through the explain API."""
from itertools import count

from sqlglot import exp

from backend.metadata import TABLES


def columns_needed(query):
    needed = set(query.columns)
    if query.where is not None:
        needed.update(col.name.lower() for col in query.where.find_all(exp.Column))
    return tuple(col for col in TABLES[query.table] if col in needed)


def conjuncts(predicate):
    while isinstance(predicate, exp.Paren):
        predicate = predicate.this
    if isinstance(predicate, exp.And):
        yield from conjuncts(predicate.left)
        yield from conjuncts(predicate.right)
    elif predicate is not None:
        yield predicate


class Trees:
    def __init__(self):
        self.ids = count(1)

    def node(self, operator, label, *children, site_id=None, **extra):
        return {"id": f"n{next(self.ids)}", "operator": operator, "label": label,
                "children": list(children), "site_id": site_id, **extra}

    def project(self, columns, child, site_id=None):
        return self.node("project", ", ".join(columns), child, site_id=site_id)

    def select(self, where, child, site_id=None):
        if where is None:
            return child
        return self.node("select", where.sql(dialect="oracle"), child, site_id=site_id)

    def logical(self, query, optimized=False):
        child = self.node("relation", query.table)
        if optimized:
            child = self.project(columns_needed(query), child)
            for predicate in conjuncts(query.where):
                child = self.select(predicate, child)
        else:
            child = self.select(query.where, child)
        return self.project(query.columns, child)
