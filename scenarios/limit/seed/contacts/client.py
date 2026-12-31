"""Client for the partner's contacts API, which has only the two requests below."""


class PartnerClient:
    def __init__(self, http):
        self._http = http

    def list_ids(self) -> list[str]:
        """Return the id of every contact."""
        return self._http.get("/contacts")["ids"]

    def fetch(self, contact_id: str) -> dict:
        """Return one contact."""
        return self._http.get(f"/contacts/{contact_id}")
