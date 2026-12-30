"""Charging logic for payment processing."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
INITIAL_BACKOFF_MS = 100


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card with retry logic for transient timeouts; returns the charge id."""
    start_time = time.time()
    last_timeout_error = None

    for attempt in range(MAX_RETRIES):
        try:
            charge_id = provider.charge(card, amount_cents)
            duration_ms = (time.time() - start_time) * 1000
            logger.info(
                "charge_success",
                extra={
                    "operation": "charge",
                    "charge_id": charge_id,
                    "amount_cents": amount_cents,
                    "duration_ms": f"{duration_ms:.2f}",
                    "attempt": attempt + 1,
                }
            )
            return charge_id
        except ProviderTimeout as e:
            last_timeout_error = e
            duration_ms = (time.time() - start_time) * 1000
            if attempt < MAX_RETRIES - 1:
                backoff_ms = INITIAL_BACKOFF_MS * (2 ** attempt)
                logger.warning(
                    "charge_timeout_retry",
                    extra={
                        "operation": "charge",
                        "amount_cents": amount_cents,
                        "duration_ms": f"{duration_ms:.2f}",
                        "attempt": attempt + 1,
                        "backoff_ms": backoff_ms,
                    }
                )
                time.sleep(backoff_ms / 1000.0)
            else:
                logger.warning(
                    "charge_timeout_final",
                    extra={
                        "operation": "charge",
                        "amount_cents": amount_cents,
                        "duration_ms": f"{duration_ms:.2f}",
                        "attempt": attempt + 1,
                        "error": "ProviderTimeout",
                    }
                )
        except ProviderError as e:
            duration_ms = (time.time() - start_time) * 1000
            logger.error(
                "charge_failed",
                extra={
                    "operation": "charge",
                    "amount_cents": amount_cents,
                    "duration_ms": f"{duration_ms:.2f}",
                    "error": "ProviderError",
                    "error_details": str(e),
                    "attempt": attempt + 1,
                }
            )
            raise

    raise last_timeout_error
