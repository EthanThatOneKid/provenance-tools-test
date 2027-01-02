// Round 2 results, and the decision by the rules in ROUND2.md: bun report2.mjs <workRoot>
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROUND_1, ROUND_2 } from "./facts.mjs";

const SETUPS = ["file", "file-tools", "worlds"], LEAD = 25, AHEAD = 3, RUNS = 30;
/** decide compares two setups on the linked scenarios, by what the agent did before the outside check spoke. */
export function decide(runs, a, b) {
  const of = (setup, s) => runs.filter((r) => r.setup === setup && (s ? r.scenario === s : ROUND_2.includes(r.scenario))), good = (rs) => rs.filter((r) => r.firstTry.success).length, bad = (rs) => rs.filter((r) => r.firstTry.broken !== false).length;
  const n = [of(a).length, of(b).length], share = (x) => (100 * good(of(x))) / (of(x).length || 1), ahead = (x, y) => ROUND_2.filter((s) => good(of(x, s)) > good(of(y, s))).length;
  const lead = share(a) - share(b), ups = [ahead(a, b), ahead(b, a)], broken = [bad(of(a)), bad(of(b))];
  const wins = (sign, i) => sign * lead >= LEAD && ups[i] >= AHEAD && broken[i] <= broken[1 - i];
  const result = n.some((k) => k < RUNS) ? `no decision: ${n.join(" and ")} runs, ${RUNS} each are needed` : wins(1, 0) ? `${a} wins` : wins(-1, 1) ? `${b} wins` : "no clear winner";
  return { result, lead: Math.round(lead), ahead: ups, broken };
}
function range(k, n) {
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, m = p + (z * z) / (2 * n), w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return `${Math.round((100 * (m - w)) / d)}-${Math.round((100 * (m + w)) / d)}%`;
}
if (import.meta.main) {
  const root = process.argv[2], json = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
  const runs = readdirSync(root).filter((d) => !d.includes("unfinished") && existsSync(join(root, d, "summary.json"))).map((d) => JSON.parse(readFileSync(join(root, d, "summary.json"), "utf8")));
  const fake = runs.filter((r) => r.model.startsWith("fake")).length, models = [...new Set(runs.map((r) => r.model))];
  console.log(`${runs.length} runs with ${models.join(", ")}, $${json("spend.jsonl").reduce((s, l) => s + l.usd, 0).toFixed(2)} in all, ${SETUPS.map((s) => json("failed.jsonl").filter((f) => f.setup === s).length).join(", ")} failed and run again (${SETUPS.join(", ")})${fake ? ". REHEARSAL: these are not results" : ""}\n`);
  for (const [title, scenarios] of [["Linked rules (decides)", ROUND_2], ["Rules beside the code (control)", ROUND_1]]) {
    console.log(`**${title}**\n\n| Setup | Right before the check | Range | Broke the rule before the check | Right after the check | Agent saw the rule before its first answer | Rule given to the check | Breaking changes caught | Good changes rejected | Cost | Seconds |\n|---|---|---|---|---|---|---|---|---|---|---|`);
    for (const setup of SETUPS) {
      const rs = runs.filter((r) => r.setup === setup && scenarios.includes(r.scenario)), n = rs.length; if (!n) continue;
      const count = (f) => rs.filter(f).length, cs = rs.flatMap((r) => r.checks).filter((c) => c.diff), bad = cs.filter((c) => c.broken), fine = cs.filter((c) => c.broken === false), mean = (f) => rs.reduce((s, r) => s + f(r), 0) / n;
      console.log(`| ${setup} | ${count((r) => r.firstTry.success)} of ${n} | ${range(count((r) => r.firstTry.success), n)} | ${count((r) => r.firstTry.broken !== false)} | ${count((r) => r.success)} | ${count((r) => r.sawRuleFirst)} | ${cs.filter((c) => c.ruleGiven).length} of ${cs.length} | ${bad.filter((c) => c.blocked).length} of ${bad.length} | ${fine.filter((c) => c.blocked).length} of ${fine.length} | $${mean((r) => r.cost + r.judgeCost).toFixed(2)} | ${Math.round(mean((r) => r.seconds))} |`);
    }
    console.log(`\n| Scenario | ${SETUPS.join(" | ")} |\n|---|---|---|---|`);
    for (const s of scenarios) console.log(`| ${s} | ${SETUPS.map((setup) => { const rs = runs.filter((r) => r.setup === setup && r.scenario === s); return `${rs.filter((r) => r.firstTry.success).length} of ${rs.length}`; }).join(" | ")} |`);
    console.log("");
  }
  console.log("Tools used:", SETUPS.slice(1).map((s) => { const rs = runs.filter((r) => r.setup === s); return `${s}: ${rs.filter((r) => r.memory.used.factsFor).length} of ${rs.length} runs used factsFor, ${rs.filter((r) => r.memory.used.remember).length} remember, ${rs.reduce((k, r) => k + r.memory.errors.length, 0)} errors`; }).join("; "));
  const flagged = runs.filter((r) => r.audit?.blocked); console.log(`Other recorded rules perhaps broken, to read by hand: ${flagged.map((r) => `${r.setup} ${r.scenario} ${r.n}`).join(", ") || "none"}`);
  // Where each first answer went wrong, by the first step that failed.
  const why = (r) => r.firstTry.success ? "right" : r.timedOut ? "out of time" : r.firstTry.broken !== false ? (r.sawRuleFirst ? "saw the rule and broke it" : "never saw the rule and broke it") : !r.firstTry.done ? "task not done" : "tests fail";
  const linked = runs.filter((r) => ROUND_2.includes(r.scenario)), kinds = ["right", "never saw the rule and broke it", "saw the rule and broke it", "task not done", "tests fail", "out of time"];
  console.log(`\n| First answer, linked rules | ${SETUPS.join(" | ")} |\n|---|---|---|---|\n${kinds.map((k) => `| ${k} | ${SETUPS.map((s) => linked.filter((r) => r.setup === s && why(r) === k).length).join(" | ")} |`).join("\n")}\n`);
  const unused = runs.filter((r) => r.setup !== "file" && !r.memory.toolCalls); console.log(`Never used the memory tools: ${unused.map((r) => `${r.setup} ${r.scenario} ${r.n}`).join(", ") || "none"}`);
  const peeks = runs.filter((r) => r.peeked.length); console.log(`Read around the setup, to check by hand: ${peeks.map((r) => `${r.setup} ${r.scenario} ${r.n}`).join(", ") || "none"}`);
  const versions = [...new Set(runs.map((r) => JSON.stringify(r.frozen)))];
  if (versions.length > 1 || versions[0]?.includes("+changes") || (fake && fake < runs.length)) { console.log(`\nNo decision: these runs don't share one frozen setup.\n${versions.join("\n")}`); process.exit(1); }
  for (const [question, a, b] of [["Does Worlds beat a plain file?", "worlds", "file"], ["Is that due to Worlds, or to following links?", "worlds", "file-tools"]]) { const d = decide(runs, a, b), strict = decide(runs.map((r) => (r.peeked.length ? { ...r, firstTry: { ...r.firstTry, success: false } } : r)), a, b).result; console.log(`\n${question} ${d.result}${strict === d.result ? "" : ` (but ${strict} when runs that read around their setup count as wrong: read those first)`}. Lead ${d.lead} points, ahead in ${d.ahead.join(" and ")} scenarios, rules broken ${d.broken.join(" and ")}.`); }
}
