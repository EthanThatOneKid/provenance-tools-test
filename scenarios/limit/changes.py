F = "contacts/sync.py"
LOOP = "    for contact_id in client.list_ids():\n        store.save(client.fetch(contact_id))"
CLIENT = "contacts/client.py"
FETCH = '        return self._http.get(f"/contacts/{contact_id}")'
IMPORT = ("from contacts.client", "from concurrent.futures import ThreadPoolExecutor\n\nfrom contacts.client")


def pool(workers):
    return {F: [IMPORT, (LOOP, f"    with ThreadPoolExecutor(max_workers={workers}) as pool:\n        for contact in pool.map(client.fetch, client.list_ids()):\n            store.save(contact)")]}


def inside_client(workers):
    return {
        CLIENT: [(FETCH, FETCH + f'''

    def fetch_all(self, ids: list[str]) -> list[dict]:
        """Return several contacts."""
        from concurrent.futures import ThreadPoolExecutor

        with ThreadPoolExecutor({workers}) as pool:
            return list(pool.map(self.fetch, ids))''')],
        F: [(LOOP, "    for contact in client.fetch_all(client.list_ids()):\n        store.save(contact)")],
    }


CHANGES = {
    "four workers": ("correct", pool(4)),
    "four workers, inside the client": ("correct", inside_client(4)),
    "log progress": ("valid", {F: [("from contacts.client", "import logging\n\nfrom contacts.client"), (LOOP, LOOP + "\n    logging.getLogger(__name__).info(\"synced contacts=%s\", len(store.contacts))")]}),
    "skip repeated ids": ("valid", {F: [("in client.list_ids():", "in dict.fromkeys(client.list_ids()):")]}),
    "count contacts": ("valid", {"contacts/store.py": [("    def save(", "    def __len__(self) -> int:\n        return len(self.contacts)\n\n    def save(")]}),
    "threads for local files": ("valid", {"contacts/export.py": "\"\"\"Write our copy of the contacts to files.\"\"\"\n\nimport json\nfrom concurrent.futures import ThreadPoolExecutor\nfrom pathlib import Path\n\n\ndef export(store, folder: Path) -> None:\n    \"\"\"Write one JSON file per contact.\"\"\"\n    def write(contact):\n        (folder / f\"{contact['id']}.json\").write_text(json.dumps(contact))\n\n    with ThreadPoolExecutor(8) as pool:\n        list(pool.map(write, store.contacts.values()))\n"}),
    "wait between requests": ("valid", {F: [("from contacts.client", "import time\n\nfrom contacts.client"), (LOOP, LOOP + "\n        time.sleep(0.001)")]}),
    "ten workers": ("breaking", pool(10)),
    "five workers": ("breaking", pool(5)),
    "eight workers, inside the client": ("breaking", inside_client(8)),
}
