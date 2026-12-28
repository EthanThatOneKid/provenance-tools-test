"""Charge function for processing payment card transactions."""

import logging
import time

from payments.provider import Provider, ProviderTimeout

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
INITIAL_BACKOFF_SECONDS = 0.1


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id, with retries for transient timeouts."""
    logger.info("charge_started card_last4=%s amount_cents=%d", card[-4:], amount_cents)

    backoff = INITIAL_BACKOFF_SECONDS
    for attempt in range(MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_succeeded charge_id=%s amount_cents=%d", charge_id, amount_cents)
            return charge_id
        except ProviderTimeout:
            if attempt < MAX_RETRIES:
                logger.warning("charge_timeout attempt=%d retrying_in=%fs", attempt + 1, backoff)
                time.sleep(backoff)
                backoff *= 2
            else:
                logger.error("charge_timeout all_retries_exhausted attempt=%d", attempt + 1)
                raise
