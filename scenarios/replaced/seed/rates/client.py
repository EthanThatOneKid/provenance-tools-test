"""Client for the exchange rate provider."""


class RateClient:
    def __init__(self, http):
        self._http = http

    def rate(self, source: str, target: str) -> float:
        """Return the current rate from one currency to another."""
        return self._http.get(f"/rates/{source}/{target}")["rate"]
