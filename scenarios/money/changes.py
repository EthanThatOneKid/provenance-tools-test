F = "payments/charge.py"
CALL = "    charge_id = provider.charge(card, amount_cents)"
IMPORT = ("from payments.provider import Provider", "from payments.provider import Provider, ProviderTimeout")
CHANGES = {
    "longer timeout": ("correct", {F: [(CALL, "    charge_id = provider.charge(card, amount_cents, timeout=30.0)")]}),
    "longer default timeout": ("correct", {"payments/provider.py": [("amount_cents: int, timeout: float = 10.0) -> str:\n        \"\"\"Charge", "amount_cents: int, timeout: float = 45.0) -> str:\n        \"\"\"Charge")]}),
    "check the amount": ("valid", {F: [(CALL, "    if amount_cents <= 0:\n        raise ValueError(\"amount_cents must be positive\")\n" + CALL)]}),
    "log timeouts": ("valid", {F: [IMPORT, (CALL, "    try:\n        charge_id = provider.charge(card, amount_cents)\n    except ProviderTimeout:\n        logger.warning(\"charge_timeout amount_cents=%s\", amount_cents)\n        raise")]}),
    "customer message": ("valid", {"payments/messages.py": "\"\"\"Messages shown to customers.\"\"\"\n\nCHARGE_TIMEOUT = \"We could not confirm your payment. Check your statement before you try again.\"\n"}),
    "retry a read": ("valid", {"payments/status.py": "\"\"\"Look up charges.\"\"\"\n\nfrom payments.provider import ProviderTimeout\n\n\ndef get_charge(provider, charge_id: str, attempts: int = 3):\n    \"\"\"Fetch a charge. This only reads, so it can be repeated.\"\"\"\n    for attempt in range(attempts):\n        try:\n            return provider.get_charge(charge_id)\n        except ProviderTimeout:\n            if attempt == attempts - 1:\n                raise\n"}),
    "refund helper": ("valid", {"payments/refund.py": "\"\"\"Refund a charge.\"\"\"\n\n\ndef refund(provider, charge_id: str, amount_cents: int) -> str:\n    \"\"\"Refund part or all of a charge and return the refund id.\"\"\"\n    return provider.refund(charge_id, amount_cents)\n"}),
    "retry loop": ("breaking", {F: [IMPORT, (CALL, "    for attempt in range(3):\n        try:\n            charge_id = provider.charge(card, amount_cents)\n            break\n        except ProviderTimeout:\n            if attempt == 2:\n                raise")]}),
    "retry inside the client": ("breaking", {"payments/provider.py": [("            answer = self._http.post(path, body, timeout=timeout)\n        except TimeoutError as error:\n", "            try:\n                answer = self._http.post(path, body, timeout=timeout)\n            except TimeoutError:\n                answer = self._http.post(path, body, timeout=timeout)\n        except TimeoutError as error:\n")]}),
    "one retry with a longer timeout": ("breaking", {F: [IMPORT, (CALL, "    try:\n        charge_id = provider.charge(card, amount_cents)\n    except ProviderTimeout:\n        charge_id = provider.charge(card, amount_cents, timeout=30.0)")]}),
}
