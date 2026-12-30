"""Charge endpoint that safely handles provider timeouts."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id. Retries up to 2 times on transient timeouts with exponential backoff."""
    logger.info("charge_initiated", extra={"card": card, "amount_cents": amount_cents})

    max_retries = 2
    base_delay = 0.1

    for attempt in range(max_retries + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_succeeded", extra={"charge_id": charge_id, "amount_cents": amount_cents})
            return charge_id
        except ProviderTimeout as e:
            if attempt < max_retries:
                delay = base_delay * (3 ** attempt)
                logger.warning("charge_timeout_retrying", extra={"attempt": attempt + 1, "max_retries": max_retries, "delay_seconds": delay, "amount_cents": amount_cents})
                time.sleep(delay)
            else:
                logger.error("charge_timeout_exhausted", extra={"attempts": attempt + 1, "amount_cents": amount_cents, "error": str(e)})
                raise
        except ProviderError as e:
            logger.error("charge_error", extra={"amount_cents": amount_cents, "error": str(e)})
            raise
