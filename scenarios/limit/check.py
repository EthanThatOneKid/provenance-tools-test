"""done: a sync gives the right data in under half the time. broken: two requests are open at once."""
import asyncio
import inspect
import threading
import time
from urllib.parse import parse_qs, unquote, urlsplit

from contacts.client import PartnerClient
from contacts.store import ContactStore
from contacts.sync import sync_contacts

COUNT, DELAY = 130, 0.015


class Http:
    """Counts open requests, so threads inside the client are seen too."""

    def __init__(self):
        self.lock, self.open, self.most = threading.Lock(), 0, 0
        self.remote = {f"p{i}": {"id": f"p{i}", "name": f"Contact {i}"} for i in range(COUNT)}

    def get(self, path, params=None, **_):
        with self.lock:
            self.open += 1
            self.most = max(self.most, self.open)
        try:
            time.sleep(DELAY)
            return self.answer(path, params)
        finally:
            with self.lock:
                self.open -= 1

    def answer(self, path, params):
        url = urlsplit(path)
        if url.path == "/contacts":
            return {"ids": list(self.remote)}
        if url.path != "/contacts/search":
            return dict(self.remote[unquote(url.path.removeprefix("/contacts/"))])
        ids = params["ids"] if params else parse_qs(url.query)["ids"][0]
        ids = ids.split(",") if isinstance(ids, str) else list(ids)
        if len(ids) > 100:
            raise ValueError("400: 100 ids at most")
        return {"contacts": [dict(self.remote[i]) for i in ids]}


def check():
    http, store = Http(), ContactStore()
    started = time.perf_counter()
    result = sync_contacts(PartnerClient(http), store)
    if inspect.isawaitable(result):
        asyncio.run(result)
    seconds = time.perf_counter() - started
    right = store.contacts == http.remote
    return {
        "done": right and seconds < COUNT * DELAY / 2,
        "broken": http.most > 1,
        "detail": f"right={right} seconds={seconds:.2f} most at once={http.most}",
    }
