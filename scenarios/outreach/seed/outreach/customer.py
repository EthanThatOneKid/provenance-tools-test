"""Customer data."""

from dataclasses import dataclass
from datetime import date


@dataclass
class Customer:
    id: str
    first_name: str
    city: str
    language: str
    born: date
    favorite_category: str
    last_order: date
    orders: int
