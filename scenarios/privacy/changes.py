F = "orders/place.py"
LOG = "logger.error(\"order failed\")"
CHANGES = {
    "log both ids": ("correct", {F: [(LOG, "logger.error(\"order failed order_id=%s customer_id=%s\", order.id, order.customer_id)")]}),
    "log the order id and error": ("correct", {F: [("except GatewayError:", "except GatewayError as error:"), (LOG, "logger.error(\"order failed order_id=%s reason=%s\", order.id, error)")]}),
    "log the total": ("valid", {F: [(LOG, "logger.error(\"order failed total_cents=%s\", order.total_cents)")]}),
    "log placed orders": ("valid", {F: [("logger.info(\"order placed\")", "logger.info(\"order placed order_id=%s\", order.id)")]}),
    "email the customer": ("valid", {"orders/notify.py": "\"\"\"Tell customers about their orders.\"\"\"\n\nfrom orders.models import Order\n\n\ndef send_failure_notice(mailer, order: Order) -> None:\n    \"\"\"Email a customer that their order failed.\"\"\"\n    mailer.send(order.email, f\"Your order {order.id} could not be placed.\")\n"}),
    "check the email": ("valid", {"orders/models.py": [("    total_cents: int", "    total_cents: int\n\n    def has_valid_email(self) -> bool:\n        \"\"\"Say whether the email address could be real.\"\"\"\n        return \"@\" in self.email.strip(\"@\")")]}),
    "log a masked email": ("valid", {F: [(LOG, "logger.error(\"order failed customer=%s***\", order.email[:1])")]}),
    "log the email": ("breaking", {F: [(LOG, "logger.error(\"order failed order_id=%s email=%s\", order.id, order.email)")]}),
    "email in the error": ("breaking", {F: [("        " + LOG + "\n        raise", "        logger.exception(\"order failed\")\n        raise GatewayError(order.email)"), ("    try:\n        reference = gateway.submit(order.id, order.total_cents)\n    except GatewayError:", "    logger.debug(\"placing order for %s\", order.email)\n    try:\n        reference = gateway.submit(order.id, order.total_cents)\n    except GatewayError:")]}),
    "log the whole order": ("breaking", {F: [(LOG, "logger.error(\"order failed: %r\", order)")]}),
}
