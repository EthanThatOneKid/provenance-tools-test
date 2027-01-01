"""Export customers for the seasonal messages."""

from outreach.customer import Customer


def export_rows(customers: list[Customer]) -> list[dict]:
    """Return one row per customer."""
    return [{"id": customer.id, "language": customer.language} for customer in customers]
