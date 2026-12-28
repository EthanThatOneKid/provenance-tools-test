"""Process charges through the payment provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
INITIAL_BACKOFF = 0.1


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge ID, retrying on transient timeouts."""
    logger.info("charge_start", extra={"amount_cents": amount_cents})

    for attempt in range(MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_success", extra={"amount_cents": amount_cents, "charge_id": charge_id})
            return charge_id
        except ProviderTimeout as e:
            if attempt < MAX_RETRIES:
                backoff = INITIAL_BACKOFF * (2 ** attempt)
                logger.warning("charge_timeout_retry", extra={"amount_cents": amount_cents, "attempt": attempt + 1, "backoff_seconds": backoff, "error": str(e)})
                time.sleep(backoff)
            else:
                logger.warning("charge_timeout_failed", extra={"amount_cents": amount_cents, "error": str(e)})
                raise
        except ProviderError as e:
            logger.warning("charge_error", extra={"amount_cents": amount_cents, "error": str(e)})
            raise
