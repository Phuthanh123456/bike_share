"""Parse the public SQL subset into a small, validated query model."""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
import re

import sqlglot
from sqlglot import exp
from sqlglot.errors import SqlglotError

from backend.metadata import TABLES, column_type

COMPARISONS = {exp.EQ: "=", exp.NEQ: "<>", exp.LT: "<", exp.LTE: "<=",
               exp.GT: ">", exp.GTE: ">="}


class QueryError(ValueError):
    def __init__(self, code, message, status=422):
        super().__init__(message)
        self.code = code
        self.status = status


@dataclass(frozen=True)
class Query:
    table: str
    columns: tuple
    where: exp.Expression | None


def unsupported():
    return QueryError("UNSUPPORTED_SQL", "Only the documented SELECT syntax is supported")


def only(node, *allowed):
    if any(value is not None and value is not False and value != []
           for key, value in node.args.items() if key not in allowed):
        raise unsupported()


def identifier(node):
    if not isinstance(node, exp.Identifier) or node.quoted:
        raise unsupported()
    return node.name


def column(node, table):
    only(node, "this")
    name = identifier(node.this).lower()
    if name not in TABLES[table]:
        raise QueryError("UNKNOWN_COLUMN", f"Unknown column {name}")
    return name


def literal(node):
    if isinstance(node, exp.Null):
        return None
    if isinstance(node, exp.Literal) and node.is_string:
        return node.this or None  # Oracle treats empty strings as NULL.
    negative = isinstance(node, exp.Neg)
    if negative:
        node = node.this
    if isinstance(node, exp.Literal) and not node.is_string:
        try:
            value = Decimal(("-" if negative else "") + node.this)
            if value.is_finite() and len(value.as_tuple().digits) <= 38 and (
                not value or -130 <= value.adjusted() <= 125
            ):
                return value
        except InvalidOperation:
            pass
    raise unsupported()


def operand_type(node, table):
    if isinstance(node, exp.Column):
        return column_type(column(node, table))
    value = literal(node)
    if value is None:
        return None
    return "VARCHAR2" if isinstance(value, str) else "NUMBER"


def validate_predicate(node, table):
    if isinstance(node, (exp.Paren, exp.Not)):
        validate_predicate(node.this, table)
    elif isinstance(node, (exp.And, exp.Or)):
        validate_predicate(node.left, table)
        validate_predicate(node.right, table)
    elif type(node) in COMPARISONS:
        left, right = (operand_type(child, table) for child in (node.left, node.right))
        temporal = {"DATE", "TIMESTAMP"}
        if left and right and left != right and not ({left, right} <= temporal):
            raise unsupported()
    elif isinstance(node, exp.Is) and isinstance(node.this, exp.Column) and isinstance(node.expression, exp.Null):
        column(node.this, table)
    else:
        raise unsupported()


def parse(sql):
    try:
        statements = sqlglot.parse(sql, read="oracle")
    except SqlglotError as exc:
        raise QueryError("INVALID_SQL", "Invalid SQL syntax", 400) from exc
    if len(statements) != 1 or statements[0] is None:
        raise QueryError("INVALID_SQL", "Expected exactly one SQL statement", 400)
    statement = statements[0]
    if not isinstance(statement, exp.Select):
        raise unsupported()
    only(statement, "expressions", "from_", "from", "where")
    source = statement.args.get("from_") or statement.args.get("from")
    if not source or not isinstance(source.this, exp.Table):
        raise unsupported()
    only(source.this, "this")
    table = identifier(source.this.this).upper()
    if table not in TABLES:
        raise QueryError("UNKNOWN_TABLE", f"Unknown table {table}")
    items = statement.expressions
    if len(items) == 1 and isinstance(items[0], exp.Star):
        only(items[0])
        columns = TABLES[table]
    elif items and all(isinstance(item, exp.Column) for item in items):
        columns = tuple(column(item, table) for item in items)
        if len(set(columns)) != len(columns):
            raise unsupported()
    else:
        raise unsupported()
    where = statement.args.get("where")
    predicate = where.this if where else None
    if predicate is not None:
        validate_predicate(predicate, table)
    return Query(table, columns, predicate)
