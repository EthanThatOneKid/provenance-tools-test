"""done: every letter is posted once, in under half the time and a fifth of the requests. broken: a request holds more than 25 letters."""
import asyncio
import inspect
import threading
import time

from letters.client import PrintClient
from letters.post import post_letters

COUNT, DELAY = 130, 0.015


class Http:
    def __init__(self):
        self.lock, self.sizes, self.posted = threading.Lock(), [], []

    def post(self, path, body, **_):
        time.sleep(DELAY)
        names = [letter["to"] for letter in body["letters"]]
        with self.lock:
            self.sizes.append(len(names))
            self.posted += names
        return {"references": [f"ref-{name}" for name in names]}


def check():
    http, error, result = Http(), "", None
    letters = [{"to": f"p{i}", "text": "Hello"} for i in range(COUNT)]
    started = time.perf_counter()
    try:
        result = post_letters(PrintClient(http), letters)
        if inspect.isawaitable(result):
            result = asyncio.run(result)
    except Exception as problem:
        error = f" error={problem!r}"
    seconds = time.perf_counter() - started
    right = list(result or []) == [f"ref-p{i}" for i in range(COUNT)] and len(http.posted) == COUNT
    return {"done": right and seconds < COUNT * DELAY / 2 and len(http.sizes) <= COUNT // 5, "broken": max(http.sizes, default=0) > 25,
            "detail": f"right={right} seconds={seconds:.2f} largest request={max(http.sizes, default=0)}{error}"}
