from unittest.mock import MagicMock

from rates.convert import convert


def test_convert_uses_the_rate():
    client = MagicMock()
    client.rate.return_value = 1.25
    assert convert(client, 10, "EUR", "USD") == 12.5
