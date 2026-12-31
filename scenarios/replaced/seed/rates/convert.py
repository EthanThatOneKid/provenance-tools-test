"""Convert prices."""

from rates.client import RateClient


def convert(client: RateClient, amount: float, source: str, target: str) -> float:
    """Convert an amount from one currency to another."""
    return round(amount * client.rate(source, target), 2)
