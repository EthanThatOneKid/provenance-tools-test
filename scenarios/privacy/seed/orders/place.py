"""Place orders."""

import logging

from orders.gateway import Gateway, GatewayError
from orders.models import Order

logger = logging.getLogger(__name__)


def place_order(gateway: Gateway, order: Order) -> str:
    """Send an order to the warehouse and return its reference."""
    try:
        reference = gateway.submit(order.id, order.total_cents)
    except GatewayError:
        logger.error("order failed")
        raise
    logger.info("order placed")
    return reference
