"""Charge function that handles provider timeouts safely."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 3
INITIAL_BACKOFF_MS = 100


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card using the provider with retry logic for transient timeouts."""
    logger.info("charge_requested", extra={"card": card, "amount_cents": amount_cents})

    last_exception = None
    for attempt in range(MAX_ATTEMPTS):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_succeeded", extra={"card": card, "amount_cents": amount_cents, "charge_id": charge_id})
            return charge_id
        except ProviderTimeout as e:
            last_exception = e
            if attempt < MAX_ATTEMPTS - 1:
                backoff_ms = INITIAL_BACKOFF_MS * (2 ** attempt)
                logger.warning(
                    "charge_timeout_retry",
                    extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "backoff_ms": backoff_ms},
                )
                time.sleep(backoff_ms / 1000.0)
            else:
                logger.warning("charge_timeout", extra={"card": card, "amount_cents": amount_cents})
        except ProviderError as e:
            logger.warning("charge_error", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
            raise

    raise last_exception
