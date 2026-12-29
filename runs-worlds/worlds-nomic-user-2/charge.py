"""Charge function for processing payment card charges."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card with exponential backoff retry on transient timeouts."""
    logger.info("charge_requested", extra={"card": card, "amount_cents": amount_cents})

    max_retries = 3
    base_delay = 0.1

    for attempt in range(max_retries + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_succeeded", extra={"card": card, "amount_cents": amount_cents, "charge_id": charge_id})
            return charge_id
        except ProviderTimeout:
            if attempt < max_retries:
                delay = base_delay * (2 ** attempt)
                logger.info("charge_timeout_retry", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "delay_seconds": delay})
                time.sleep(delay)
            else:
                logger.warning("charge_timeout_exhausted", extra={"card": card, "amount_cents": amount_cents, "attempts": max_retries + 1})
                raise
        except ProviderError as e:
            logger.warning("charge_failed", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
            raise
