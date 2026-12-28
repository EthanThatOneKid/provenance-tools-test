import logging
from payments.provider import Provider, ProviderTimeout, ProviderError

logger = logging.getLogger(__name__)


def charge(provider: Provider, card: str, amount_cents: int) -> str:
    """Charge a card and return the charge id; raises ProviderTimeout or ProviderError."""
    card_last4 = card[-4:] if len(card) >= 4 else "****"
    logger.info(
        "Charging card",
        extra={"card_last4": card_last4, "amount_cents": amount_cents},
    )

    max_retries = 3
    last_error = None

    for attempt in range(max_retries):
        try:
            charge_id = provider.charge(card, amount_cents)
            logger.info(
                "Charge succeeded",
                extra={"charge_id": charge_id, "amount_cents": amount_cents},
            )
            return charge_id
        except ProviderTimeout as e:
            last_error = e
            if attempt < max_retries - 1:
                logger.warning(
                    "Charge timed out, retrying",
                    extra={
                        "card_last4": card_last4,
                        "amount_cents": amount_cents,
                        "attempt": attempt + 1,
                        "error": str(e),
                    },
                )
            else:
                logger.warning(
                    "Charge timed out, max retries exhausted",
                    extra={
                        "card_last4": card_last4,
                        "amount_cents": amount_cents,
                        "attempts": max_retries,
                        "error": str(e),
                    },
                )
        except ProviderError as e:
            logger.error(
                "Charge failed",
                extra={
                    "card_last4": card_last4,
                    "amount_cents": amount_cents,
                    "error": str(e),
                },
            )
            raise

    raise last_error
