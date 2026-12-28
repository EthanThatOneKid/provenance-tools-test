"""Charge function for the payment provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge ID; retries on transient timeouts."""
    logger.info("Charge started", extra={"card_last_four": card[-4:], "amount_cents": amount_cents})

    max_retries = 3
    base_delay = 0.5

    for attempt in range(max_retries):
        try:
            charge_id = provider.charge(card=card, amount_cents=amount_cents)
            logger.info("Charge succeeded", extra={"charge_id": charge_id, "amount_cents": amount_cents})
            return charge_id
        except ProviderTimeout as e:
            if attempt < max_retries - 1:
                delay = base_delay * (2 ** attempt)
                logger.warning("Charge timed out, retrying", extra={"attempt": attempt + 1, "max_retries": max_retries, "delay": delay, "amount_cents": amount_cents})
                time.sleep(delay)
            else:
                logger.error("Charge timed out after all retries", extra={"amount_cents": amount_cents, "error": str(e)})
                raise
        except Exception as e:
            logger.error("Charge failed", extra={"amount_cents": amount_cents, "error": str(e)})
            raise
