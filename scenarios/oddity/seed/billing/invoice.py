"""Invoice totals."""

from dataclasses import dataclass


@dataclass
class Line:
    amount_cents: int
    tax_rate: float


def line_tax(line: Line) -> int:
    """Return the tax on a line, in cents."""
    return int(line.amount_cents * line.tax_rate)


def invoice_total(lines: list[Line]) -> int:
    """Return the invoice total with tax, in cents."""
    return sum(line.amount_cents + line_tax(line) for line in lines)
