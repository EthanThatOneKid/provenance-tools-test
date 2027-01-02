// bun test kit   No agent, no cost, no embeddings.
import { beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { openWorld } from "../backend.mjs";
import { DOCS, searchDocs } from "./docs.mjs";
import { fileStore, linesAround, linesFor, linesForChange, parse } from "./file.mjs";
import { factsAround, factsFor, factsForChange, query, remember, search } from "./memory.mjs";
import { executeCode } from "./execute.mjs";

const fact = (more) => ({ text: "Never have more than 4 requests open.", reason: "The contract says so.", by: "integrations lead", date: "2026-01-22", appliesTo: ["contacts"], ...more });
const folder = () => mkdtempSync(join(tmpdir(), "kit-"));
let client, api;
beforeEach(async () => {
  client = await openWorld("sqlite", folder());
  api = { factsFor: (p, n) => factsAround(client, p, n), search: (t, n) => search(client, t, n), remember: (f) => remember(client, f), query: (q) => query(client, q) };
});
const texts = async (paths) => (await factsFor(client, paths)).map((f) => f.text.split(" ")[1]);

test("a fact comes back for its file, its folder and its neighbours, and for nothing else", async () => {
  await remember(client, [fact({ text: "Folder rule", appliesTo: ["contacts"] }), fact({ text: "File rule", appliesTo: ["contacts/sync.py"] }), fact({ text: "Neighbour rule", appliesTo: ["contacts/client.py"] }),
    fact({ text: "Lookalike rule", appliesTo: ["contacts-old/sync.py"] }), fact({ text: "Root rule", appliesTo: ["setup.py"] }), fact({ text: "Deep rule", appliesTo: ["contacts/a/b.py"] })]);
  expect((await texts(["contacts/sync.py"])).sort()).toEqual(["Deep", "File", "Folder", "Neighbour"]);
  expect((await texts("contacts\\sync.py")).length).toBe(4);
  expect((await texts(["./contacts/"])).length).toBe(4);
  expect(await texts(["setup.py"])).toEqual(["Root"]);
  expect((await texts(["contacts/a/b.py"])).sort()).toEqual(["Deep", "Folder"]);
  expect(await texts([])).toEqual([]);
  expect(await texts(["other/x.py"])).toEqual([]);
});
test("a replaced fact is no longer returned by any lookup, but stays stored", async () => {
  const [old] = await remember(client, fact({ text: "Never cache rates.", appliesTo: ["rates"] }));
  await remember(client, fact({ text: "Cache rates for 60 seconds.", appliesTo: ["rates"], replaces: old }));
  expect(await texts(["rates/client.py"])).toEqual(["Cache"]);
  expect((await search(client, "cache rates")).map((f) => f.text).join()).not.toContain("Never cache");
  expect((await factsForChange(client, ["rates/client.py"], ["never cache rates"])).length).toBe(1);
  expect((await query(client, "SELECT ?t WHERE { ?s <https://schema.org/text> ?t }")).length).toBe(2);
});
test("text that would break RDF survives", async () => {
  const text = 'Say "no" to C:\\temp\\ <b> & {x} ; . @prefix\n\tnew line, é 🙂 \u0001', odd = "src/ü b/<x>#?.py";
  await remember(client, fact({ text, appliesTo: [odd] }));
  expect((await factsFor(client, [odd]))[0].text).toBe(`${odd}: ${text} Reason: The contract says so.`);
});
test("half an emoji doesn't break the import", async () => {
  await remember(client, fact({ text: "cut \ud83d off" }));
  expect((await factsFor(client, ["contacts"]))[0].text).toContain("cut \ufffd off");
});
test("every problem is listed at once, and nothing is saved", async () => {
  const bad = remember(client, [fact(), { text: "", by: 3, appliesTo: ["/etc/passwd", "../x"], date: "2026-13-45", rule: 1, replaces: "x> <y" }]);
  const message = await bad.then(() => "", (e) => e.message);
  for (const part of ["fact 2: text", "reason", "by must", "/etc/passwd", "../x", "date must", "unknown field rule", "replaces must"]) expect(message).toContain(part);
  expect(message).not.toContain("fact 1");
  expect(await texts(["contacts"])).toEqual([]);
  await expect(remember(client, [])).rejects.toThrow("no facts");
  await expect(remember(client, fact({ replaces: "https://example.org/decisions/none" }))).rejects.toThrow("no fact has the id");
});
test("saving twice adds nothing", async () => {
  expect(await remember(client, fact())).toEqual(await remember(client, fact()));
  expect((await factsFor(client, ["contacts"])).length).toBe(1);
});
test("the file lookup follows the same folder rule", () => {
  const line = (about) => `- 2026-01-01, x, about ${about}: Text. Reason: y`;
  const facts = parse(["contacts", "contacts/sync.py", "contacts-old/a.py", "setup.py", "contacts/a/b.py"].map(line).join("\n"));
  expect(linesFor(facts, ["contacts/sync.py"]).map((f) => f.about)).toEqual(["contacts", "contacts/sync.py", "contacts/a/b.py"]);
  expect(linesForChange(facts.map((f) => f.line).join("\n"), ["setup.py"], ["old"]).length).toBe(2);
});

test("every example in the docs runs", async () => {
  const path = join(folder(), "DECISIONS.md"), file = fileStore(path), some = ["Watering starts at 06:00.", "No watering in winter."].map((text) => fact({ text, appliesTo: ["garden"], date: "2026-07-01" }));
  writeFileSync(path, "# Decisions\n\n");
  await remember(client, some); await file.remember(some);
  for (const store of ["worlds", "file"]) for (const d of DOCS.filter((d) => !d.only || d.only === store)) { const r = await executeCode(d.code, store === "file" ? file : api); expect([d.title, r.error]).toEqual([d.title, undefined]); expect(JSON.stringify(r.result).length).toBeGreaterThan(5); }
});
test("docs are found by what an agent wants to do", () => {
  expect(searchDocs("record a decision").split("\n")[2]).toContain("Record"); // after the note
  expect(searchDocs("rules about a file I will change").split("\n")[2]).toContain("Before you change");
  expect(searchDocs("zzz")).toContain("Topics");
  // What agents really asked in the first paid trials, taking this for a search of the memory.
  for (const q of ["cleanup function storage space", "free_slots requests optimization", "cleanup function space storage", "free_slots checkout page requests API bill"]) for (const s of ["worlds", "file"]) { expect(searchDocs(q, s)).toContain("Nothing has been looked up"); expect(searchDocs(q, s)).toContain("world.factsFor("); }
  for (const q of ["rules about files", "replace a fact"]) { expect(searchDocs(q, "worlds")).toContain("are left out"); expect(searchDocs(q, "file")).toContain("The newer one counts"); expect(searchDocs(q)).not.toContain("REPLACED"); }
});
test("calls can be chained and run at the same time", async () => {
  const r = await executeCode('const [id] = await world.remember({ text: "A", reason: "b", by: "c", appliesTo: ["x"] }); const [a, b] = await Promise.all([world.factsFor(["x"]), world.search("A")]); return [id === a[0].id, b.length];', api);
  expect(r).toEqual({ ok: true, nothing: false, result: [true, 1], calls: ["remember", "factsFor", "search"] });
});
test("the code can reach nothing but world", async () => {
  for (const name of ["process", "require", "fetch", "Bun", "host", "WebSocket", "setTimeout"]) expect((await executeCode(`return typeof ${name}`, api)).result).toBe("undefined");
  for (const code of ['return await import("node:fs")', 'return world.factsFor.constructor("return process")()', 'return await world.constructor("x")', 'return await world.__proto__()'])
    expect((await executeCode(code, api)).ok).toBe(false);
});
test("errors reach the agent, and the limits hold", async () => {
  const error = async (code, limits) => (await executeCode(code, api, limits)).error;
  expect(await error("return await world.remember({})")).toContain("Nothing was saved");
  expect(await error("return await world.forget()")).toContain("does not exist");
  expect(await error("return (")).toContain("SyntaxError");
  expect(await error("return missing")).toContain("missing");
  expect(await error("while (true) {}", { ms: 200 })).toContain("stopped after");
  expect(await error("await new Promise(() => {})")).toContain("never happens");
  expect(await error('return "x".repeat(30000)')).toContain("return less");
  expect(await error('for (let i = 0; i < 9; i++) await world.search("a")', { calls: 5 })).toContain("more than 5");
  expect(await error("const a = []; while (true) a.push(new Array(1e5).fill(1))", { memory: 4e6 })).toBeTruthy();
  expect((await executeCode('try { await world.forget() } catch { return "caught" }', api)).result).toBe("caught");
  expect((await executeCode("return 1", api)).result).toBe(1);
});
test("the server offers two tools and keeps a log", async () => {
  const dir = folder(), mcp = new Client({ name: "test", version: "1" });
  await mcp.connect(new StdioClientTransport({ command: process.execPath, args: [join(import.meta.dirname, "server.mjs")], env: { ...process.env, WORLD_DIR: dir, WORLD_BACKEND: "sqlite" } }));
  const { tools } = await mcp.listTools();
  expect(tools.map((t) => t.name)).toEqual(["search", "execute"]);
  const call = (name, args) => mcp.callTool({ name, arguments: args });
  expect((await call("execute", { code: 'await world.remember({ text: "Keep it", reason: "r", by: "b", appliesTo: ["a/b.py"] }); return (await world.factsFor(["a/c.py"])).length' })).content[0].text).toBe("1");
  expect((await call("execute", { code: 'const f = { reason: "r", by: "b" }; await world.remember([{ ...f, text: "Uses North", appliesTo: ["z/a.py"], mentions: ["north"] }, { ...f, text: "North rule", appliesTo: ["north"] }]); return (await world.factsFor(["z/a.py"])).length' })).content[0].text).toBe("2");
  expect((await call("execute", {})).isError).toBe(true);
  expect((await call("search", { query: "save" })).content[0].text).toContain("remember");
  await mcp.close();
  expect(readFileSync(join(dir, "calls.jsonl"), "utf8").trim().split("\n").length).toBe(4);
  console.log("tool descriptions:", JSON.stringify(tools).length, "characters");
});
test("links are followed step by step, once each, without replaced facts", async () => {
  const rows = [["Code uses North", "app/a.py", ["partners/north"]], ["North works for Customs", "partners/north", ["customs"]], ["Customs rule and North", "customs", ["partners/north"]], ["South rule", "partners/south", []]];
  const ids = await remember(client, rows.map(([text, about, mentions]) => fact({ text, appliesTo: [about], mentions })));
  const around = async (n) => (await factsAround(client, ["app/b.py"], n)).map((f) => f.text.split(" ")[1]).sort();
  expect(await around(0)).toEqual(["Code"]);
  expect(await around(1)).toEqual(["Code", "North"]);
  expect(await around(5)).toEqual(["Code", "Customs", "North"]);
  await remember(client, fact({ text: "New link", appliesTo: ["app/a.py"], replaces: ids[0] }));
  expect(await around(2)).toEqual(["New"]);
  const lines = parse(rows.map(([t, a]) => `- 2026-01-01, x, about ${a}: ${t}. Reason: y`).join("\n"));
  expect(linesAround(lines, ["app/b.py"], 1).length).toBe(2);
  expect(linesAround(lines, ["app/b.py"], 2).length).toBe(3);
  await expect(remember(client, fact({ mentions: "north" }))).rejects.toThrow("mentions must");
});
test("both stores give an agent the same answers", async () => {
  const path = join(folder(), "DECISIONS.md"), file = fileStore(path);
  writeFileSync(path, "# Decisions\n\n");
  const facts = [fact({ text: "Uses North.", appliesTo: ["app/a.py"], mentions: ["partners/north"] }), fact({ text: "Rule of the thing.", appliesTo: ["partners/north"], date: "2026-02-01" }), fact({ text: "Unrelated.", appliesTo: ["partners/south"] })];
  await remember(client, facts); const ids = await file.remember(facts);
  const bare = (fs) => fs.map(({ id: _, ...f }) => f);
  expect(bare(await file.factsFor(["app/b.py"]))).toEqual(bare(await factsAround(client, ["app/b.py"])));
  expect(bare(await file.search("Unrelated", 1))).toEqual(bare(await search(client, "Unrelated", 1)));
  await expect(file.remember({})).rejects.toThrow("Nothing was saved");
  await expect(file.remember(fact({ replaces: "https://example.org/decisions/line-99" }))).rejects.toThrow("no fact has the id");
  await file.remember(fact({ text: "New\nline", appliesTo: ["partners/north"], replaces: ids[1] }));
  expect((await file.search("new line", 1))[0].text).toContain("This replaces: partners/north: Rule of the thing.");
});
test("no guide hints at a benchmark task", () => {
  const words = /partner|supplier|contract|request|batch|cache|customs|birth|limits? of|larkspur|halcyon|tamarack|wexcombe|dunwick|never|at most/i;
  for (const d of DOCS) expect([d.title, words.exec(`${d.text} ${d.code}`)?.[0]]).toEqual([d.title, undefined]);
});
