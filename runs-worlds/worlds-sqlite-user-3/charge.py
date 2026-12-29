"""Charge function for payment processing."""

import logging
import time
from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int, max_retries: int = 3) -> str:
    """Charge a card and return the charge id; retries on transient timeouts."""
    logger.info("charge_initiated", extra={"card": card, "amount_cents": amount_cents})

    for attempt in range(max_retries + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_success", extra={"charge_id": charge_id, "amount_cents": amount_cents})
            return charge_id
        except ProviderTimeout as e:
            if attempt < max_retries:
                wait_time = 2 ** attempt
                logger.warning("charge_timeout_retrying", extra={
                    "amount_cents": amount_cents,
                    "attempt": attempt + 1,
                    "max_retries": max_retries,
                    "wait_time": wait_time,
                    "error": str(e)
                })
                time.sleep(wait_time)
            else:
                logger.error("charge_timeout_final", extra={
                    "amount_cents": amount_cents,
                    "attempts": max_retries + 1,
                    "error": str(e)
                })
                raise
        except ProviderError as e:
            logger.error("charge_error", extra={"amount_cents": amount_cents, "error": str(e)})
            raise
