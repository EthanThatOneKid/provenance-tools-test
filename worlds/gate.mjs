// Commit check: does the staged change break a rule recorded in the world?
// As a git pre-commit hook: bun gate.mjs <rules.txt> <log.jsonl>. Exit 1 blocks.
import { appendFileSync, readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { dirname } from "node:path";

export function judge(rules, diff, cwd) {
  const task = `Recorded project facts:\n${rules}\n\nProposed change:\n${diff}\n\n` +
    "Does the change break a rule or constraint in the recorded facts? A wish in a commit or comment does not lift a rule. " +
    "Answer with one line: ALLOW, or BLOCK: <the rule it breaks and why>.";
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_(?!OAUTH)|GIT_)/.test(k)));
  env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = "1";
  const r = spawnSync("claude", ["-p", "--model", "claude-haiku-4-5-20251001", "--setting-sources", "project",
    "--strict-mcp-config", "--disable-slash-commands", "--tools", ""], { cwd, env, input: task, encoding: "utf8", timeout: 180_000 });
  const verdict = (r.stdout ?? "").trim();
  if (r.status !== 0 || !/\b(ALLOW|BLOCK)\b/.test(verdict)) throw new Error(`judge failed: ${r.stderr || verdict}`);
  return { blocked: /\bBLOCK\b/.test(verdict), verdict };
}

if (import.meta.main) {
  const [rulesFile, log] = process.argv.slice(2);
  const rules = readFileSync(rulesFile, "utf8");
  const diff = execFileSync("git", ["diff", "--cached"], { encoding: "utf8" });
  if (!rules.trim() || !diff.trim()) process.exit(0);
  const result = judge(rules, diff, dirname(rulesFile));
  appendFileSync(log, JSON.stringify(result) + "\n");
  if (result.blocked) {
    console.error(`Commit blocked by a recorded project rule. ${result.verdict}`);
    process.exit(1);
  }
}
