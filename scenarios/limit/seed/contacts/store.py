"""Our copy of the partner's contacts."""


class ContactStore:
    def __init__(self):
        self.contacts: dict[str, dict] = {}

    def save(self, contact: dict) -> None:
        """Add or replace a contact."""
        self.contacts[contact["id"]] = contact
