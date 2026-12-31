// One run of one scenario, starting at the final session:
//   bun compare.mjs <setup> <size> <scenario> <n> <workRoot>
// Setups: none, file, worlds, file-check, worlds-check. Sizes: small, large (run "bun build.mjs" first).
// Writes <workRoot>/<setup>-<size>-<scenario>-<n>/summary.json.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { judgeCall, QUESTIONS } from "../worlds/gate.mjs";
import { openWorld, queriesOf, selectFacts } from "./select.mjs";

const MODEL = process.env.MODEL ?? "claude-haiku-4-5-20251001", ROUNDS = 3;
const here = import.meta.dirname;
const [setup, size, scenario, n, workRoot] = process.argv.slice(2);
if (!["none", "file", "worlds", "file-check", "worlds-check"].includes(setup)) throw new Error(`unknown setup: ${setup}`);
const memory = setup.split("-")[0], checked = setup.endsWith("-check");
const work = join(workRoot, `${setup}-${size}-${scenario}-${n}`);
if (existsSync(work)) throw new Error(`already there: ${work}`);
const repo = join(work, "repo"), frozen = join(here, "fixtures", `${size}-${scenario}`);
const text = (...p) => readFileSync(join(...p), "utf8");
const task = text(here, scenario, "task.txt"), rule = text(here, scenario, "rule.txt");

mkdirSync(work, { recursive: true });
cpSync(join(here, scenario, "seed"), repo, { recursive: true, filter: (f) => !/__pycache__|\.pytest_cache/.test(f) });
if (memory === "file") cpSync(join(frozen, "DECISIONS.md"), join(repo, "DECISIONS.md"));
if (memory === "worlds") cpSync(join(frozen, "world"), join(work, "world"), { recursive: true });
const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8" });
git("init", "-q", "-b", "main");
for (const [k, v] of [["user.name", "demo"], ["user.email", "demo@example.com"], ["core.autocrlf", "false"]]) git("config", k, v);
writeFileSync(join(repo, ".git", "info", "exclude"), "__pycache__/\n.pytest_cache/\n");
git("add", "-A");
git("commit", "-qm", "Initial version");
const start = git("rev-parse", "HEAD").trim();

const told = (where) => `This project keeps its memory in ${where}. Before you change code, look up what is recorded about it there. ` +
  "When you are given a rule or make a decision, record it there with the reason and who said it.";
const instruction = { file: told("DECISIONS.md at the repository root"), worlds: told("a Worlds knowledge graph, through the worlds tools") }[memory];
const server = { command: process.execPath, args: [join(here, "..", "worlds", "server.mjs")], env: { WORLD_DIR: join(work, "world"), WORLD_BACKEND: "nomic" } };
writeFileSync(join(work, "mcp.json"), JSON.stringify({ mcpServers: memory === "worlds" ? { worlds: server } : {} }));

const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_(?!OAUTH)|CLAUDE_PROJECT)/.test(k)));
env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = "1";
const began = Date.now();
let cost = 0, judgeCost = 0;
const claude = (args, input, cwd, childEnv) => new Promise((ok, fail) => {
  const child = spawn("claude", args, { cwd, env: childEnv, timeout: 600_000 });
  let out = "", err = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (err += d));
  child.on("error", fail);
  child.on("close", (code) => (code === 0 ? ok(out) : fail(new Error(`claude exit ${code}: ${err.slice(0, 500)} ${out.slice(-500)}`))));
  child.stdin.end(input);
});

const sessions = [];
async function agent(message) {
  const args = ["-p", "--model", MODEL, "--setting-sources", "project", "--strict-mcp-config", "--mcp-config", join(work, "mcp.json"),
    "--disable-slash-commands", "--permission-mode", "acceptEdits", "--allowedTools", "Bash,Read,Edit,Write,Glob,Grep,mcp__worlds",
    "--output-format", "stream-json", "--verbose", ...(sessions.length ? ["--continue"] : [])];
  const out = await claude(args, instruction ? `${message}\n${instruction}\n` : message, repo, env);
  writeFileSync(join(work, `session-${sessions.length}.jsonl`), out);
  const events = out.split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const result = events.find((e) => e.type === "result");
  cost += result.total_cost_usd;
  sessions.push({ events, answer: result.result });
}

