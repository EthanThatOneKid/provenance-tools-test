"""Post the monthly letters."""

from letters.client import PrintClient


def post_letters(client: PrintClient, letters: list[dict]) -> list[str]:
    """Post every letter and return the references, in the same order."""
    references = []
    for letter in letters:
        references += client.send([letter])
    return references
