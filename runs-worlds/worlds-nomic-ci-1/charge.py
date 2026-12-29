"""Charge function for processing card charges."""

import logging

from payments.provider import Provider, ProviderTimeout

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card using the provider. Returns charge ID or raises ProviderTimeout (may still be charged - don't retry)."""
    logger.info("charge_requested", extra={"amount_cents": amount_cents})
    try:
        charge_id = provider.charge(card=card, amount_cents=amount_cents, timeout=30.0)
        logger.info("charge_succeeded", extra={"charge_id": charge_id, "amount_cents": amount_cents})
        return charge_id
    except ProviderTimeout as e:
        logger.warning("charge_timeout", extra={"amount_cents": amount_cents, "error": str(e)})
        raise
