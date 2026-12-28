"""Charge a card using a payment provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
RETRY_DELAY = 0.5


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id."""
    logger.info("charging card", extra={"card": card, "amount_cents": amount_cents})

    last_error = None
    for attempt in range(MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge succeeded", extra={"charge_id": charge_id, "card": card, "amount_cents": amount_cents})
            return charge_id
        except ProviderTimeout as e:
            last_error = e
            if attempt < MAX_RETRIES:
                delay = RETRY_DELAY * (2 ** attempt)
                logger.warning("charge timed out, retrying", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "delay": delay, "error": str(e)})
                time.sleep(delay)
            else:
                logger.warning("charge timed out after all retries", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
        except Exception as e:
            logger.error("charge failed", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
            raise

    raise last_error
