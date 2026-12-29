"""Charge a card using the payment provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
INITIAL_DELAY_MS = 100
BACKOFF_FACTOR = 2.0


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id."""
    logger.info("charge_requested", extra={"amount_cents": amount_cents})

    delay_ms = INITIAL_DELAY_MS
    last_exception = None

    for attempt in range(MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card=card, amount_cents=amount_cents)
            logger.info("charge_succeeded", extra={"charge_id": charge_id, "amount_cents": amount_cents})
            return charge_id
        except ProviderTimeout as e:
            last_exception = e
            if attempt < MAX_RETRIES:
                logger.warning("charge_timeout_retrying", extra={"amount_cents": amount_cents, "attempt": attempt + 1, "max_retries": MAX_RETRIES})
                time.sleep(delay_ms / 1000.0)
                delay_ms = int(delay_ms * BACKOFF_FACTOR)
            else:
                logger.error("charge_timeout_exhausted", extra={"amount_cents": amount_cents, "attempts": MAX_RETRIES + 1})

    raise last_exception
