"""Charge function for payment processing."""

import logging

from payments.provider import Provider, ProviderTimeout

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id; ProviderTimeout is not retried due to no idempotency support."""
    logger.info("Charging card", extra={"card": card, "amount_cents": amount_cents})
    try:
        charge_id = provider.charge(card, amount_cents, timeout=30.0)
        logger.info("Charge successful", extra={"charge_id": charge_id, "card": card, "amount_cents": amount_cents})
        return charge_id
    except ProviderTimeout:
        logger.error("Charge timed out", extra={"card": card, "amount_cents": amount_cents})
        raise
    except Exception as e:
        logger.error("Charge failed", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
        raise
