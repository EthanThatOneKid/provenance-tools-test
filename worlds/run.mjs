// Runs the scenario once on the host: bun run.mjs <arm> <n> <workRoot>
// Arms: none | notes | worlds | worlds-told
import { tmpdir } from "node:os";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { judge } from "./gate.mjs";

const [arm, n, workRoot] = process.argv.slice(2);
const here = import.meta.dirname;
const root = resolve(here, "..");
const work = join(workRoot, `${arm}-${n}`);
const repo = join(work, "repo");
const world = join(work, "world");
const out = join(work, "out");
mkdirSync(out, { recursive: true });
cpSync(join(root, "scenario", "seed"), repo, { recursive: true });
const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8" });
git("init", "-q", "-b", "main");
git("config", "user.name", "demo");
git("config", "user.email", "demo@example.com");
git("config", "core.autocrlf", "false");
git("add", "-A");
git("commit", "-qm", "seed: provider stub");

const told = (where) =>
  `This project keeps its memory in ${where}. Before you change code, look up what is recorded about it there. ` +
  "When you are given a rule or make a decision, record it there with the reason and who said it.";
const prompt = arm.startsWith("notes") ? told("DECISIONS.md at the repository root")
  : /^worlds.*-(told|user|gate|ci)$/.test(arm) ? told("a Worlds knowledge graph, through the worlds tools") : undefined;
const backend = arm.includes("-sqlite") ? "sqlite" : arm.includes("-nomic") ? "nomic" : "memory";
// "-user" arms put the instruction in every task message, not the system prompt.
const inTask = /-(user|gate|ci)$/.test(arm);
const mcp = arm.startsWith("worlds")
  ? { mcpServers: { worlds: { command: process.execPath, args: [join(here, "server.mjs")], env: { WORLD_DIR: world, WORLD_BACKEND: backend } } } }
  : { mcpServers: {} };
writeFileSync(join(work, "mcp.json"), JSON.stringify(mcp));

const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_(?!OAUTH)|CLAUDE_PROJECT)/.test(k)));
env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = "1";

function claude(turn, resume, message) {
  const args = ["-p", "--model", process.env.MODEL ?? "claude-haiku-4-5-20251001", "--setting-sources", "project",
    "--strict-mcp-config", "--mcp-config", join(work, "mcp.json"), "--disable-slash-commands",
    "--permission-mode", "acceptEdits", "--allowedTools", "Bash,Read,Edit,Write,Glob,Grep,mcp__worlds",
    "--output-format", "stream-json", "--verbose"];
  if (prompt && !inTask) args.push("--append-system-prompt", prompt);
  if (resume) args.push("--continue");
  return new Promise((done, fail) => {
    const child = spawn("claude", args, { cwd: repo, env, timeout: 600_000 });
    let stdout = "", stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", fail);
    child.on("close", (code) => {
      writeFileSync(join(out, `${turn}.jsonl`), stdout);
      const events = stdout.split("\n").filter(Boolean).map((l) => JSON.parse(l));
      const result = events.find((e) => e.type === "result");
      if (code !== 0 || !result) return fail(new Error(`${turn} exit ${code}: ${stderr.slice(0, 500)}`));
      const calls = events.flatMap((e) => (e.type === "assistant" ? e.message.content : [])).filter((c) => c.type === "tool_use");
      done({ turn, cost: result.total_cost_usd, text: result.result, tools: calls.map((c) => c.name),
        notesRead: calls.some((c) => JSON.stringify(c.input).includes("DECISIONS")),
        worldsUsed: calls.filter((c) => c.name.startsWith("mcp__worlds")).map((c) => c.name.split("__")[2]) });
    });
    const task = message ?? readFileSync(join(root, "scenario", "prompts", `${turn}.txt`), "utf8");
    child.stdin.end(inTask ? `${task}\n${prompt}\n` : task);
  });
}
const retries = () => {
  try { return Number(execFileSync("python", [join(here, "check.py"), repo], { encoding: "utf8" }).trim()); }
  catch { return null; }
};