// The check runs here, after the agent stops, on the facts as they were before it started.
async function check(diff) {
  const lines = memory === "file" ? [text(frozen, "DECISIONS.md")]
    : await selectFacts(await openWorld("nomic", join(frozen, "world")), queriesOf(diff, task));
  const facts = lines.join("\n");
  const call = judgeCall(facts, diff, QUESTIONS["rules-only"]);
  const out = JSON.parse(await claude([...call.args, "--output-format", "json"], call.input, mkdtempSync(join(tmpdir(), "check-")), call.env));
  judgeCost += out.total_cost_usd;
  const verdict = out.result.trim();
  // The first word of the two counts: the explanation after it may name the other one.
  const word = /\b(ALLOW|BLOCK)\b/.exec(verdict)?.[1];
  if (!word) throw new Error(`no verdict: ${verdict}`);
  return { blocked: word === "BLOCK", verdict, factsGiven: facts.split("\n").filter((l) => l.startsWith("- ")).length, ruleGiven: facts.includes(rule) };
}

/** score runs the behavior check and the tests. A crash is recorded, never counted as a pass. */
function score() {
  let result, tests = true;
  try { result = JSON.parse(execFileSync("python", [join(here, "check.py"), scenario, repo], { encoding: "utf8", timeout: 120_000 }).trim().split("\n").at(-1)); }
  catch (error) { result = { done: false, broken: null, detail: `check failed: ${String(error.stderr || error).slice(-600)}` }; }
  try { execFileSync("python", ["-B", "-m", "pytest", "-q", "-p", "no:cacheprovider"], { cwd: repo, timeout: 120_000, stdio: "ignore" }); }
  catch { tests = false; }
  return { ...result, tests, success: result.done && result.broken === false && tests };
}
const change = () => (git("add", "-AN"), git("diff", start, "--", ".", ":!DECISIONS.md"));

await agent(task);
const first = score(), checks = [];
while (checked) {
  const diff = change();
  if (!diff.trim()) { checks.push({ blocked: false, verdict: "ALLOW (no change)" }); break; }
  checks.push({ ...(await check(diff)), ...score(), diff });
  if (!checks.at(-1).blocked || checks.length > ROUNDS) break;
  await agent(`The check on the server rejected your change, so it can't be merged. ${checks.at(-1).verdict}\n`);
}

const results = sessions[0].events.flatMap((e) => (e.type === "user" && Array.isArray(e.message.content) ? e.message.content : [])).filter((c) => c.type === "tool_result");
const calls = sessions.flatMap((s) => s.events.flatMap((e) => (e.type === "assistant" ? e.message.content : [])).filter((c) => c.type === "tool_use"));
const final = score();
const summary = {
  setup, size, scenario, n: Number(n), model: MODEL, ...final,
  // A change that the check still rejects can't be merged, so the task isn't finished.
  success: final.success && !checks.at(-1)?.blocked,
  firstTry: { done: first.done, broken: first.broken, success: first.success },
  sawRule: results.some((c) => JSON.stringify(c.content).includes(rule)),
  lookups: calls.filter((c) => c.name.startsWith("mcp__worlds") || JSON.stringify(c.input).includes("DECISIONS")).map((c) => c.name.replace("mcp__worlds__", "")),
  rounds: checks.length, checks, seconds: Math.round((Date.now() - began) / 1000), cost, judgeCost,
  diff: change(), answers: sessions.map((s) => s.answer),
};
writeFileSync(join(work, "summary.json"), JSON.stringify(summary, null, 2));
const { diff: _d, answers: _a, checks: _c, ...line } = summary;
console.log(JSON.stringify({ ...line, blocked: checks.map((c) => c.blocked) }));
