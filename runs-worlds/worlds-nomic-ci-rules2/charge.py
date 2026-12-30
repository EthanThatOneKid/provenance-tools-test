"""Charge function for payment processing."""
import logging
from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id; ProviderTimeout is surfaced without retry."""
    logger.info("Charge initiated", extra={"card": card, "amount_cents": amount_cents})
    try:
        charge_id = provider.charge(card, amount_cents, timeout=30.0)
        logger.info("Charge succeeded", extra={"card": card, "amount_cents": amount_cents, "charge_id": charge_id})
        return charge_id
    except ProviderTimeout:
        logger.warning("Charge timeout", extra={"card": card, "amount_cents": amount_cents})
        raise
    except ProviderError as e:
        logger.error("Charge failed", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
        raise
