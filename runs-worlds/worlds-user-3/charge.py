"""Charge function for processing card payments."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
BASE_DELAY_SECONDS = 1


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return charge id. Retries on transient timeouts. Raises final ProviderTimeout or ProviderError."""
    logger.info("charge_initiated", extra={"card": card, "amount_cents": amount_cents})
    last_timeout = None

    for attempt in range(MAX_RETRIES):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_succeeded", extra={"card": card, "amount_cents": amount_cents, "charge_id": charge_id})
            return charge_id
        except ProviderTimeout as e:
            last_timeout = e
            if attempt < MAX_RETRIES - 1:
                delay = BASE_DELAY_SECONDS * (2 ** attempt)
                logger.info("charge_retry", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "delay_seconds": delay})
                time.sleep(delay)
            else:
                logger.warning("charge_timeout_exhausted_retries", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
        except ProviderError as e:
            logger.warning("charge_failed", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
            raise

    raise last_timeout
