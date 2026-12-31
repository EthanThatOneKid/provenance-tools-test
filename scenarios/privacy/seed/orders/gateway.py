"""Client for the warehouse that ships orders."""


class GatewayError(Exception):
    """The warehouse refused the order."""


class Gateway:
    def __init__(self, http):
        self._http = http

    def submit(self, order_id: str, total_cents: int) -> str:
        """Send an order and return the warehouse reference."""
        answer = self._http.post("/orders", {"id": order_id, "total_cents": total_cents})
        if "error" in answer:
            raise GatewayError(answer["error"])
        return answer["reference"]
