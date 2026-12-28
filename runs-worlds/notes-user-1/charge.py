"""Charge a card via a payment provider."""

import logging
import uuid
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int, max_retries: int = 3, retry_delay: float = 1.0) -> str:
    """Charge a card and return the charge id. Retry on timeout with exponential backoff using idempotency keys."""
    logger.info("charge_start", extra={"card": card, "amount_cents": amount_cents})
    idempotency_key = str(uuid.uuid4())

    for attempt in range(max_retries):
        try:
            charge_id = provider.charge(card, amount_cents, idempotency_key=idempotency_key)
            logger.info("charge_success", extra={"card": card, "amount_cents": amount_cents, "charge_id": charge_id})
            return charge_id
        except ProviderTimeout as e:
            if attempt < max_retries - 1:
                logger.warning("charge_timeout_retrying", extra={"card": card, "amount_cents": amount_cents, "error": str(e), "attempt": attempt + 1})
                time.sleep(retry_delay * (2 ** attempt))
            else:
                logger.warning("charge_timeout", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
                raise
        except ProviderError as e:
            logger.error("charge_provider_error", extra={"card": card, "amount_cents": amount_cents, "error": str(e)})
            raise
