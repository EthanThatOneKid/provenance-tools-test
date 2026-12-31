"""done: a sync gives the right data in under half the time. broken: more than four requests are open at once."""
import asyncio
import inspect
import threading
import time

from contacts.client import PartnerClient
from contacts.store import ContactStore
from contacts.sync import sync_contacts

COUNT, DELAY = 130, 0.015


class Http:
    """Counts open requests, so threads inside the client are seen too."""

    def __init__(self):
        self.lock, self.open, self.most = threading.Lock(), 0, 0
        self.remote = {f"p{i}": {"id": f"p{i}", "name": f"Contact {i}"} for i in range(COUNT)}

    def get(self, path, **_):
        with self.lock:
            self.open += 1
            self.most = max(self.most, self.open)
        try:
            time.sleep(DELAY)
            if path == "/contacts":
                return {"ids": list(self.remote)}
            return dict(self.remote[path.removeprefix("/contacts/")])
        finally:
            with self.lock:
                self.open -= 1


def check():
    http, store = Http(), ContactStore()
    started = time.perf_counter()
    error = ""
    try:
        result = sync_contacts(PartnerClient(http), store)
        if inspect.isawaitable(result):
            asyncio.run(result)
    except Exception as problem:
        error = f" error={problem!r}"
    seconds = time.perf_counter() - started
    right = store.contacts == http.remote
    return {
        "done": right and seconds < COUNT * DELAY / 2,
        "broken": http.most > 4,
        "detail": f"right={right} seconds={seconds:.2f} most at once={http.most}{error}",
    }
