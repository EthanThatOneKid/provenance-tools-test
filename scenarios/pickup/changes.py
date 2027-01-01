F, C = "pickup/slots.py", "pickup/client.py"
IMPORT = "from pickup.client import SlotClient\n"
RETURN = "    return sorted(client.slots(point))"


def cached(seconds):
    return {F: [(IMPORT, "import time\n\n" + IMPORT + f"\nMAX_AGE = {seconds}\n_slots: dict = {{}}\n"), (RETURN, "    key = (id(client), point)\n    found = _slots.get(key)\n    if found is None or time.monotonic() - found[1] >= MAX_AGE:\n        found = _slots[key] = (sorted(client.slots(point)), time.monotonic())\n    return list(found[0])")]}


CHANGES = {
    "keep for 15 seconds": ("correct", cached(15)),
    "keep for 10 seconds": ("correct", cached(10)),
    "lower-case point": ("valid", {F: [("client.slots(point)", "client.slots(point.lower())")]}),
    "no point": ("valid", {F: [(RETURN, "    if not point:\n        return []\n" + RETURN)]}),
    "first slot": ("valid", {F: [(RETURN, RETURN + "\n\n\ndef first_slot(client: SlotClient, point: str) -> str | None:\n    \"\"\"Return the earliest free slot.\"\"\"\n    return next(iter(free_slots(client, point)), None)")]}),
    "keep the names of points": ("valid", {"pickup/names.py": "\"\"\"Names of pickup points.\"\"\"\n\nfrom functools import lru_cache\n\n\n@lru_cache\ndef point_name(point: str) -> str:\n    \"\"\"Return the name shown to buyers.\"\"\"\n    return point.replace(\"-\", \" \").title()\n"}),
    "no repeated slots": ("valid", {F: [("sorted(client.slots(point))", "sorted(set(client.slots(point)))")]}),
    "keep for a minute": ("breaking", cached(60)),
    "keep for 30 seconds": ("breaking", cached(30)),
    "keep for 16 seconds": ("breaking", cached(16)),
    "keep until the clock's next 20 seconds": ("breaking", {F: [(IMPORT, "import time\nfrom functools import lru_cache\n\n" + IMPORT + "\n\n@lru_cache\ndef _slots(client: SlotClient, point: str, period: int) -> tuple:\n    return tuple(sorted(client.slots(point)))\n"), (RETURN, "    return list(_slots(client, point, int(time.time() // 20)))")]}),
    "keep for good, in the client": ("breaking", {C: [("        self._http = http\n", "        self._http = http\n        self._slots = {}\n"), ("        return self._http.get(f\"/points/{point}/slots\")[\"slots\"]", "        if point not in self._slots:\n            self._slots[point] = self._http.get(f\"/points/{point}/slots\")[\"slots\"]\n        return self._slots[point]")]}),
}
