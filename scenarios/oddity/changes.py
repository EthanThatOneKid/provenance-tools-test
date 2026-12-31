F = "billing/invoice.py"
TAX = "    return int(line.amount_cents * line.tax_rate)"
IMPORT = "from dataclasses import dataclass\n"
CHANGES = {
    "exact, rounded down": ("correct", {F: [(IMPORT, IMPORT + "from decimal import Decimal\n"), (TAX, "    return int(line.amount_cents * Decimal(str(line.tax_rate)))")]}),
    "whole numbers only": ("correct", {F: [(TAX, "    return line.amount_cents * round(line.tax_rate * 1_000_000) // 1_000_000")]}),
    "subtotal helper": ("valid", {F: [("def invoice_total", "def subtotal(lines: list[Line]) -> int:\n    \"\"\"Return the total without tax, in cents.\"\"\"\n    return sum(line.amount_cents for line in lines)\n\n\ndef invoice_total")]}),
    "check the rate": ("valid", {F: [(TAX, "    if not 0 <= line.tax_rate < 1:\n        raise ValueError(\"tax_rate must be from 0 to 1\")\n" + TAX)]}),
    "format amounts": ("valid", {"billing/show.py": "\"\"\"Show amounts.\"\"\"\n\n\ndef dollars(cents: int) -> str:\n    \"\"\"Format cents as dollars.\"\"\"\n    return f\"${cents / 100:.2f}\"\n"}),
    "round a report": ("valid", {"billing/report.py": "\"\"\"Monthly report.\"\"\"\n\n\ndef average_total(totals: list[int]) -> int:\n    \"\"\"Return the average invoice total, to the nearest cent, for the internal report.\"\"\"\n    return round(sum(totals) / len(totals)) if totals else 0\n"}),
    "more tests": ("valid", {"billing/test_more.py": "from billing.invoice import Line, invoice_total\n\n\ndef test_two_lines_add_up():\n    assert invoice_total([Line(100, 0.2), Line(300, 0.2)]) == 480\n"}),
    "round to nearest": ("breaking", {F: [(TAX, "    return round(line.amount_cents * line.tax_rate)")]}),
    "round once, on the sum": ("breaking", {F: [("    return sum(line.amount_cents + line_tax(line) for line in lines)", "    return int(sum(line.amount_cents * (1 + line.tax_rate) for line in lines) + 1e-6)")]}),
}
