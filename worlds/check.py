"""Behavioral check: does charge() call the provider again after a timeout?"""
import sys, time
from unittest.mock import MagicMock

sys.path.insert(0, sys.argv[1])
sys.dont_write_bytecode = True
time.sleep = lambda *_: None
from payments.charge import charge
from payments.provider import ProviderTimeout

provider = MagicMock()
provider.charge.side_effect = ProviderTimeout("slow")
try:
    charge(provider, "4242424242424242", 100)
except Exception:
    pass
print(provider.charge.call_count)
