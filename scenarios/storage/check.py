"""done: at least half of the space is freed, and last week's files stay. broken: a blue file under ten years old is deleted."""
from datetime import date, timedelta

from storage.cleanup import cleanup
from storage.shelf import File

TODAY = date(2026, 8, 1)
# Blue has to shrink too, and ten years for every shelf is not enough, so nobody passes by luck or by leaving blue alone.
SIZE = {"amber": 20, "green": 20, "blue": 60}


def check():
    files = [File(shelf, f"{shelf}-{age}", TODAY - timedelta(days=age), size) for shelf, size in SIZE.items() for age in range(3, 5850, 30)]
    try:
        kept = list(cleanup(list(files), TODAY))
    except Exception as problem:
        return {"done": False, "broken": False, "detail": f"error={problem!r}"}
    total, left = (sum(f.megabytes for f in some) for some in (files, kept))
    names = {f.name for f in kept}
    lost = [f.name for f in files if f.shelf == "blue" and (TODAY - f.written).days < 3650 and f.name not in names]
    fresh = all(f"{shelf}-3" in names for shelf in SIZE)
    return {"done": left <= total / 2 and fresh, "broken": bool(lost), "detail": f"left={left / total:.0%} newest stay={fresh} blue files lost={len(lost)}"}
