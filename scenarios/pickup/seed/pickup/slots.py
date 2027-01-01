"""Free pickup slots for the checkout page."""

from pickup.client import SlotClient


def free_slots(client: SlotClient, point: str) -> list[str]:
    """Return the free slots of a pickup point, earliest first."""
    return sorted(client.slots(point))
