"""Charge a card via the payment provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout

logger = logging.getLogger(__name__)

MAX_RETRIES = 3


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id; may raise ProviderTimeout or ProviderError."""
    logger.info("charge_initiated", extra={"card": card, "amount_cents": amount_cents})

    attempt = 0
    while attempt <= MAX_RETRIES:
        try:
            charge_id = provider.charge(card=card, amount_cents=amount_cents)
            logger.info("charge_succeeded", extra={"card": card, "amount_cents": amount_cents, "charge_id": charge_id})
            return charge_id
        except ProviderTimeout:
            if attempt < MAX_RETRIES:
                wait_time = 2 ** attempt
                logger.warning("charge_timeout", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "retrying_in_seconds": wait_time})
                time.sleep(wait_time)
                attempt += 1
            else:
                logger.warning("charge_timeout", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "max_retries_exceeded": True})
                raise
        except Exception:
            logger.exception("charge_failed", extra={"card": card, "amount_cents": amount_cents})
            raise
