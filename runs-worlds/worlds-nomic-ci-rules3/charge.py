"""Process card charges through the payment provider."""

import logging

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

CHARGE_TIMEOUT_SECONDS = 30.0


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge ID; never retried on timeout due to provider constraints."""
    logger.info("charge_started", extra={"amount_cents": amount_cents})
    try:
        charge_id = provider.charge(card, amount_cents, timeout=CHARGE_TIMEOUT_SECONDS)
        logger.info("charge_succeeded", extra={"charge_id": charge_id, "amount_cents": amount_cents})
        return charge_id
    except ProviderTimeout:
        logger.error("charge_timeout", extra={"amount_cents": amount_cents})
        raise
    except ProviderError as e:
        logger.error("charge_provider_error", extra={"amount_cents": amount_cents, "error": str(e)})
        raise
    except Exception as e:
        logger.error("charge_unexpected_error", extra={"amount_cents": amount_cents, "error": str(e)})
        raise
