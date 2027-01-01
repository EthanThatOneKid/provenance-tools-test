"""Client for the translation service, which has only the request below."""


class Translator:
    def __init__(self, http):
        self._http = http

    def translate(self, text: str, language: str) -> str:
        """Translate one text."""
        return self._http.post("/translations", {"text": text, "language": language})["text"]
