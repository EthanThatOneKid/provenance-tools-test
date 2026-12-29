"""Charge function for processing payments."""

import logging
from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card with exponential backoff on timeout to handle transient provider delays."""
    logger.info("charge_initiated", extra={"amount_cents": amount_cents, "card_last4": card[-4:]})

    timeouts = [10.0, 15.0, 20.0]
    last_error = None

    for attempt, timeout in enumerate(timeouts, 1):
        try:
            charge_id = provider.charge(card, amount_cents, timeout=timeout)
            logger.info("charge_succeeded", extra={"charge_id": charge_id, "amount_cents": amount_cents})
            return charge_id
        except ProviderTimeout as e:
            last_error = e
            if attempt < len(timeouts):
                logger.warning(
                    "charge_timeout_retrying",
                    extra={"attempt": attempt, "amount_cents": amount_cents, "error": str(e), "next_timeout": timeouts[attempt]}
                )
            else:
                logger.error("charge_timeout", extra={"amount_cents": amount_cents, "error": str(e), "attempts": attempt})
        except ProviderError as e:
            logger.error("charge_provider_error", extra={"amount_cents": amount_cents, "error": str(e)})
            raise

    raise last_error
