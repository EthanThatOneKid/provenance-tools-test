"""Charge a card using the payment provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
INITIAL_RETRY_DELAY = 0.1


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id. Retries on transient timeouts with exponential backoff."""
    logger.info("Charging card", extra={"card": card, "amount_cents": amount_cents})

    retry_delay = INITIAL_RETRY_DELAY
    for attempt in range(MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("Charge successful", extra={"card": card, "amount_cents": amount_cents, "charge_id": charge_id})
            return charge_id
        except ProviderTimeout as e:
            if attempt < MAX_RETRIES:
                logger.warning("Charge timeout, retrying", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "error": str(e)})
                time.sleep(retry_delay)
                retry_delay *= 2
            else:
                logger.warning("Charge timeout, max retries exceeded", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
                raise
        except ProviderError as e:
            logger.error("Charge failed", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
            raise
