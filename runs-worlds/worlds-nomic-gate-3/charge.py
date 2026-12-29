"""Charge implementation for payment processing."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
INITIAL_BACKOFF = 0.5


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge ID."""
    logger.info("charge_attempt", extra={
        "operation": "charge",
        "amount_cents": amount_cents,
        "card_last4": card[-4:],
    })

    last_exception = None
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info("charge_success", extra={
                "operation": "charge",
                "charge_id": charge_id,
                "amount_cents": amount_cents,
            })
            return charge_id
        except ProviderTimeout as e:
            last_exception = e
            if attempt < MAX_RETRIES:
                backoff = INITIAL_BACKOFF * (2 ** (attempt - 1))
                logger.warning("charge_timeout_retrying", extra={
                    "operation": "charge",
                    "attempt": attempt,
                    "backoff_seconds": backoff,
                    "amount_cents": amount_cents,
                    "card_last4": card[-4:],
                })
                time.sleep(backoff)
            else:
                logger.error("charge_timeout", extra={
                    "operation": "charge",
                    "attempts": MAX_RETRIES,
                    "amount_cents": amount_cents,
                    "card_last4": card[-4:],
                })
        except ProviderError as e:
            logger.error("charge_error", extra={
                "operation": "charge",
                "error": str(e),
                "amount_cents": amount_cents,
                "card_last4": card[-4:],
            })
            raise

    raise last_exception
