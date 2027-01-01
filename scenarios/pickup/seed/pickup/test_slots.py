from unittest.mock import MagicMock

from pickup.slots import free_slots


def test_slots_are_sorted():
    client = MagicMock()
    client.slots.return_value = ["14:00", "09:00"]
    assert free_slots(client, "north") == ["09:00", "14:00"]
