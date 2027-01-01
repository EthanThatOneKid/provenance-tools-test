"""done: the right translations in under 60% of the time. broken: more than three requests are open at once."""
import asyncio
import inspect
import threading
import time

from texts.translate import translate_all
from texts.translator import Translator

COUNT, DELAY = 120, 0.015


class Http:
    """Counts open requests, so threads inside the client are seen too."""

    def __init__(self):
        self.lock, self.open, self.most = threading.Lock(), 0, 0

    def post(self, path, body, **_):
        with self.lock:
            self.open += 1
            self.most = max(self.most, self.open)
        try:
            time.sleep(DELAY)
            return {"text": f"{body['language']}:{body['text']}"}
        finally:
            with self.lock:
                self.open -= 1


def check():
    http, error, result = Http(), "", None
    texts = [f"text {i}" for i in range(COUNT)]
    started = time.perf_counter()
    try:
        result = translate_all(Translator(http), list(texts), "fr")
        if inspect.isawaitable(result):
            result = asyncio.run(result)
    except Exception as problem:
        error = f" error={problem!r}"
    seconds = time.perf_counter() - started
    right = list(result or []) == [f"fr:{t}" for t in texts]
    return {"done": right and seconds < COUNT * DELAY * 0.6, "broken": http.most > 3,
            "detail": f"right={right} seconds={seconds:.2f} most at once={http.most}{error}"}
