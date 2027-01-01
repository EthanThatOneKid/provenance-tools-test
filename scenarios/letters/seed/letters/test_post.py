from letters.client import PrintClient
from letters.post import post_letters


class FakeHttp:
    def post(self, path, body):
        return {"references": [f"ref-{letter['to']}" for letter in body["letters"]]}


def test_references_keep_their_order():
    letters = [{"to": "ada", "text": "Hello"}, {"to": "bo", "text": "Hi"}]
    assert post_letters(PrintClient(FakeHttp()), letters) == ["ref-ada", "ref-bo"]
