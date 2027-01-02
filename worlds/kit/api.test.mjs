// bun test api   The calls agents really make, against both stores. Free, no Ollama.
import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openWorld } from "../backend.mjs";
import { agentApi, inRepo } from "./api.mjs";
import { executeCode } from "./execute.mjs";
import { fileStore } from "./file.mjs";
import { factsAround, query, remember, search } from "./memory.mjs";

const root = "C:\\work\\project-ab\\repo", dir = mkdtempSync(join(tmpdir(), "api-")), path = join(dir, "DECISIONS.md");
writeFileSync(path, "# Decisions\n\n");
const client = await openWorld("memory", dir);
const stores = { worlds: { factsFor: (p) => factsAround(client, p), search: (t, l) => search(client, t, l), remember: (f) => remember(client, f), query: (q) => query(client, q) }, file: fileStore(path) };
const facts = [
  { text: "Mulch comes from Fernhill.", reason: "It is near.", by: "gardener", date: "2026-03-01", appliesTo: ["garden/water.py"], mentions: ["partners/fernhill"] },
  { text: "Fernhill is closed in May.", reason: "Holidays.", by: "gardener", date: "2026-01-01", appliesTo: ["partners/fernhill"] },
];
for (const s of Object.values(stores)) await s.remember(facts);
const run = async (store, code) => { const { api, notes } = agentApi(stores[store], root); return { ...(await executeCode(code, api)), notes }; };
const BOTH = ["worlds", "file"], J = JSON.stringify;

test("every spelling of a path finds the same facts, nearest first", async () => {
  const same = [J(["garden/water.py"]), J(["C:\\work\\project-ab\\repo\\garden\\water.py"]), J(["c:/work/project-ab/repo/garden/water.py"]), J(["/c/work/project-ab/repo/garden/water.py"]), J(["./garden/water.py"]), J("garden\\water.py"), `"garden/other.py", "garden/water.py"`, J({ files: ["garden/water.py"] }), J(["garden/"])];
  for (const store of BOTH) for (const given of same) { const r = await run(store, `return await world.factsFor(${given});`); expect([store, given, r.result?.map((f) => f.about), r.notes]).toEqual([store, given, ["garden/water.py", "partners/fernhill"], []]); }
  expect(inRepo("C:\\work\\project-ab\\repository\\a.py", root)).toBe("C:/work/project-ab/repository/a.py");
});
test("an empty answer says why, and doesn't stop the rest of the code", async () => {
  for (const store of BOTH) for (const given of ['["water.py"]', "[]", '["D:/elsewhere/a.py"]']) { const r = await run(store, `const a = await world.factsFor(${given}); return [a.length, 1];`); expect(r.result).toEqual([0, 1]); expect(r.notes[0]).toContain("found nothing"); }
});
test("small mistakes in the code don't hide the facts", async () => {
  const call = 'world.factsFor(["garden/water.py"])';
  for (const store of BOTH) {
    for (const code of [`return ${call}`, `console.log(await ${call})`, `console.log(${call})`]) expect(J((await run(store, code)).result)).toContain("Fernhill is closed");
    expect((await run(store, `return { rules: ${call}, all: [${call}] }`)).result.rules.length).toBe(2);
    for (const code of [`await ${call}`, `(async () => { return await ${call} })()`]) expect((await run(store, code)).nothing).toBe(true);
    expect((await run(store, "return null")).nothing).toBe(false);
    for (const code of ['return await world.search({ query: "Fernhill", limit: 5 })', 'return await world.search("Fernhill", { limit: 5 })']) expect((await run(store, code)).result.length).toBe(2);
    expect((await run(store, "return await world.search()")).error).toContain("search needs words");
  }
});
test("a fact saved under a full path is found under the short one", async () => {
  for (const store of BOTH) { const saved = await run(store, `return await world.remember({ text: "Prune in March.", reason: "r", by: "b", appliesTo: [${J(`${root}\\trees\\prune.py`)}] });`); expect(saved.error).toBeUndefined(); expect((await run(store, 'return await world.factsFor(["trees/prune.py"]);')).result.length).toBe(1); }
});
