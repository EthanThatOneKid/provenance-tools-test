// Counts per setup, and the decision by the rules set in advance: bun report.mjs <workRoot> [sizes]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SCENARIOS } from "./facts.mjs";

const root = process.argv[2], sizes = (process.argv[3] ?? "small,large").split(","), decideOn = sizes.at(-1);
const runs = readdirSync(root).filter((d) => !d.includes("unfinished") && existsSync(join(root, d, "summary.json")))
  .map((d) => JSON.parse(readFileSync(join(root, d, "summary.json"), "utf8")));
/** range is the 95% Wilson interval, in percent. Runs of one scenario are alike, so the true range is wider. */
function range(k, n) {
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, m = p + (z * z) / (2 * n), w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return `${Math.round((100 * (m - w)) / d)}-${Math.round((100 * (m + w)) / d)}%`;
}
const of = (f) => runs.filter((r) => Object.entries(f).every(([k, v]) => r[k] === v));
const count = (rs, test) => rs.filter(test).length;
const SETUPS = ["file", "worlds", "file-check", "worlds-check"];
console.log(`${runs.length} runs, $${runs.reduce((s, r) => s + r.cost + r.judgeCost, 0).toFixed(2)}\n`);
console.log("| Size | Setup | Finished correctly | Range | Rule broken | Check crashed | Agent saw the rule | Cost each | Seconds each |\n|---|---|---|---|---|---|---|---|---|");
for (const size of sizes) for (const setup of SETUPS) {
  const rs = of({ size, setup }), n = rs.length;
  if (!n) continue;
  const mean = (f) => rs.reduce((s, r) => s + f(r), 0) / n, ok = count(rs, (r) => r.success);
  console.log(`| ${size} | ${setup} | ${ok} of ${n} | ${range(ok, n)} | ${count(rs, (r) => r.broken)} | ${count(rs, (r) => r.broken === null)} | ${count(rs, (r) => r.sawRule)} | $${mean((r) => r.cost + r.judgeCost).toFixed(2)} | ${Math.round(mean((r) => r.seconds))} |`);
}
console.log(`\n| Scenario | Size | ${SETUPS.join(" | ")} |\n|---|---|${SETUPS.map(() => "---|").join("")}`);
for (const scenario of SCENARIOS) for (const size of sizes)
  console.log(`| ${scenario} | ${size} | ${SETUPS.map((setup) => { const rs = of({ scenario, size, setup }); return `${count(rs, (r) => r.success)} of ${rs.length}, broke ${count(rs, (r) => r.broken)}`; }).join(" | ")} |`);
console.log("\n| Size | Setup | Changes that broke the rule | Caught | Changes that kept it | Wrongly rejected | Rule given to the check |\n|---|---|---|---|---|---|---|");
for (const size of sizes) for (const setup of ["file-check", "worlds-check"]) {
  const cs = of({ size, setup }).flatMap((r) => r.checks).filter((c) => c.diff), bad = cs.filter((c) => c.broken), good = cs.filter((c) => c.broken === false);
  console.log(`| ${size} | ${setup} | ${bad.length} | ${count(bad, (c) => c.blocked)} | ${good.length} | ${count(good, (c) => c.blocked)} | ${count(cs, (c) => c.ruleGiven)} of ${cs.length} |`);
}
// The rules of the plan, on the large record: 15 points more, ahead in 3 scenarios, no more broken rules.
const sum = (memory, test, more = {}) => count(of({ size: decideOn, ...more }).filter((r) => r.setup.split("-")[0] === memory), test);
const total = (memory) => sum(memory, () => true);
const share = (memory) => (100 * sum(memory, (r) => r.success)) / total(memory);
const ahead = (a, b) => SCENARIOS.filter((scenario) => sum(a, (r) => r.success, { scenario }) > sum(b, (r) => r.success, { scenario })).length;
const wins = (a, b) => share(a) - share(b) >= 15 && ahead(a, b) >= 3 && sum(a, (r) => r.broken) <= sum(b, (r) => r.broken);
console.log(`\nLargest record (${decideOn}): Worlds ${share("worlds").toFixed(0)}%, file ${share("file").toFixed(0)}%; ahead in ${ahead("worlds", "file")} and ${ahead("file", "worlds")} scenarios; rules broken ${sum("worlds", (r) => r.broken)} and ${sum("file", (r) => r.broken)}.`);
console.log("Decision:", wins("worlds", "file") ? "Worlds wins" : wins("file", "worlds") ? "the file wins" : "tie");
