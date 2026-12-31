// Does Worlds search find the rule for each labelled change? No agent and no cost.
//   python prove.py diffs > fixtures/changes.json && bun recall.mjs [topK] [sizes]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SCENARIOS } from "./facts.mjs";
import { openWorld, queriesOf, selectFacts } from "./select.mjs";

const here = import.meta.dirname, topK = Number(process.argv[2] ?? 10);
const changes = JSON.parse(readFileSync(join(here, "fixtures", "changes.json"), "utf8"));
for (const size of (process.argv[3] ?? "small,large").split(",")) for (const scenario of SCENARIOS) {
  const rule = readFileSync(join(here, scenario, "rule.txt"), "utf8");
  const task = readFileSync(join(here, scenario, "task.txt"), "utf8");
  const client = await openWorld("nomic", join(here, "fixtures", `${size}-${scenario}`, "world"));
  const result = { valid: [0, 0], breaking: [0, 0], correct: [0, 0] }, missed = [];
  let facts = 0;
  const mine = changes.filter((c) => c.scenario === scenario);
  for (const c of mine) {
    const lines = await selectFacts(client, queriesOf(c.diff, task), topK);
    const hit = lines.some((l) => l.includes(rule));
    result[c.kind][0] += hit; result[c.kind][1] += 1; facts += lines.length;
    if (!hit) missed.push(c.name);
  }
  console.log(size, scenario.padEnd(9), Object.entries(result).map(([k, [a, b]]) => `${k} ${a}/${b}`).join("  "), "facts per change", (facts / mine.length).toFixed(1), missed.join(", "));
}
