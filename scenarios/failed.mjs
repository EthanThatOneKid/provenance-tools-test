// Would plain fields have prevented the failed imports? bun failed.mjs <folder with runs>
// Replays each failed importRdf from saved runs: as sent, with only the short names spelled out, and through remember().
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTools, openWorld } from "../worlds/backend.mjs";
import { remember } from "../worlds/kit/memory.mjs";

const files = [], seen = new Set();
(function walk(dir) { for (const e of readdirSync(dir, { withFileTypes: true })) { if (e.name === ".git" || e.name === "node_modules") continue; const p = join(dir, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith(".jsonl") && !/^(calls|imports)/.test(e.name)) files.push(p); } })(process.argv[2]);
const failed = []; let total = 0;
for (const file of files) {
  const text = readFileSync(file, "utf8"), hash = createHash("sha256").update(text).digest("hex");
  if (seen.has(hash) || !text.includes("importRdf")) continue;
  seen.add(hash);
  const calls = new Map();
  for (const l of text.split("\n").filter((l) => l.startsWith("{"))) {
    let content; try { content = JSON.parse(l).message?.content; } catch { continue; }
    if (Array.isArray(content)) for (const c of content) {
      if (c.type === "tool_use" && c.name.endsWith("importRdf")) calls.set(c.id, c.input);
      if (c.type === "tool_result" && calls.has(c.tool_use_id)) { total += 1; if (/\\?"success\\?":\s*false/.test(JSON.stringify(c.content)) || c.is_error) failed.push(calls.get(c.tool_use_id)); }
    }
  }
}
const fresh = async () => openWorld("sqlite", mkdtempSync(join(tmpdir(), "failed-")));
const tryRaw = async (client, input) => { try { return (await createTools({ client }).importRdf.execute(input, { toolCallId: "x", messages: [] })).success === true; } catch { return false; } };
// ex:decisions/300 becomes <https://example.org/decisions/300>, outside of quoted text.
const spellOut = (data) => { const p = Object.fromEntries([...data.matchAll(/@prefix\s+([\w-]*):\s*<([^>]*)>/g)].map((m) => [m[1], m[2]]));
  return data.replace(/"""[\s\S]*?"""|"(?:\\.|[^"\\])*"|<[^>]*>|([\w-]+):([\w.-]+(?:\/[\w.-]+)+)/g, (all, pre, rest) => (pre && p[pre] ? `<${p[pre]}${rest}>` : all)); };
const count = { asSent: 0, spelledOut: 0, remembered: 0, noText: 0 }, others = {}, world = await fresh();
for (const input of failed) {
  const data = input?.source?.data ?? JSON.stringify(input);
  count.asSent += await tryRaw(await fresh(), input);
  const ok = input?.source?.data && await tryRaw(await fresh(), { ...input, source: { ...input.source, data: spellOut(data) } });
  if (ok) count.spelledOut += 1; else others[(data.match(/@prefix/g) ?? []).length + " prefixes: " + data.replace(/\s+/g, " ").slice(0, 110)] = 1;
  // The words the agent wanted to save, in the order it wrote them.
  const texts = [...data.matchAll(/"((?:\\.|[^"\\])*)"/g)].map((m) => m[1].replace(/\\+n/g, "\n").replace(/\\+"/g, '"')).sort((a, b) => b.length - a.length);
  if (!texts.length) { count.noText += 1; continue; }
  try { await remember(world, { text: texts[0], reason: texts[1] ?? "not given", by: "agent", appliesTo: ["payments"] }); count.remembered += 1; } catch (e) { console.log(e.message.slice(0, 200)); }
}
console.log(total, "imports,", failed.length, "failed;", JSON.stringify(count)); console.log("Not fixed by spelling out names:\n" + Object.keys(others).join("\n"));
