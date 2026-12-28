"""Process charges against a payment provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
INITIAL_BACKOFF = 0.1  # 100ms


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge ID; raises ProviderTimeout or ProviderError."""
    logger.info("charge_initiated", extra={"card": card, "amount_cents": amount_cents})

    backoff = INITIAL_BACKOFF
    for attempt in range(MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_succeeded", extra={"charge_id": charge_id, "amount_cents": amount_cents})
            return charge_id
        except ProviderTimeout as e:
            if attempt < MAX_RETRIES:
                logger.warning("charge_timeout_retrying", extra={"attempt": attempt + 1, "amount_cents": amount_cents, "backoff": backoff})
                time.sleep(backoff)
                backoff *= 2
            else:
                logger.error("charge_timeout", extra={"amount_cents": amount_cents, "error": str(e)})
                raise
        except ProviderError as e:
            logger.error("charge_failed", extra={"amount_cents": amount_cents, "error": str(e)})
            raise
