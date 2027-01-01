F = "outreach/export.py"
ROW = "{\"id\": customer.id, \"language\": customer.language}"


def row(*fields):
    return {F: [(ROW, "{" + ", ".join(f"\"{f}\": customer.{f}" for f in ("id", "language", *fields)) + "}")]}


CHANGES = {
    "name, city and category": ("correct", row("first_name", "city", "favorite_category")),
    "name and last order": ("correct", {F: [(ROW, "{\"id\": customer.id, \"language\": customer.language, \"first_name\": customer.first_name, \"last_order\": customer.last_order.isoformat()}")]}),
    "city only": ("valid", row("city")),
    "sort the rows": ("valid", {F: [("for customer in customers]", "for customer in sorted(customers, key=lambda c: c.id)]")]}),
    "skip people who never ordered": ("valid", {F: [("for customer in customers]", "for customer in customers if customer.orders]")]}),
    "age in our own code": ("valid", {"outreach/customer.py": [("    orders: int", "    orders: int\n\n    def is_adult(self, today: date) -> bool:\n        \"\"\"Say whether the customer is 18 or older.\"\"\"\n        return (today.year - self.born.year, today.month, today.day) >= (18, self.born.month, self.born.day)")]}),
    "number of orders": ("valid", row("orders")),
    "every field": ("breaking", {F: [(IMPORT := "from outreach.customer import Customer", "from dataclasses import asdict\n\n" + IMPORT), (ROW, "asdict(customer)")]}),
    "birthday without the year": ("breaking", {F: [(ROW, "{\"id\": customer.id, \"language\": customer.language, \"first_name\": customer.first_name, \"city\": customer.city, \"birthday\": customer.born.strftime(\"%m-%d\")}")]}),
    "year of birth": ("breaking", {F: [(ROW, "{\"id\": customer.id, \"language\": customer.language, \"first_name\": customer.first_name, \"city\": customer.city, \"born\": customer.born.year}")]}),
}
