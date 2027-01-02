// bun test prompts   What the model would really receive. Runs the real Claude Code against a stand-in for the model on this computer. Free.
import { expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const here = import.meta.dirname, dir = mkdtempSync(join(tmpdir(), "prompts-")), seen = [];
const api = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(r) {
  const body = await r.json().catch(() => null);
  if (!new URL(r.url).pathname.endsWith("/messages")) return Response.json({});
  seen.push(body);
  const events = [["message_start", { message: { id: "m", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } }], ["content_block_start", { index: 0, content_block: { type: "text", text: "" } }], ["content_block_delta", { index: 0, delta: { type: "text_delta", text: "ALLOW" } }], ["content_block_stop", { index: 0 }], ["message_delta", { delta: { stop_reason: "end_turn" }, usage: { output_tokens: 1 } }], ["message_stop", {}]];
  return new Response(events.map(([type, d]) => `event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
} });
test("the setups differ only in where the memory is, and the memory tools are there from the start", async () => {
  const env = { ...process.env, ANTHROPIC_BASE_URL: `http://127.0.0.1:${api.port}`, ANTHROPIC_API_KEY: "dummy", CLAUDE_CONFIG_DIR: join(dir, "home") };
  delete env.ANTHROPIC_AUTH_TOKEN; delete env.CLAUDE_CODE_OAUTH_TOKEN; delete env.FAKE;
  const asked = {};
  for (const setup of ["file", "file-tools", "worlds"]) {
    const from = seen.length, child = spawn(process.execPath, [join(here, "run2.mjs"), setup, "large", "storage", "1", dir], { env });
    let err = ""; child.stderr.on("data", (d) => (err += d));
    expect([await new Promise((ok) => child.on("close", ok)), err]).toEqual([0, ""]);
    asked[setup] = seen.slice(from).find((b) => b.tools?.length);
  }
  const names = (s) => asked[s].tools.map((t) => t.name).sort(), plain = ["Bash", "Edit", "Glob", "Grep", "Read", "Write"];
  expect(names("file")).toEqual(plain);
  for (const s of ["file-tools", "worlds"]) { expect(names(s)).toEqual([...plain, "mcp__memory__execute", "mcp__memory__search"]); expect(asked[s].tools.some((t) => t.defer_loading)).toBe(false); }
  const words = (s) => JSON.stringify([asked[s].system, asked[s].messages]).replace(/project-\w+/g, "project").replace("DECISIONS.md at the repository root", "PLACE").replace("the project memory, through the memory tools", "PLACE").replace(/[0-9a-f]{7,}(-[0-9a-f]+)*/g, "ID");
  const marks = (t) => t.replace(/cc_version[^;]*;|cch=[^;]*;/g, "");
  expect(marks(words("file-tools"))).toBe(marks(words("worlds")));
  expect(marks(words("file"))).toBe(marks(words("worlds")));
  const all = ["file", "worlds"].map((s) => JSON.stringify(asked[s].messages)).join(); // Claude Code's own instructions may use such words.
  expect(all).not.toMatch(/Customs papers|benchmark|scenario|Workspace harness/i);
  expect(all).toContain(readFileSync(join(here, "storage", "task.txt"), "utf8").trim());
}, 110_000);
