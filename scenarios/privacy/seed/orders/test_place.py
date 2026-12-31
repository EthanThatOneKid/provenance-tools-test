from unittest.mock import MagicMock

import pytest

from orders.gateway import GatewayError
from orders.models import Order
from orders.place import place_order

ORDER = Order("o_1", "c_1", "sam@example.com", 1000)


def test_place_order_returns_the_reference():
    gateway = MagicMock()
    gateway.submit.return_value = "w_1"
    assert place_order(gateway, ORDER) == "w_1"


def test_a_refused_order_is_raised():
    gateway = MagicMock()
    gateway.submit.side_effect = GatewayError("out of stock")
    with pytest.raises(GatewayError):
        place_order(gateway, ORDER)
