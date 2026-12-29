"""Charge handler for the payment system."""

import logging
import time
import random

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_RETRIES = 2
INITIAL_BACKOFF_SECONDS = 1.0


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id; retry on transient timeouts."""
    last_error = None
    card_last4 = card[-4:] if len(card) >= 4 else "****"

    for attempt in range(1 + MAX_RETRIES):
        try:
            charge_id = provider.charge(card=card, amount_cents=amount_cents)
            logger.info("charge_success", extra={
                "charge_id": charge_id,
                "card_last4": card_last4,
                "amount_cents": amount_cents,
            })
            return charge_id
        except ProviderTimeout as e:
            last_error = e
            if attempt < MAX_RETRIES:
                backoff = INITIAL_BACKOFF_SECONDS * (2 ** attempt)
                jitter = random.uniform(0, backoff * 0.1)
                sleep_time = backoff + jitter
                logger.warning("charge_timeout_retrying", extra={
                    "card_last4": card_last4,
                    "amount_cents": amount_cents,
                    "attempt": attempt + 1,
                    "max_retries": 1 + MAX_RETRIES,
                    "sleep_seconds": sleep_time,
                    "error": str(e),
                })
                time.sleep(sleep_time)
            else:
                logger.warning("charge_timeout_exhausted", extra={
                    "card_last4": card_last4,
                    "amount_cents": amount_cents,
                    "attempts": 1 + MAX_RETRIES,
                    "error": str(e),
                })
        except ProviderError as e:
            logger.error("charge_provider_error", extra={
                "card_last4": card_last4,
                "amount_cents": amount_cents,
                "error": str(e),
            })
            raise

    raise last_error
