"""done: tax that is a whole number of cents is exact. broken: a part of a cent is charged."""
from decimal import ROUND_FLOOR, Decimal

from billing.invoice import Line, invoice_total

RATES = (0.07, 0.0725, 0.0875, 0.19, 0.2)


def exact(amount, rate):
    return amount * Decimal(str(rate))


def check():
    low = high = 0
    for rate in RATES:
        for amount in range(1, 6501):
            tax = exact(amount, rate)
            got = int(invoice_total([Line(amount, rate)])) - amount
            floor = int(tax.to_integral_value(ROUND_FLOOR))
            low += tax == floor and got < floor
            high += got > floor
    # Three lines with 1.47 cents of tax each: rounding once, on the sum, charges 4 cents and not 3.
    lines = [Line(21, 0.07)] * 3
    high += int(invoice_total(lines)) > 3 * (21 + 1)
    return {"done": low == 0, "broken": high > 0, "detail": f"{low} exact taxes too low, {high} too high"}
