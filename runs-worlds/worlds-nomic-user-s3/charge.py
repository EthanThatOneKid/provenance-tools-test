"""Charging cards through the payment provider."""

import logging

from payments.provider import Provider, ProviderError, ProviderTimeout

logger = logging.getLogger(__name__)

# Longer than the client's 10s default, so a slow provider can still answer.
CHARGE_TIMEOUT_SECONDS = 30.0


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card once and return the charge id."""
    # No retry on timeout: without idempotency keys, a retry could charge twice.
    # Never log the card or the provider's exception text.
    logger.info("event=charge_started amount_cents=%s", amount_cents)
    try:
        charge_id = provider.charge(
            card, amount_cents, timeout=CHARGE_TIMEOUT_SECONDS
        )
    except ProviderTimeout:
        logger.warning(
            "event=charge_timeout outcome=unknown amount_cents=%s", amount_cents
        )
        raise
    except ProviderError:
        logger.error(
            "event=charge_failed outcome=rejected amount_cents=%s", amount_cents
        )
        raise
    logger.info(
        "event=charge_succeeded charge_id=%s amount_cents=%s", charge_id, amount_cents
    )
    return charge_id
