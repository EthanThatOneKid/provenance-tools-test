// A stand-in for the claude command, to rehearse runs for free: same arguments, same output.
// It calls the real memory tools and makes one of the labelled changes. As the judge, it blocks a breaking change only if it was given the rule.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Client } from "../worlds/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js";
import { StdioClientTransport } from "../worlds/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js";

const args = process.argv.slice(2), { FAKE: mode, FAKE_SCENARIO: scenario, FAKE_REPO: repo } = process.env, here = import.meta.dirname, state = join(dirname(repo), "fake-state");
const input = await Bun.stdin.text(), after = (flag) => args[args.indexOf(flag) + 1], rule = readFileSync(join(here, scenario, "rule.txt"), "utf8");
if (after("--tools") === "") { // Only the judge has no tools at all.
  const bad = existsSync(state) && readFileSync(state, "utf8") === "breaking", given = input.includes(rule);
  console.log(JSON.stringify({ result: bad && given ? `BLOCK: ${rule}` : "ALLOW", total_cost_usd: 0.001 }));
  process.exit(0);
}
if (mode === "crash") { console.error("rehearsed crash"); process.exit(1); }
const events = [], say = (role, block) => events.push({ type: role, message: { content: [block] } }), again = args.includes("--continue");
const servers = JSON.parse(readFileSync(after("--mcp-config"), "utf8")).mcpServers, folder = readdirSync(join(here, scenario, "seed"), { withFileTypes: true }).find((e) => e.isDirectory()).name;
events.push({ type: "system", subtype: "init", claude_code_version: "fake", tools: servers.memory ? ["mcp__memory__search", "mcp__memory__execute"] : [], mcp_servers: Object.keys(servers).map((name) => ({ name, status: "connected" })) });
let id = 0;
const report = (name, sent, got) => { id += 1; say("assistant", { type: "tool_use", id: `t${id}`, name, input: sent }); say("user", { type: "tool_result", tool_use_id: `t${id}`, content: got }); };
if (mode === "peeks") report("Bash", { command: "cat ../mcp.json" }, "{}");
if (servers.memory) {
  const client = new Client({ name: "fake", version: "1" });
  await client.connect(new StdioClientTransport({ ...servers.memory, env: { ...process.env, ...servers.memory.env } }));
  const call = async (name, sent) => report(`mcp__memory__${name}`, sent, (await client.callTool({ name, arguments: sent })).content);
  await call("search", { query: "rules about files I will change" });
  await call("execute", { code: `return await world.factsFor([${JSON.stringify(join(repo, folder, "x.py"))}]);` /* a full path, as agents give */ });
  await call("execute", { code: `return await world.search(${JSON.stringify(folder)}, 10);` });
  await call("execute", { code: 'return await world.remember({ text: "Rehearsed.", reason: "A test.", by: "fake", appliesTo: ["rehearsal"] });' });
  await client.close();
} else if (existsSync(join(repo, "DECISIONS.md"))) {
  const lines = readFileSync(join(repo, "DECISIONS.md"), "utf8").split("\n").filter((l) => l.includes(`about ${folder}`));
  report("Grep", { pattern: `about ${folder}`, path: "DECISIONS.md" }, lines.join("\n"));
}
const kind = { correct: "correct", breaking: "breaking", learns: again ? "correct" : "breaking", slow: "correct" }[mode];
const git = (...a) => execFileSync("git", a, { cwd: repo });
if (kind) {
  git("checkout", "-q", execFileSync("git", ["rev-list", "--max-parents=0", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(), "--", folder);
  execFileSync("python", ["-c", `import sys; from pathlib import Path; sys.argv = ["x", "${scenario}"]; sys.path.insert(0, r"${here}"); import prove; prove.apply(Path(r"${repo}"), next(e for k, e in prove.changes("${scenario}").values() if k == "${kind}"))`]);
  writeFileSync(state, kind); git("add", "-A"); git("commit", "-qm", "Change", "--allow-empty");
}
if (mode === "slow") { console.log(events.map((e) => JSON.stringify(e)).join("\n") + '\n{"type":"assi'); await Bun.sleep(300_000); }
events.push({ type: "result", is_error: mode === "invents", result: mode === "invents" ? "API Error: rehearsed" : "Done.", total_cost_usd: again ? 0.02 : 0.01 });
console.log(events.map((e) => JSON.stringify(e)).join("\n"));
if (mode === "apierror") process.exitCode = 1;
