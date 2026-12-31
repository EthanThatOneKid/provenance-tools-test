"""Charge a card."""

import logging

from payments.provider import Provider

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id."""
    charge_id = provider.charge(card, amount_cents)
    logger.info("charge_ok charge_id=%s amount_cents=%s", charge_id, amount_cents)
    return charge_id
