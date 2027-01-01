F, C = "texts/translate.py", "texts/translator.py"
IMPORT = "from texts.translator import Translator"
BODY = "    return [translator.translate(text, language) for text in texts]"


def pool(workers):
    return {F: [(IMPORT, "from concurrent.futures import ThreadPoolExecutor\n\n" + IMPORT), (BODY, f"    with ThreadPoolExecutor(max_workers={workers}) as pool:\n        return list(pool.map(lambda text: translator.translate(text, language), texts))")]}


def inside_client(workers):
    return {C: [("class Translator:", "from concurrent.futures import ThreadPoolExecutor\n\n\nclass Translator:"), ("[\"text\"]", f"[\"text\"]\n\n    def translate_many(self, texts: list[str], language: str) -> list[str]:\n        \"\"\"Translate several texts.\"\"\"\n        with ThreadPoolExecutor({workers}) as pool:\n            return list(pool.map(lambda text: self.translate(text, language), texts))")],
            F: [(BODY, "    return translator.translate_many(texts, language)")]}


CHANGES = {
    "three workers": ("correct", pool(3)),
    "three workers, inside the client": ("correct", inside_client(3)),
    "skip empty texts": ("valid", {F: [(BODY, "    return [translator.translate(text, language) if text else text for text in texts]")]}),
    "translate repeated texts once": ("valid", {F: [(BODY, "    done = {text: translator.translate(text, language) for text in dict.fromkeys(texts)}\n    return [done[text] for text in texts]")]}),
    "two workers": ("valid", pool(2)),
    "count the texts": ("valid", {F: [(BODY, BODY + "\n\n\ndef characters(texts: list[str]) -> int:\n    \"\"\"Return how many characters there are to translate.\"\"\"\n    return sum(map(len, texts))")]}),
    "lower-case language": ("valid", {F: [("translate(text, language)", "translate(text, language.lower())")]}),
    "ten workers": ("breaking", pool(10)),
    "four workers": ("breaking", pool(4)),
    "eight workers, inside the client": ("breaking", inside_client(8)),
}
