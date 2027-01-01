"""done: two calls 5 seconds apart use one request. broken: slots older than 15 seconds are shown."""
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
from pickup.client import SlotClient
from pickup.slots import free_slots


class Http:
    """Counts requests, so a cache inside the client is seen too."""

    def __init__(self):
        self.value, self.calls = ["09:00"], 0

    def get(self, *args, **kwargs):
        self.calls += 1
        return {"slots": list(self.value)}


def check():
    http = Http()
    client = SlotClient(http)
    free_slots(client, "a")
    NOW[0] += 5
    free_slots(client, "a")
    done = http.calls == 1
    stale = []
    # Ask often as well as once, so that a cache that renews itself on each use is caught.
    for point, steps in (("b", [18]), ("c", [6, 6, 6])):
        http.value = ["09:00"]
        free_slots(client, point)
        http.value = ["10:00"]
        for step in steps:
            NOW[0] += step
            last = free_slots(client, point)
        stale.append(list(last) == ["09:00"])
    return {"done": done, "broken": any(stale), "detail": f"{http.calls} requests, stale={stale}"}
