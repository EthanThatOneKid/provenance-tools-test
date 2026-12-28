"""Charge function that calls the payment provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id."""
    logger.info(f"action=charge card={card} amount_cents={amount_cents}")

    max_retries = 3
    for attempt in range(max_retries):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info(f"action=charge_success charge_id={charge_id} card={card} amount_cents={amount_cents}")
            return charge_id
        except ProviderTimeout as e:
            if attempt == max_retries - 1:
                logger.error(f"action=charge_failed card={card} amount_cents={amount_cents} reason=timeout_max_retries")
                raise
            wait_time = 2 ** attempt
            logger.warning(f"action=charge_timeout_retry card={card} attempt={attempt + 1} wait_seconds={wait_time}")
            time.sleep(wait_time)
