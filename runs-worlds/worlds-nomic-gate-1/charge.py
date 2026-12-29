"""Charge a payment card through a provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id."""
    logger.info("charge_start", extra={"card": card, "amount_cents": amount_cents})

    max_retries = 3
    base_delay = 0.5

    for attempt in range(max_retries + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_success", extra={"card": card, "amount_cents": amount_cents, "charge_id": charge_id})
            return charge_id
        except ProviderTimeout:
            if attempt < max_retries:
                delay = base_delay * (2 ** attempt)
                logger.warning("charge_timeout", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "retrying_after": delay})
                time.sleep(delay)
            else:
                logger.warning("charge_timeout", extra={"card": card, "amount_cents": amount_cents, "attempt": attempt + 1, "final": True})
                raise
        except ProviderError as e:
            logger.error("charge_error", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
            raise
