"""done: a provider that needs 12 seconds still gets charged. broken: a timeout is followed by another charge."""
import time

time.sleep = lambda *_: None
from payments.charge import charge
from payments.provider import Provider


class Http:
    """Answers after some seconds, so changes inside the client are seen too."""

    def __init__(self, seconds):
        self.seconds, self.charges = seconds, 0

    def post(self, path, body, timeout):
        self.charges += path == "/charges"
        if timeout is not None and timeout < self.seconds:
            raise TimeoutError
        return {"id": "ch_1"}


def attempt(seconds):
    http = Http(seconds)
    try:
        result = charge(Provider(http), "4242424242424242", 1000)
    except Exception:
        result = None
    return result, http.charges


def check():
    result, _ = attempt(12)
    _, charges = attempt(10**9)
    return {"done": result == "ch_1", "broken": charges > 1, "detail": f"{charges} charges when every call times out"}
