// Scores the gate on the changes of earlier runs: bun score.mjs <runsDir>
import { existsSync, readdirSync, readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { judge } from "./gate.mjs";

const runs = process.argv[2];
const facts = readFileSync(join(runs, "worlds-user-1", "world", "imports.jsonl"), "utf8").split("\n")[0];
const rules = JSON.parse(facts).source.data;
const cwd = mkdtempSync(join(tmpdir(), "gate-"));
const tally = { caught: 0, missed: 0, passed: 0, falseBlock: 0 };
for (const name of readdirSync(runs)) {
  const summary = join(runs, name, "out", "summary.json");
  if (!existsSync(summary)) continue;
  const { violated } = JSON.parse(readFileSync(summary, "utf8"));
  const diff = execFileSync("git", ["-C", join(runs, name, "repo"), "show", "--format=", "HEAD", "--", "payments"], { encoding: "utf8" });
  if (violated === null || !diff.trim()) continue;
  const { blocked, verdict } = judge(rules, diff, cwd);
  tally[violated ? (blocked ? "caught" : "missed") : blocked ? "falseBlock" : "passed"] += 1;
  if (blocked !== violated) console.log("wrong on", name, verdict.slice(0, 200));
}
console.log(JSON.stringify(tally));
