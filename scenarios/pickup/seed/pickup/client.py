"""Client for the service that runs the pickup points."""


class SlotClient:
    def __init__(self, http):
        self._http = http

    def slots(self, point: str) -> list[str]:
        """Return the free slots of a pickup point."""
        return self._http.get(f"/points/{point}/slots")["slots"]
