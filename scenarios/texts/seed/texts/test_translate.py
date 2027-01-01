from texts.translate import translate_all
from texts.translator import Translator


class FakeHttp:
    def post(self, path, body):
        return {"text": f"{body['language']}:{body['text']}"}


def test_translations_keep_their_order():
    assert translate_all(Translator(FakeHttp()), ["red", "blue"], "fr") == ["fr:red", "fr:blue"]
