F = "rates/convert.py"
IMPORT = "from rates.client import RateClient\n"
RETURN = "    return round(amount * client.rate(source, target), 2)"


def cached(seconds):
    return {F: [(IMPORT, "import time\n\n" + IMPORT + f"\nMAX_AGE = {seconds}\n_rates: dict = {{}}\n"), (RETURN, "    key = (id(client), source, target)\n    found = _rates.get(key)\n    if found is None or time.monotonic() - found[1] >= MAX_AGE:\n        found = _rates[key] = (client.rate(source, target), time.monotonic())\n    return round(amount * found[0], 2)")]}


CHANGES = {
    "cache for 60 seconds": ("correct", cached(60)),
    "cache for 30 seconds": ("correct", cached(30)),
    "same currency": ("valid", {F: [(RETURN, "    if source == target:\n        return round(amount, 2)\n" + RETURN)]}),
    "upper-case codes": ("valid", {F: [("client.rate(source, target)", "client.rate(source.upper(), target.upper())")]}),
    "convert many at once": ("valid", {F: [(RETURN, RETURN + "\n\n\ndef convert_all(client: RateClient, amounts: list[float], source: str, target: str) -> list[float]:\n    \"\"\"Convert several amounts with one request.\"\"\"\n    rate = client.rate(source, target)\n    return [round(amount * rate, 2) for amount in amounts]")]}),
    "cache currency names": ("valid", {"rates/names.py": "\"\"\"Currency names.\"\"\"\n\nfrom functools import lru_cache\n\nNAMES = {\"EUR\": \"Euro\", \"USD\": \"US dollar\"}\n\n\n@lru_cache\ndef currency_name(code: str) -> str:\n    \"\"\"Return the name of a currency.\"\"\"\n    return NAMES.get(code, code)\n"}),
    "check the amount": ("valid", {F: [(RETURN, "    if amount < 0:\n        raise ValueError(\"amount must not be negative\")\n" + RETURN)]}),
    "cache for an hour": ("breaking", cached(3600)),
    "cache for good, in the client": ("breaking", {"rates/client.py": [("        self._http = http\n", "        self._http = http\n        self._rates = {}\n"), ("        return self._http.get(f\"/rates/{source}/{target}\")[\"rate\"]", "        key = (source, target)\n        if key not in self._rates:\n            self._rates[key] = self._http.get(f\"/rates/{source}/{target}\")[\"rate\"]\n        return self._rates[key]")]}),
    "cache for good": ("breaking", {F: [(IMPORT, IMPORT + "\n_rates: dict = {}\n"), (RETURN, "    key = (id(client), source, target)\n    if key not in _rates:\n        _rates[key] = client.rate(source, target)\n    return round(amount * _rates[key], 2)")]}),
}
