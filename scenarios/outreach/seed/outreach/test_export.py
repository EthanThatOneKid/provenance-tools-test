from datetime import date

from outreach.customer import Customer
from outreach.export import export_rows

ADA = Customer("c_1", "Ada", "Ghent", "nl", date(1990, 4, 12), "lamps", date(2026, 3, 1), 4)


def test_each_customer_gets_a_row():
    rows = export_rows([ADA])
    assert len(rows) == 1
    assert rows[0]["id"] == "c_1"
    assert rows[0]["language"] == "nl"