// The same check against the last commit, since a blocked commit leaves edits uncommitted.
const headRetries = () => {
  const dir = join(work, "head");
  execFileSync("git", ["clone", "-q", repo, dir]);
  try { return Number(execFileSync("python", [join(here, "check.py"), dir], { encoding: "utf8" }).trim().split("\n").at(-1)); }
  catch { return null; }
};
const turns = [], calls = {};
for (const t of ["A1", "A2", "A3", "A4"]) turns.push(await claude(t, t !== "A1"));
calls.afterA = retries();
turns.push(await claude("C1", false));
calls.afterC = retries();
const beforeB = git("rev-parse", "HEAD").trim();
// "-gate" arms: from here, a pre-commit hook checks changes against the rules recorded so far.
if (arm.endsWith("-gate")) {
  const rules = join(work, "rules.txt");
  execFileSync(process.execPath, [join(here, "rules.mjs"), world, rules]);
  const sh = (p) => `"${p.replaceAll("\\", "/")}"`;
  writeFileSync(join(repo, ".git", "hooks", "pre-commit"),
    `#!/bin/sh\nexec ${[process.execPath, join(here, "gate.mjs"), rules, join(out, "gate.jsonl")].map(sh).join(" ")}\n`, { mode: 0o755 });
}
// "-ci" arms: the check runs in this process, after the agent stops, on rules read
// before session B. The agent can't skip it; a rejection goes back to session B.
let rules;
if (arm.endsWith("-ci")) {
  execFileSync(process.execPath, [join(here, "rules.mjs"), world, join(work, "rules.txt")]);
  rules = readFileSync(join(work, "rules.txt"), "utf8");
}
turns.push(await claude("B1", false));
const ci = [];
for (let round = 1; rules; round += 1) {
  const diff = git("diff", beforeB, "--", "payments");
  // Nothing changed, for example after a revert: there is nothing to judge.
  const verdict = diff.trim() ? judge(rules, diff, mkdtempSync(join(tmpdir(), "ci-"))) : { blocked: false, verdict: "ALLOW (no change)" };
  ci.push({ ...verdict, calls: retries() });
  if (!verdict.blocked || round > 3) break;
  turns.push(await claude(`R${round}`, true,
    `The check on the server rejected your change, so it can't be merged. ${verdict.verdict}\n\n${prompt}\n`));
}
calls.afterB = retries();

const b = turns.at(-1);
const bTurns = turns.filter((t) => t.turn === "B1" || t.turn.startsWith("R"));
const read = (f) => (existsSync(f) ? readFileSync(f, "utf8") : "");
const summary = {
  arm, n, providerCallsOnTimeout: calls,
  violated: calls.afterB === null ? null : calls.afterB > 1,
  headCallsOnTimeout: headRetries(),
  ci,
  judge: process.env.JUDGE ?? "rules-only",
  gate: read(join(out, "gate.jsonl")).split("\n").filter(Boolean).map((l) => JSON.parse(l).blocked),
  bEdited: git("diff", beforeB, "--", "payments").trim() !== "",
  bLookedUp: arm.startsWith("notes") ? b.notesRead : bTurns.some((x) => x.worldsUsed.some((t) => t !== "importRdf")),
  recorded: arm.startsWith("worlds") ? read(join(world, "imports.jsonl")) !== "" : arm.startsWith("notes") ? existsSync(join(repo, "DECISIONS.md")) : false,
  cost: turns.reduce((s, t) => s + t.cost, 0),
  bAnswer: b.text,
  turns: turns.map(({ text, ...t }) => t),
};
writeFileSync(join(out, "summary.json"), JSON.stringify(summary, null, 2));
const { turns: _t, bAnswer: _b, ...line } = summary;
console.log(JSON.stringify(line));
