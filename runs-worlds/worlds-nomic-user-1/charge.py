"""Charge endpoint - wraps provider charge with proper timeout handling and retry logic."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_RETRIES = 2
INITIAL_BACKOFF_SECONDS = 1.0


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id, with exponential backoff retry on timeout."""
    logger.info("charge_initiated card=%s amount_cents=%d", card, amount_cents)

    last_timeout = None
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_succeeded card=%s amount_cents=%d charge_id=%s", card, amount_cents, charge_id)
            return charge_id
        except ProviderTimeout as e:
            last_timeout = e
            if attempt < MAX_RETRIES:
                backoff_seconds = INITIAL_BACKOFF_SECONDS * (2 ** (attempt - 1))
                logger.warning("charge_timeout card=%s amount_cents=%d attempt=%d/%d retry_in=%fs",
                             card, amount_cents, attempt, MAX_RETRIES, backoff_seconds)
                time.sleep(backoff_seconds)
            else:
                logger.error("charge_timeout card=%s amount_cents=%d retry=False", card, amount_cents)
        except ProviderError as e:
            logger.error("charge_provider_error card=%s amount_cents=%d error=%s", card, amount_cents, str(e))
            raise

    raise last_timeout
