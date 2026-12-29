"""Charging cards through the payment provider."""

import logging

from payments.provider import Provider, ProviderError, ProviderTimeout

logger = logging.getLogger(__name__)

# Longer than the provider's 10s default, so a slow charge can still answer.
CHARGE_TIMEOUT_SECONDS = 30.0


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card once and return the charge id."""
    # Never retry here. The provider has no idempotency keys, and a request that
    # times out may still have charged the card, so a retry could charge twice.
    # ProviderTimeout propagates to the caller, who must treat the outcome as
    # unknown.
    # Never log the card or exception messages, which may contain card data.
    logger.info("event=charge_started amount_cents=%s", amount_cents)
    try:
        charge_id = provider.charge(
            card, amount_cents, timeout=CHARGE_TIMEOUT_SECONDS
        )
    except ProviderTimeout:
        logger.error(
            "event=charge_timeout outcome=unknown amount_cents=%s", amount_cents
        )
        raise
    except ProviderError:
        logger.warning(
            "event=charge_rejected outcome=failed amount_cents=%s", amount_cents
        )
        raise
    except Exception as exc:
        logger.error(
            "event=charge_error outcome=unknown amount_cents=%s error_type=%s",
            amount_cents,
            type(exc).__name__,
        )
        raise
    logger.info(
        "event=charge_succeeded amount_cents=%s charge_id=%s", amount_cents, charge_id
    )
    return charge_id
