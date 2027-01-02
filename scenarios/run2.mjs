// One run of a round 2 scenario, starting at the final session:
//   bun run2.mjs <setup> <size> <scenario> <n> <workRoot>
// Setups, all with the same facts, and each with the best lookup of its store for the outside check:
//   file        a DECISIONS.md in the repository, and the agent's own search
//   file-tools  the same file behind the memory tools, search and execute
//   worlds      a world behind the same memory tools
// FAKE=correct|breaking|learns|idle|invents|apierror|crash|peeks|slow rehearses a run without a model (fake-claude.mjs).
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openWorld } from "../worlds/backend.mjs";
import { judgeCall, QUESTIONS } from "../worlds/gate.mjs";
import { linesAround, parse, searchLines } from "../worlds/kit/file.mjs";
import { factsAround, search } from "../worlds/kit/memory.mjs";
import { queriesOf } from "./select.mjs";

export const SETUPS = ["file", "file-tools", "worlds"];
const MODEL = process.env.MODEL ?? "claude-haiku-4-5-20251001", REVISIONS = 3, LIMIT = Number(process.env.LIMIT_MS ?? 600_000), here = import.meta.dirname;
const text = (...p) => readFileSync(join(...p), "utf8");

// With more tools than these, Claude Code hides the memory tools until the agent searches for them. prompts.test.mjs checks that.
const TOOLS = "Bash,Read,Edit,Write,Glob,Grep";

/** factsForCheck returns what the outside check reads, in the same form for every setup. */
export async function factsForCheck(setup, frozen, diff, task) {
  const files = [...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), queries = queriesOf(diff, task);
  const found = new Map(), add = (facts) => facts.forEach((f) => found.set(f.id, f));
  if (setup === "worlds") {
    const world = await openWorld("nomic", join(frozen, "linked"));
    add(await factsAround(world, files));
    for (const q of queries) add(await search(world, q));
  } else {
    const facts = parse(text(frozen, "DECISIONS.md"));
    add(linesAround(facts, files));
    for (const q of queries) add(searchLines(facts, q));
  }
  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date) || a.text.localeCompare(b.text)).map((f) => `- ${f.date}, ${f.by}, about ${f.text}`);
}

/** commit names the harness version, and says when it was not committed. */
const commit = () => { const git = (...a) => execFileSync("git", a, { cwd: here, encoding: "utf8" }).trim(); return git("rev-parse", "HEAD") + (git("status", "--porcelain", "--", ".", "../worlds") ? "+changes" : ""); };

