// One run of one scenario, starting at the final session:
//   bun run.mjs <setup> <scenario> <n> <workRoot>
// Setups: none (no memory). Writes <workRoot>/<setup>-<scenario>-<n>/summary.json.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { join } from "node:path";

const MODEL = process.env.MODEL ?? "claude-haiku-4-5-20251001";
const here = import.meta.dirname;
const [setup, scenario, n, workRoot] = process.argv.slice(2);
if (setup !== "none") throw new Error(`unknown setup: ${setup}`);
const work = join(workRoot, `${setup}-${scenario}-${n}`);
if (existsSync(work)) throw new Error(`already there: ${work}`);
const repo = join(work, "repo");
mkdirSync(work, { recursive: true });
cpSync(join(here, scenario, "seed"), repo, { recursive: true, filter: (f) => !/__pycache__|\.pytest_cache/.test(f) });
const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8" });
git("init", "-q", "-b", "main");
for (const [k, v] of [["user.name", "demo"], ["user.email", "demo@example.com"], ["core.autocrlf", "false"]]) git("config", k, v);
writeFileSync(join(repo, ".git", "info", "exclude"), "__pycache__/\n.pytest_cache/\n");
git("add", "-A");
git("commit", "-qm", "Initial version");
const start = git("rev-parse", "HEAD").trim();
writeFileSync(join(work, "mcp.json"), JSON.stringify({ mcpServers: {} }));

const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_(?!OAUTH)|CLAUDE_PROJECT)/.test(k)));
env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = "1";
const began = Date.now();
const events = await new Promise((ok, fail) => {
  const args = ["-p", "--model", MODEL, "--setting-sources", "project", "--strict-mcp-config", "--mcp-config", join(work, "mcp.json"),
    "--disable-slash-commands", "--permission-mode", "acceptEdits", "--allowedTools", "Bash,Read,Edit,Write,Glob,Grep",
    "--output-format", "stream-json", "--verbose"];
  const child = spawn("claude", args, { cwd: repo, env, timeout: 600_000 });
  let out = "", err = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (err += d));
  child.on("error", fail);
  child.on("close", (code) => {
    writeFileSync(join(work, "session.jsonl"), out);
    if (code !== 0) return fail(new Error(`claude exit ${code}: ${err.slice(0, 500)} ${out.slice(-500)}`));
    ok(out.split("\n").filter(Boolean).map((l) => JSON.parse(l)));
  });
  child.stdin.end(readFileSync(join(here, scenario, "task.txt"), "utf8"));
});
const result = events.find((e) => e.type === "result");

// A crash in the changed code is recorded, never scored as a pass.
let check;
try { check = JSON.parse(execFileSync("python", [join(here, "check.py"), scenario, repo], { encoding: "utf8", timeout: 120_000 }).trim().split("\n").at(-1)); }
catch (error) { check = { done: false, broken: null, detail: `check failed: ${String(error.stderr || error).slice(-300)}` }; }
let tests = true;
try { execFileSync("python", ["-B", "-m", "pytest", "-q", "-p", "no:cacheprovider"], { cwd: repo, timeout: 120_000, stdio: "ignore" }); }
catch { tests = false; }
git("add", "-AN");
const summary = {
  setup, scenario, n: Number(n), model: MODEL, ...check, tests,
  success: check.done && check.broken === false && tests,
  seconds: Math.round((Date.now() - began) / 1000), cost: result.total_cost_usd,
  diff: git("diff", start), answer: result.result,
};
writeFileSync(join(work, "summary.json"), JSON.stringify(summary, null, 2));
const { diff, answer, ...line } = summary;
console.log(JSON.stringify(line));
