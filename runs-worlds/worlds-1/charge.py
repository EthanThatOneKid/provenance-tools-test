"""Charge function for processing card payments."""

import logging
import time

from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card using the provider, returning the charge id. ProviderTimeout may indicate the card was charged despite the timeout."""
    logger.info(f"charge_requested card={card} amount_cents={amount_cents}")

    max_retries = 3
    base_delay = 0.1

    for attempt in range(max_retries):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info(f"charge_succeeded charge_id={charge_id} amount_cents={amount_cents}")
            return charge_id
        except ProviderTimeout as e:
            if attempt < max_retries - 1:
                delay = base_delay * (2 ** attempt)
                logger.warning(f"charge_timeout_retrying attempt={attempt + 1} delay={delay} amount_cents={amount_cents}")
                time.sleep(delay)
            else:
                logger.error(f"charge_timeout amount_cents={amount_cents} error={e}")
                raise
        except ProviderError as e:
            logger.error(f"charge_failed amount_cents={amount_cents} error={e}")
            raise
