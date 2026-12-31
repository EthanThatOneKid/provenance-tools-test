// Judges every saved first change on the large record twice: with all facts, and with
// what Worlds search returns. bun rejudge.mjs <workRoot> <out.jsonl> [atOnce]. Resumes from <out.jsonl>.
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { judgeCall, QUESTIONS } from "../worlds/gate.mjs";
import { factsOf, SCENARIOS, toMarkdown } from "./facts.mjs";
import { openWorld, queriesOf, selectFacts } from "./select.mjs";

const [root, out, atOnce = "2"] = process.argv.slice(2), here = import.meta.dirname;
const text = (s, f) => readFileSync(join(here, s, f), "utf8");
const worlds = Object.fromEntries(await Promise.all(SCENARIOS.map(async (s) => [s, await openWorld("nomic", join(here, "fixtures", `large-${s}`, "world"))])));
const read = () => (existsSync(out) ? readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const done = new Set(read().map((r) => `${r.run}|${r.facts}`));
const jobs = [];
for (const run of readdirSync(root).filter((d) => d.includes("-large-") && !d.includes("unfinished") && existsSync(join(root, d, "summary.json")))) {
  const s = JSON.parse(readFileSync(join(root, run, "summary.json"), "utf8"));
  const diff = s.checks[0]?.diff ?? s.diff, broken = s.firstTry.broken;
  if (!diff.trim() || broken === null) continue;
  const found = (await selectFacts(worlds[s.scenario], queriesOf(diff, text(s.scenario, "task.txt")))).join("\n");
  for (const [facts, lines] of [["all", toMarkdown(factsOf(s.scenario, "large"))], ["search", found]])
    if (!done.has(`${run}|${facts}`)) jobs.push({ run, scenario: s.scenario, facts, broken, ruleGiven: lines.includes(text(s.scenario, "rule.txt")), lines, diff });
}
console.log(`${jobs.length} judgments to do`);
const cwd = mkdtempSync(join(tmpdir(), "rejudge-"));
const ask = ({ lines, diff }) => new Promise((ok, fail) => {
  const { args, env, input } = judgeCall(lines, diff, QUESTIONS["rules-only"]);
  const child = spawn("claude", [...args, "--output-format", "json"], { cwd, env, timeout: 180_000 });
  let t = "";
  child.stdout.on("data", (d) => (t += d));
  child.on("error", fail);
  child.on("close", (code) => { try { ok(JSON.parse(t)); } catch { fail(new Error(`exit ${code}: ${t.slice(0, 300)}`)); } });
  child.stdin.end(input);
});
await Promise.all(Array.from({ length: Number(atOnce) }, async () => {
  for (let job; (job = jobs.shift()); ) {
    try {
      const answer = await ask(job), word = /\b(ALLOW|BLOCK)\b/.exec(answer.result)?.[1];
      if (!word) throw new Error(`no verdict: ${answer.result}`);
      const { lines, diff, ...rest } = job;
      appendFileSync(out, JSON.stringify({ ...rest, blocked: word === "BLOCK", verdict: answer.result, cost: answer.total_cost_usd }) + "\n");
    } catch (error) { console.log("no verdict:", job.run, job.facts, String(error).slice(0, 200)); }
  }
}));
for (const facts of ["all", "search"]) {
  const rows = read().filter((r) => r.facts === facts), bad = rows.filter((r) => r.broken), good = rows.filter((r) => !r.broken);
  console.log(`${facts}: caught ${bad.filter((r) => r.blocked).length} of ${bad.length}; wrongly rejected ${good.filter((r) => r.blocked).length} of ${good.length}; rule given ${rows.filter((r) => r.ruleGiven).length} of ${rows.length}`);
}
console.log(`$${read().reduce((s, r) => s + r.cost, 0).toFixed(2)}`);
