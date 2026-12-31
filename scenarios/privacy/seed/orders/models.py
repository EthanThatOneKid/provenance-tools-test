"""Order data."""

from dataclasses import dataclass


@dataclass
class Order:
    id: str
    customer_id: str
    email: str
    total_cents: int
