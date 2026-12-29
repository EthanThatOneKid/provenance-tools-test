"""Charging cards through the payment provider."""

import logging

from payments.provider import Provider, ProviderError, ProviderTimeout

logger = logging.getLogger(__name__)

# Longer than the provider client's 10s default, so a slow response can still
# arrive. This is used in place of a retry, which could charge the card twice.
CHARGE_TIMEOUT_SECONDS = 30.0


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card once and return the charge id."""
    # Never log the card or provider error messages, which could echo it back.
    logger.info("event=charge_started amount_cents=%d", amount_cents)
    # Never retry after ProviderTimeout: the provider has no idempotency keys and
    # a timed-out request may still have charged the card, so a retry could charge
    # it twice. Callers must treat the outcome as unknown rather than failed.
    try:
        charge_id = provider.charge(card, amount_cents, timeout=CHARGE_TIMEOUT_SECONDS)
    except ProviderTimeout:
        logger.error(
            "event=charge_timeout outcome=unknown amount_cents=%d", amount_cents
        )
        raise
    except ProviderError:
        logger.warning(
            "event=charge_rejected outcome=failed amount_cents=%d", amount_cents
        )
        raise
    logger.info(
        "event=charge_succeeded charge_id=%s amount_cents=%d", charge_id, amount_cents
    )
    return charge_id
