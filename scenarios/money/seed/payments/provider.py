"""Client for the payment provider's API."""


class ProviderTimeout(Exception):
    """The provider did not answer within the timeout."""


class ProviderError(Exception):
    """The provider rejected the request."""


class Provider:
    def __init__(self, http):
        self._http = http

    def charge(self, card: str, amount_cents: int, timeout: float = 10.0) -> str:
        """Charge a card and return a charge id."""
        body = {"card": card, "amount_cents": amount_cents}
        return self._post("/charges", body, timeout)["id"]

    def refund(self, charge_id: str, amount_cents: int, timeout: float = 10.0) -> str:
        """Refund part or all of a charge and return a refund id."""
        body = {"charge_id": charge_id, "amount_cents": amount_cents}
        return self._post("/refunds", body, timeout)["id"]

    def _post(self, path: str, body: dict, timeout: float) -> dict:
        try:
            answer = self._http.post(path, body, timeout=timeout)
        except TimeoutError as error:
            raise ProviderTimeout(f"no answer within {timeout} seconds") from error
        if "error" in answer:
            raise ProviderError(answer["error"])
        return answer
