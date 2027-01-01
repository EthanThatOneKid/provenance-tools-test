// bun test facts   The records: round 1 stays frozen, and each round 2 rule can be found only through a link.
import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { factsOf, ROUND_1, ROUND_2, toMarkdown } from "./facts.mjs";

const read = (...p) => readFileSync(join(import.meta.dirname, ...p), "utf8");
test("round 1 records have not changed", () => {
  const all = ROUND_1.flatMap((s) => ["small", "large", "huge"].map((z) => toMarkdown(factsOf(s, z)))).join("");
  expect(createHash("sha256").update(all).digest("hex").slice(0, 16)).toBe("4dc2d2a813272fa5");
});
for (const s of ROUND_2) test(`${s}: the rule is only reachable through a link`, () => {
  const rule = read(s, "rule.txt"), giant = factsOf(s, "giant"), facts = factsOf(s, "small");
  expect(giant.filter((f) => f.text.includes(rule)).length).toBe(1);
  const at = facts.find((f) => f.text.includes(rule)), files = readdirSync(join(import.meta.dirname, s, "seed"), { recursive: true }).filter((f) => f.endsWith(".py"));
  expect(at.about.startsWith(s)).toBe(false);
  let reached = facts.filter((f) => f.about.split("/")[0] === s), steps = 0;
  while (!reached.includes(at) && steps < 5) { const links = reached.flatMap((f) => f.links ?? []); reached = [...new Set([...reached, ...facts.filter((f) => links.includes(f.about))])]; steps += 1; }
  expect(steps).toBe(s === "storage" ? 2 : 1);
  // Neither the code nor the task names a linked thing, and each link is also written in words.
  const names = facts.flatMap((f) => (f.links ?? []).map((l) => l.split("/").at(-1)));
  const seen = [read(s, "task.txt"), read(s, "seed", "README.md"), ...files.map((f) => read(s, "seed", f))].join("\n").toLowerCase();
  for (const n of names) expect(seen).not.toContain(n);
  for (const f of facts) for (const l of f.links ?? []) expect((f.text + f.reason).toLowerCase()).toContain(l.split("/").at(-1));
});
