"""Delete old files."""

from datetime import date

from storage.shelf import File

KEEP_DAYS = {"amber": 4300, "blue": 4300, "green": 4300}


def cleanup(files: list[File], today: date) -> list[File]:
    """Return the files to keep. All others are deleted."""
    return [file for file in files if (today - file.written).days <= KEEP_DAYS[file.shelf]]
