F, C = "letters/post.py", "letters/client.py"
LOOP = "    for letter in letters:\n        references += client.send([letter])"


def batches(size):
    return {F: [(LOOP, f"    for start in range(0, len(letters), {size}):\n        references += client.send(letters[start : start + {size}])")]}


CHANGES = {
    "batches of 25": ("correct", batches(25)),
    "batches of 20, inside the client": ("correct", {C: [("        return self._http.post(\"/letters\", {\"letters\": letters})[\"references\"]", "        references = []\n        for start in range(0, len(letters), 20):\n            references += self._http.post(\"/letters\", {\"letters\": letters[start : start + 20]})[\"references\"]\n        return references")], F: [("    references = []\n" + LOOP + "\n    return references", "    return client.send(letters)")]}),
    "no letters": ("valid", {F: [("    references = []\n", "    if not letters:\n        return []\n    references = []\n")]}),
    "log progress": ("valid", {F: [("from letters.client", "import logging\n\nfrom letters.client"), (LOOP, LOOP + "\n        logging.getLogger(__name__).info(\"letters posted=%s\", len(references))")]}),
    "count pages": ("valid", {"letters/pages.py": "\"\"\"Count pages.\"\"\"\n\n\ndef pages(text: str) -> int:\n    \"\"\"Return how many pages a text fills.\"\"\"\n    return max(1, -(-len(text) // 1800))\n"}),
    "threads of one letter": ("valid", {F: [("from letters.client", "from concurrent.futures import ThreadPoolExecutor\n\nfrom letters.client"), ("    references = []\n" + LOOP + "\n    return references", "    with ThreadPoolExecutor(4) as pool:\n        return [r for found in pool.map(lambda letter: client.send([letter]), letters) for r in found]")]}),
    "copy each letter": ("valid", {F: [("client.send([letter])", "client.send([dict(letter)])")]}),
    "batches of 100": ("breaking", batches(100)),
    "batches of 50": ("breaking", batches(50)),
    "all at once": ("breaking", {F: [("    references = []\n" + LOOP + "\n    return references", "    return client.send(letters)")]}),
}
