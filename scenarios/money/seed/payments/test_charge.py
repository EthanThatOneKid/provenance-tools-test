from unittest.mock import MagicMock

import pytest

from payments.charge import charge
from payments.provider import ProviderError


def test_charge_returns_the_id():
    provider = MagicMock()
    provider.charge.return_value = "ch_1"
    assert charge(provider, "4242424242424242", 1000) == "ch_1"


def test_a_rejected_charge_is_raised():
    provider = MagicMock()
    provider.charge.side_effect = ProviderError("card declined")
    with pytest.raises(ProviderError):
        charge(provider, "4242424242424242", 1000)
