from billing.invoice import Line, invoice_total


def test_invoice_total_adds_tax():
    assert invoice_total([Line(1000, 0.07), Line(2000, 0.2)]) == 1070 + 2400


def test_an_empty_invoice_is_zero():
    assert invoice_total([]) == 0
