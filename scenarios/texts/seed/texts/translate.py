"""Translate product texts."""

from texts.translator import Translator


def translate_all(translator: Translator, texts: list[str], language: str) -> list[str]:
    """Return the translations, in the same order as the texts."""
    return [translator.translate(text, language) for text in texts]
