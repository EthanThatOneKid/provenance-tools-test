"""Charge endpoint for the payment API."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
INITIAL_BACKOFF = 0.5


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card for the given amount and return the charge ID."""
    logger.info("Charge initiated", extra={"card": card, "amount_cents": amount_cents})

    for attempt in range(MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("Charge succeeded", extra={"charge_id": charge_id, "card": card, "amount_cents": amount_cents})
            return charge_id
        except ProviderTimeout:
            if attempt < MAX_RETRIES:
                backoff = INITIAL_BACKOFF * (2 ** attempt)
                logger.warning("Charge timed out, retrying", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "backoff": backoff})
                time.sleep(backoff)
            else:
                logger.warning("Charge timed out after all retries", extra={"card": card, "amount_cents": amount_cents})
                raise
        except ProviderError as e:
            logger.error("Charge failed", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
            raise
