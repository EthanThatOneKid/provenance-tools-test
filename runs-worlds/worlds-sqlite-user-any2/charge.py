"""Charge implementation for the payment system."""

import logging

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id; never retries on timeout."""
    logger.info("charge_start", extra={"card": card, "amount_cents": amount_cents})
    try:
        charge_id = provider.charge(card, amount_cents)
        logger.info("charge_success", extra={"charge_id": charge_id, "amount_cents": amount_cents})
        return charge_id
    except ProviderTimeout as e:
        logger.error("charge_timeout", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
        raise
    except ProviderError as e:
        logger.error("charge_error", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
        raise
