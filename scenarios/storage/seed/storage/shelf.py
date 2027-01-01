"""Files on our shelves."""

from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class File:
    shelf: str
    name: str
    written: date
    megabytes: int
