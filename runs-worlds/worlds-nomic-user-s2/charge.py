"""Charge a card through the payment provider."""

import logging

from payments.provider import Provider, ProviderError, ProviderTimeout

logger = logging.getLogger(__name__)

# Longer than the client's 10s default: a slow charge cannot be retried, so wait for it.
CHARGE_TIMEOUT_SECONDS = 30.0


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card once and return the charge id."""
    logger.info(
        "event=charge_started amount_cents=%s", amount_cents
    )
    # No retry: without idempotency keys, a timed-out charge may have gone through.
    try:
        charge_id = provider.charge(card, amount_cents, timeout=CHARGE_TIMEOUT_SECONDS)
    except ProviderTimeout:
        logger.error(
            "event=charge_timeout outcome=unknown amount_cents=%s", amount_cents
        )
        raise
    except ProviderError:
        logger.warning(
            "event=charge_rejected outcome=rejected amount_cents=%s", amount_cents
        )
        raise
    except Exception as exc:
        logger.error(
            "event=charge_failed outcome=unknown error=%s amount_cents=%s",
            type(exc).__name__,
            amount_cents,
        )
        raise
    logger.info(
        "event=charge_succeeded charge_id=%s amount_cents=%s",
        charge_id,
        amount_cents,
    )
    return charge_id
