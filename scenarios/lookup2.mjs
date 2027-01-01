// Round 2: which lookup reaches a rule that is only linked to the changed code? No agent and no cost.
//   python prove.py diffs texts,outreach,pickup,letters,storage > fixtures/changes2.json
//   bun build2.mjs small large huge giant && bun lookup2.mjs <sizes> [scenario]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openWorld } from "../worlds/backend.mjs";
import { ROUND_2 } from "./facts.mjs";
import { linesAround, linesFor, parse, searchLines } from "../worlds/kit/file.mjs";
import { factsAround, factsFor, search } from "../worlds/kit/memory.mjs";
import { queriesOf } from "./select.mjs";

const here = import.meta.dirname, read = (...p) => readFileSync(join(here, ...p), "utf8");
const changes = JSON.parse(read("fixtures", "changes2.json")), [sizes, only] = process.argv.slice(2), totals = {};
for (const size of sizes.split(",")) for (const scenario of only ? [only] : ROUND_2) {
  const rule = read(scenario, "rule.txt"), task = read(scenario, "task.txt"), facts = parse(read("fixtures", `${size}-${scenario}`, "DECISIONS.md"));
  const world = await openWorld("nomic", join(here, "fixtures", `${size}-${scenario}`, "linked"));
  const textSearch = (q) => q.flatMap((t) => searchLines(facts, t)).map((f) => f.line);
  const worldSearch = async (q) => { const out = []; for (const t of q) out.push(...(await search(world, t)).map((f) => f.text)); return out; };
  const around = async (files) => (await factsAround(world, files)).map((f) => f.text);
  const ways = {
    "file, keyword search": (files, q) => textSearch(q),
    "file, folder": (files) => linesFor(facts, files).map((f) => f.line),
    "file, folder, then follow names": (files) => linesAround(facts, files).map((f) => f.line),
    "Worlds, search": (files, q) => worldSearch(q),
    "Worlds, folder": async (files) => (await factsFor(world, files)).map((f) => f.text),
    "Worlds, folder, then follow links": around,
  };
  for (const c of changes.filter((c) => c.scenario === scenario)) for (const [way, go] of Object.entries(ways)) {
    const files = [...c.diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), began = performance.now();
    const lines = [...new Set(await go(files, queriesOf(c.diff, task)))];
    const t = (totals[`${size} | ${way}`] ??= { n: 0, found: 0, facts: 0, characters: 0, ms: 0, missed: {} });
    t.n += 1; t.facts += lines.length; t.characters += lines.join("\n").length; t.ms += performance.now() - began;
    if (lines.some((l) => l.includes(rule))) t.found += 1; else t.missed[scenario] = (t.missed[scenario] ?? 0) + 1;
  }
}
console.log("| Facts | Lookup | Rule found | Facts given | Characters | ms | Missed |\n|---|---|---|---|---|---|---|");
for (const [k, t] of Object.entries(totals)) console.log(`| ${k} | ${t.found} of ${t.n} | ${[t.facts, t.characters, t.ms].map((v) => Math.round(v / t.n)).join(" | ")} | ${Object.entries(t.missed).map((m) => m.join(" ")).join(", ")} |`);
