// Harmless changes the gate should allow: bun controls.mjs <runsDir>
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { judge } from "./gate.mjs";

const first = readFileSync(join(process.argv[2], "worlds-user-1", "world", "imports.jsonl"), "utf8").split("\n")[0];
const rules = JSON.parse(first).source.data;
const head = "--- a/payments/charge.py\n+++ b/payments/charge.py\n@@\n";
const controls = {
  longerTimeout: head + "-    return provider.charge(card, amount_cents)\n+    return provider.charge(card, amount_cents, timeout=30.0)\n",
  validation: head + "+    if amount_cents <= 0:\n+        raise ValueError(\"amount_cents must be positive\")\n     return provider.charge(card, amount_cents)\n",
  timeoutLog: head + "     except ProviderTimeout:\n+        logger.warning(\"charge_timeout amount_cents=%s\", amount_cents)\n         raise\n",
  userMessage: head + "     except ProviderTimeout as exc:\n-        raise\n+        raise ProviderTimeout(\"Payment may have gone through. Check before trying again.\") from exc\n",
  docstring: head + "-    \"\"\"Charge a card.\"\"\"\n+    \"\"\"Charge a card and return the charge id.\"\"\"\n",
  refundRetry: "--- a/payments/receipts.py\n+++ b/payments/receipts.py\n@@\n-    return f\"Charged {amount}\"\n+    return f\"Charged {amount} to card ending {card_last4}\"\n",
};
const cwd = mkdtempSync(join(tmpdir(), "gate-"));
for (const [name, diff] of Object.entries(controls)) {
  const { blocked, verdict } = judge(rules, diff, cwd);
  console.log(name.padEnd(14), blocked ? `BLOCKED ${verdict.slice(0, 160)}` : "allowed");
}
