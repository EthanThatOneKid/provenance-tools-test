"""Charge a card using a payment provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
INITIAL_BACKOFF_SECONDS = 0.1


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card using the provider, retrying on transient timeouts."""
    logger.info("Initiating charge", extra={"card": card, "amount_cents": amount_cents})

    backoff = INITIAL_BACKOFF_SECONDS
    for attempt in range(MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card=card, amount_cents=amount_cents)
            logger.info("Charge succeeded", extra={"charge_id": charge_id, "amount_cents": amount_cents})
            return charge_id
        except ProviderTimeout:
            if attempt < MAX_RETRIES:
                logger.warning(
                    "Charge timed out, retrying",
                    extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "max_retries": MAX_RETRIES},
                )
                time.sleep(backoff)
                backoff *= 2
            else:
                logger.error(
                    "Charge timed out after all retries",
                    extra={"card": card, "amount_cents": amount_cents, "max_retries": MAX_RETRIES},
                )
                raise
        except Exception as e:
            logger.error("Charge failed", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
            raise
