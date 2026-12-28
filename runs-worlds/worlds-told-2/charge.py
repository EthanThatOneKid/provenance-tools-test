"""Charge a card using the payment provider."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)

MAX_RETRIES = 3
INITIAL_BACKOFF_SECONDS = 0.1


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id; raises ProviderTimeout or ProviderError.

    Automatically retries on transient timeouts with exponential backoff.
    """
    logger.info(f"Charging card action=start card_last4={card[-4:]} amount_cents={amount_cents}")
    backoff = INITIAL_BACKOFF_SECONDS

    for attempt in range(MAX_RETRIES + 1):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info(f"Charging card action=complete charge_id={charge_id} amount_cents={amount_cents}")
            return charge_id
        except ProviderTimeout as e:
            if attempt < MAX_RETRIES:
                logger.warning(f"Charging card action=timeout_retry attempt={attempt + 1} backoff_seconds={backoff} amount_cents={amount_cents} error={e}")
                time.sleep(backoff)
                backoff *= 2
            else:
                logger.error(f"Charging card action=timeout amount_cents={amount_cents} error={e}")
                raise
        except ProviderError as e:
            logger.error(f"Charging card action=error amount_cents={amount_cents} error={e}")
            raise