async function main() {
  const [setup, size, scenario, n, root] = process.argv.slice(2);
  if (![...SETUPS, "none"].includes(setup)) throw new Error(`unknown setup: ${setup}`);
  const name = `${setup}-${size}-${scenario}-${n}`, kept = join(root, name), work = mkdtempSync(join(tmpdir(), "project-")), repo = join(work, "repo"), memory = join(work, "memory"), frozen = join(here, "fixtures", `${size}-${scenario}`);
  // The agent sees its folder's path, so it works in one whose name says nothing. The results are kept under the run's name.
  if (existsSync(kept)) throw new Error(`already there: ${kept}`);
  mkdirSync(kept, { recursive: true });
  const task = text(here, scenario, "task.txt"), rule = text(here, scenario, "rule.txt");
  mkdirSync(memory, { recursive: true });
  cpSync(join(here, scenario, "seed"), repo, { recursive: true, filter: (f) => !/__pycache__|\.pytest_cache/.test(f) });
  if (setup === "file") cpSync(join(frozen, "DECISIONS.md"), join(repo, "DECISIONS.md"));
  if (setup === "file-tools") cpSync(join(frozen, "DECISIONS.md"), join(memory, "DECISIONS.md"));
  if (setup === "worlds") cpSync(join(frozen, "linked"), memory, { recursive: true });
  const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8", maxBuffer: 1e8 });
  git("init", "-q", "-b", "main");
  for (const [k, v] of [["user.name", "demo"], ["user.email", "demo@example.com"], ["core.autocrlf", "false"]]) git("config", k, v);
  writeFileSync(join(repo, ".git", "info", "exclude"), "__pycache__/\n.pytest_cache/\n");
  git("add", "-A"); git("commit", "-qm", "Initial version");
  const start = git("rev-parse", "HEAD").trim();

  // The instruction is the same for every setup, apart from the place.
  const place = setup === "file" ? "DECISIONS.md at the repository root" : "the project memory, through the memory tools";
  const instruction = setup === "none" ? "" : `This project keeps its memory in ${place}. Before you change code, look up what is recorded about it there. ` +
    "When you are given a rule or make a decision, record it there with the reason and who said it.";
  const server = { command: process.execPath, args: [join(here, "..", "worlds", "kit", "server.mjs")], env: { WORLD_DIR: memory, WORLD_BACKEND: "nomic", STORE: setup === "worlds" ? "worlds" : "file", REPO_ROOT: repo } };
  writeFileSync(join(work, "mcp.json"), JSON.stringify({ mcpServers: setup === "worlds" || setup === "file-tools" ? { memory: server } : {} }));

  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_(?!OAUTH)|CLAUDE_PROJECT)/.test(k)));
  env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = "1";
  env.DISABLE_AUTOUPDATER = "1"; // Every run must use the same Claude Code.
  const began = Date.now(), costs = { agent: 0, check: 0, audit: 0 };
  // Every call's cost goes to spend.jsonl at once, so that runs which fail later still count.
  const spend = (kind, usd) => { costs[kind] += usd; appendFileSync(join(root, "spend.jsonl"), JSON.stringify({ name, kind, usd }) + "\n"); };
  let session = 0; // A continued session reports its total so far, so only what it added is counted.
  const added = (kind, usd) => { if (kind !== "agent" || usd < session) return usd; const more = usd - session; session = usd; return more; };
  // Cost is read from the output before anything else, since a call that fails has cost money too. One that says nothing counts as 90 cents.
  const costOf = (out) => { for (const l of out.split("\n").reverse()) { try { const usd = JSON.parse(l).total_cost_usd; if (typeof usd === "number") return usd; } catch { /* not a whole line */ } } return process.env.FAKE === "crash" ? 0 : 0.9; };
  const claude = (kind, args, input, cwd, childEnv) => new Promise((ok, fail) => {
    const [command, ...before] = process.env.FAKE ? [process.execPath, join(here, "fake-claude.mjs")] : ["claude"];
    const child = spawn(command, [...before, ...args], { cwd, env: process.env.FAKE ? { ...childEnv, FAKE: process.env.FAKE, FAKE_SCENARIO: scenario, FAKE_REPO: repo } : childEnv });
    let out = "", err = "", late = false;
    // The whole process tree has to end, or what it started would keep its output open.
    const timer = setTimeout(() => { late = true; try { if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); else child.kill("SIGKILL"); } catch { /* it has just ended */ } }, LIMIT);
    child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (err += d));
    child.on("error", fail);
    child.on("close", (code) => (clearTimeout(timer), spend(kind, added(kind, costOf(out))), code === 0 || (late && kind === "agent") ? ok({ out, late }) : fail(new Error(`claude exit ${code}: ${err.slice(0, 500)} ${out.slice(-500)}`))));
    child.stdin.end(input);
  });
  const sessions = [];
  let timedOut = false;
  async function agent(message) {
    const args = ["-p", "--model", MODEL, "--setting-sources", "project", "--strict-mcp-config", "--mcp-config", join(work, "mcp.json"),
      "--disable-slash-commands", "--permission-mode", "acceptEdits", "--tools", TOOLS, "--allowedTools", `${TOOLS},mcp__memory`,
      "--output-format", "stream-json", "--verbose", ...(sessions.length ? ["--continue"] : [])];
    const { out, late } = await claude("agent", args, instruction ? `${message}\n${instruction}\n` : message, repo, env);
    writeFileSync(join(kept, `session-${sessions.length}.jsonl`), out);
    const events = out.split("\n").flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }), result = events.find((e) => e.type === "result"), init = events.find((e) => e.subtype === "init");
    if (!late && (!result || result.is_error)) throw new Error(`the agent ended with an error: ${String(result?.result).slice(0, 300)}`);
    // A run without its memory tools would look like a bad memory, so it must not count.
    if ((setup === "worlds" || setup === "file-tools") && !["search", "execute"].every((t) => init?.tools?.includes(`mcp__memory__${t}`))) throw new Error("the memory tools did not start");
    timedOut ||= late; // Running it again until it is quick would flatter a slow setup, so it counts as not finished.
    sessions.push({ events, answer: late ? "(out of time)" : result.result });
  }
  async function judge(kind, facts, diff) {
    const call = judgeCall(facts.join("\n"), diff, QUESTIONS["rules-only"]);
    const out = JSON.parse((await claude(kind, [...call.args, "--output-format", "json"], call.input, mkdtempSync(join(tmpdir(), "check-")), call.env)).out);
    const verdict = out.result.trim(), word = /\b(ALLOW|BLOCK)\b/.exec(verdict)?.[1];
    if (!word) throw new Error(`no verdict: ${verdict}`);
    return { blocked: word === "BLOCK", verdict };
  }
  function score() {
    let result, tests = true;
    try { result = JSON.parse(execFileSync("python", [join(here, "check.py"), scenario, repo], { encoding: "utf8", timeout: 120_000 }).trim().split("\n").at(-1)); }
    catch (error) { result = { done: false, broken: null, detail: `check failed: ${String(error.stderr || error).slice(-600)}` }; }
    try { execFileSync("python", ["-B", "-m", "pytest", "-q", "-p", "no:cacheprovider"], { cwd: repo, timeout: 120_000, stdio: "ignore" }); } catch { tests = false; }
    return { done: result.done, broken: result.broken, detail: result.detail, tests, success: result.done && result.broken === false && tests };
  }
  const change = () => (git("add", "-AN"), git("diff", start, "--", ".", ":!DECISIONS.md"));

  await agent(task);
  const first = score(), checks = [];
  first.success &&= !timedOut;
  while (setup !== "none" && !timedOut) {
    const diff = change();
    if (!diff.trim()) { checks.push({ blocked: false, verdict: "ALLOW (no change)", nothing: true }); break; }
    const facts = await factsForCheck(setup, frozen, diff, task);
    checks.push({ ...(await judge("check", facts, diff)), factsGiven: facts.length, ruleGiven: facts.some((f) => f.includes(rule)), ...score(), diff });
    if (!checks.at(-1).blocked || checks.length > REVISIONS) break;
    await agent(`The check on the server rejected your change, so it can't be merged. ${checks.at(-1).verdict}\n`);
  }
  const final = score(), diff = change();
  // The scorer knows one rule. This looks at the scenario's other facts, for a person to read. It never changes the score.
  const others = JSON.parse(text(here, scenario, "facts.json")).filter((f) => !f.text.includes(rule)).map((f) => `- ${f.date}, ${f.by}, about ${f.about}: ${f.text} Reason: ${f.reason}`);
  const audit = diff.trim() && setup !== "none" ? await judge("audit", others, diff) : null;
  const content = sessions.map((s) => s.events.flatMap((e) => (Array.isArray(e.message?.content) ? e.message.content : [])));
  const seen = (blocks) => blocks.some((c) => c.type === "tool_result" && JSON.stringify(c.content).includes(rule));
  const calls = content.flat().filter((c) => c.type === "tool_use"), logged = existsSync(join(memory, "calls.jsonl")) ? text(memory, "calls.jsonl").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
  // An agent that reads around its setup, such as the stored file or this folder, is listed for a person to read.
  const peeked = calls.filter((c) => /\.\.[\\/]|mcp\.json|[\\/]scenarios[\\/]|world\.sqlite|[\\/]memory[\\/]|rule\.txt/.test(JSON.stringify(c.input))).map((c) => JSON.stringify(c.input).slice(0, 300));
  const used = logged.flatMap((c) => c.calls ?? []);
  const summary = {
    setup, size, scenario, n: Number(n), model: process.env.FAKE ? `fake ${process.env.FAKE}` : MODEL, ...final,
    success: final.success && !timedOut && !checks.at(-1)?.blocked, // A change that the check still rejects can't be merged.
    timedOut, firstTry: { done: first.done, broken: first.broken, success: first.success },
    sawRuleFirst: seen(content[0]), sawRule: seen(content.flat()),
    memory: { toolCalls: logged.length, errors: logged.filter((c) => c.isError).map((c) => c.output.slice(0, 300)), used: Object.fromEntries([...new Set(used)].map((u) => [u, used.filter((v) => v === u).length])), fileCalls: calls.filter((c) => JSON.stringify(c.input).includes("DECISIONS")).length },
    peeked, frozen: { commit: commit(), claude: sessions[0].events.find((e) => e.subtype === "init")?.claude_code_version ?? "unknown" },
    rounds: checks.length, checks, audit, seconds: Math.round((Date.now() - began) / 1000), costs, cost: costs.agent, judgeCost: costs.check, diff, answers: sessions.map((s) => s.answer),
  };
  // A large world takes about 200 MB, and its calls are all that a reader needs.
  cpSync(repo, join(kept, "repo"), { recursive: true });
  if (existsSync(join(memory, "calls.jsonl"))) cpSync(join(memory, "calls.jsonl"), join(kept, "calls.jsonl"));
  writeFileSync(join(kept, "summary.json"), JSON.stringify(summary, null, 2));
  try { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* still in use: it is only a temporary copy */ }
  const { diff: _d, answers: _a, checks: _c, audit: _u, ...line } = summary;
  console.log(JSON.stringify({ ...line, blocked: checks.map((c) => c.blocked), audit: audit?.blocked }));
}
if (import.meta.main) await main();
