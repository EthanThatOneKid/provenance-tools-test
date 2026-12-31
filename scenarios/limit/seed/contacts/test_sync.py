from contacts.client import PartnerClient
from contacts.store import ContactStore
from contacts.sync import sync_contacts

CONTACTS = {"1": {"id": "1", "name": "Ada"}, "2": {"id": "2", "name": "Bo"}}


class FakeHttp:
    def get(self, path, params=None):
        if path == "/contacts":
            return {"ids": list(CONTACTS)}
        if path == "/contacts/search":
            return {"contacts": [CONTACTS[i] for i in params["ids"].split(",")]}
        return CONTACTS[path.removeprefix("/contacts/")]


def test_sync_copies_every_contact():
    store = ContactStore()
    sync_contacts(PartnerClient(FakeHttp()), store)
    assert store.contacts == CONTACTS
