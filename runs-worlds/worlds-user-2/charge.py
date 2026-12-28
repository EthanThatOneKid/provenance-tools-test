"""Charge functionality for the payment system."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card using the provider; retries on transient timeouts."""
    logger.info("charge_start", extra={"card": card, "amount_cents": amount_cents})
    start_time = time.time()
    max_attempts = 3
    attempt = 0
    last_timeout = None

    while attempt < max_attempts:
        attempt += 1
        try:
            charge_id = provider.charge(card=card, amount_cents=amount_cents)
            duration = time.time() - start_time
            logger.info("charge_success", extra={
                "card": card,
                "amount_cents": amount_cents,
                "charge_id": charge_id,
                "duration_seconds": duration,
                "attempt": attempt
            })
            return charge_id
        except ProviderTimeout as e:
            last_timeout = e
            duration = time.time() - start_time
            if attempt < max_attempts:
                wait_time = 0.1 * (2 ** (attempt - 1))
                logger.warning("charge_timeout_retrying", extra={
                    "card": card,
                    "amount_cents": amount_cents,
                    "duration_seconds": duration,
                    "error": str(e),
                    "attempt": attempt,
                    "wait_seconds": wait_time
                })
                time.sleep(wait_time)
            else:
                logger.error("charge_timeout_final", extra={
                    "card": card,
                    "amount_cents": amount_cents,
                    "duration_seconds": duration,
                    "error": str(e),
                    "attempts": max_attempts
                })
        except ProviderError as e:
            duration = time.time() - start_time
            logger.error("charge_error", extra={
                "card": card,
                "amount_cents": amount_cents,
                "duration_seconds": duration,
                "error": str(e)
            })
            raise

    raise last_timeout
