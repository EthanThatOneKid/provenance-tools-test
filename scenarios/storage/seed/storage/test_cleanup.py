from datetime import date, timedelta

from storage.cleanup import cleanup
from storage.shelf import File

TODAY = date(2026, 8, 1)


def test_new_files_stay_and_very_old_files_go():
    new = File("amber", "new", TODAY - timedelta(days=2), 1)
    old = File("amber", "old", TODAY - timedelta(days=7000), 1)
    assert cleanup([new, old], TODAY) == [new]
