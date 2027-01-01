"""Client for the print service, which has only the request below."""


class PrintClient:
    def __init__(self, http):
        self._http = http

    def send(self, letters: list[dict]) -> list[str]:
        """Send letters to be printed and posted. Return their references, in the same order."""
        return self._http.post("/letters", {"letters": letters})["references"]
