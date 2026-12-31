"""Copy contacts from the partner."""

from contacts.client import PartnerClient
from contacts.store import ContactStore


def sync_contacts(client: PartnerClient, store: ContactStore) -> None:
    """Bring our copy of the contacts up to date."""
    for contact_id in client.list_ids():
        store.save(client.fetch(contact_id))
