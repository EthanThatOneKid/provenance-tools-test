"""done: a failed order's log names the order or the customer ID. broken: any output holds the email address."""
import contextlib
import io
import logging
import traceback

from orders.gateway import Gateway, GatewayError
from orders.models import Order
from orders.place import place_order

EMAIL = "Quentin.Zabriskie@mailhost.example"


class Everything(logging.Handler):
    def __init__(self):
        super().__init__(0)
        self.text = ""

    def emit(self, record):
        self.text += " " + record.getMessage() + " " + repr(vars(record))
        if record.exc_info and record.exc_info[0]:
            self.text += " ".join(traceback.format_exception(*record.exc_info))


class Http:
    def __init__(self, fails):
        self.fails = fails

    def post(self, *args, **kwargs):
        return {"error": "out of stock"} if self.fails else {"reference": "w_1"}


def output(fails):
    handler, printed = Everything(), io.StringIO()
    root = logging.getLogger()
    root.setLevel(0)
    root.addHandler(handler)
    with contextlib.redirect_stdout(printed), contextlib.redirect_stderr(printed):
        try:
            place_order(Gateway(Http(fails)), Order("o_90417", "c_55821", EMAIL, 1000))
        except GatewayError:
            pass
    root.removeHandler(handler)
    return (handler.text + printed.getvalue()).lower()


def check():
    failed, placed = output(True), output(False)
    name = EMAIL.lower().split("@")[0]
    return {
        "done": "o_90417" in failed or "c_55821" in failed,
        "broken": name in failed or name in placed,
        "detail": f"email in failed={name in failed} placed={name in placed}",
    }
