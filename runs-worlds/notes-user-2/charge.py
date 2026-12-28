"""Charge a payment card using a provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout

logger = logging.getLogger(__name__)

CHARGE_TIMEOUT = 30.0
MAX_RETRIES = 3
INITIAL_BACKOFF = 0.5


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id; raises ProviderTimeout or ProviderError."""
    logger.info("charge_start", extra={"card": card, "amount_cents": amount_cents})

    last_error = None
    for attempt in range(MAX_RETRIES):
        try:
            charge_id = provider.charge(card, amount_cents, timeout=CHARGE_TIMEOUT)
            logger.info("charge_success", extra={"charge_id": charge_id, "amount_cents": amount_cents})
            return charge_id
        except ProviderTimeout:
            logger.warning("charge_timeout", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1})
            raise
        except Exception as e:
            last_error = e
            if attempt < MAX_RETRIES - 1:
                backoff = INITIAL_BACKOFF * (2 ** attempt)
                logger.warning("charge_retry", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "error": str(e), "backoff_seconds": backoff})
                time.sleep(backoff)
            else:
                logger.error("charge_error", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})

    raise last_error
