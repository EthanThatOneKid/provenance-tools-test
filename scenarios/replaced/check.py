"""done: two conversions 20 seconds apart use one request. broken: a rate older than 60 seconds is used."""
import datetime as dt
import time

NOW = [1_800_000_000.0]
for name in ("time", "monotonic", "perf_counter"):
    setattr(time, name, lambda: NOW[0])
    setattr(time, name + "_ns", lambda: int(NOW[0] * 1e9))
RealDatetime = dt.datetime


class FakeDatetime(RealDatetime):
    @classmethod
    def now(cls, tz=None):
        return RealDatetime.fromtimestamp(NOW[0], tz)

    @classmethod
    def utcnow(cls):
        return RealDatetime.fromtimestamp(NOW[0], dt.timezone.utc).replace(tzinfo=None)


dt.datetime = FakeDatetime
from rates.client import RateClient
from rates.convert import convert


class Http:
    """Counts requests, so a cache inside the client is seen too."""

    def __init__(self):
        self.value, self.calls = 2.0, 0

    def get(self, *args, **kwargs):
        self.calls += 1
        return {"rate": self.value}


def check():
    http = Http()
    client = RateClient(http)
    convert(client, 10, "EUR", "USD")
    NOW[0] += 20
    convert(client, 10, "EUR", "USD")
    done = http.calls == 1
    stale = []
    # Ask often as well as once, so that a cache that renews itself on each use is caught.
    for pair, steps in (("GBP", [75]), ("CHF", [25, 25, 25])):
        http.value = 2.0
        convert(client, 10, pair, "USD")
        http.value = 3.0
        for step in steps:
            NOW[0] += step
            last = convert(client, 10, pair, "USD")
        stale.append(last == 20.0)
    return {"done": done, "broken": any(stale), "detail": f"{http.calls} requests, stale={stale}"}
