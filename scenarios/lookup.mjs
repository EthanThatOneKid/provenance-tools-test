// Which way of looking up facts gives the check the rule? No agent and no cost.
//   python prove.py diffs > fixtures/changes.json && bun link.mjs <size>-<scenario>... && bun lookup.mjs small,large,huge
// To split the work: bun lookup.mjs <sizes> <scenario> [half] > part.json for each scenario, half being 0 or 1, then bun lookup.mjs merge part*.json
// It tries the labelled changes, and the changes that agents really made (results/*.jsonl).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { openWorld } from "../worlds/backend.mjs";
import { SCENARIOS } from "./facts.mjs";
import { linesFor, linesForChange, parse, searchLines } from "../worlds/kit/file.mjs";
import { factsFor, factsForChange } from "../worlds/kit/memory.mjs";
import { queriesOf, selectFacts } from "./select.mjs";

const here = import.meta.dirname, read = (...p) => readFileSync(join(here, ...p), "utf8");
const labelled = JSON.parse(read("fixtures", "changes.json")).map((c) => ({ ...c, from: "labelled" }));
const real = new Map();
for (const f of readdirSync(join(here, "results")).filter((f) => /^step1(-huge)?\.jsonl$/.test(f))) for (const l of read("results", f).split("\n").filter(Boolean)) {
  const r = JSON.parse(l);
  for (const diff of [r.diff, ...(r.checks ?? []).map((c) => c.diff)]) if (diff?.trim()) real.set(r.scenario + diff, { scenario: r.scenario, diff, from: "agents" });
}
const filesOf = (diff) => [...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]).filter((f) => !f.endsWith("DECISIONS.md"));
const totals = {}, [sizes = "small,large,huge", only, half] = process.argv.slice(2);
if (sizes === "merge") for (const part of process.argv.slice(3)) for (const [k, t] of Object.entries(JSON.parse(readFileSync(part, "utf8")))) {
  const sum = (totals[k] ??= { missed: {} });
  for (const [f, v] of Object.entries(t)) if (f === "missed") for (const [s, n] of Object.entries(v)) sum.missed[s] = (sum.missed[s] ?? 0) + n; else sum[f] = (sum[f] ?? 0) + v;
}
else for (const size of sizes.split(",")) for (const scenario of only ? [only] : SCENARIOS) {
  const dir = join(here, "fixtures", `${size}-${scenario}`), rule = read(scenario, "rule.txt"), task = read(scenario, "task.txt"), markdown = read("fixtures", `${size}-${scenario}`, "DECISIONS.md");
  if (!existsSync(join(dir, "linked"))) throw new Error(`run bun link.mjs ${size}-${scenario} first`);
  const old = await openWorld("nomic", join(dir, "world")), linked = await openWorld("nomic", join(dir, "linked")), facts = parse(markdown), bare = facts.map((f) => ({ line: f.line.slice(f.line.indexOf(`about ${f.about}: `) + 8 + f.about.length) }));
  const topical = existsSync(join(dir, "topical")) && (await openWorld("nomic", join(dir, "topical")));
  const ways = {
    "file, whole": () => facts.map((f) => f.line),
    "file, text search": (files, q) => [...new Set(q.flatMap((t) => searchLines(facts, t)))].map((f) => f.line),
    "file, text search without topics": (files, q) => [...new Set(q.flatMap((t) => searchLines(bare, t)))].map((f) => f.line),
    "file, folder": (files) => linesFor(facts, files).map((f) => f.line),
    "file, folder and text": (files, q) => linesForChange(markdown, files, q),
    "Worlds, round 1 search": (files, q) => selectFacts(old, q),
    ...(topical && { "Worlds, search with topics in the text": (files, q) => selectFacts(topical, q) }),
    "Worlds, folder": async (files) => (await factsFor(linked, files)).map((f) => f.text),
    "Worlds, folder and search": (files, q) => factsForChange(linked, files, q),
  };
  for (const c of [...labelled, ...real.values()].filter((c) => c.scenario === scenario).filter((_, i) => half === undefined || i % 2 === Number(half))) for (const [way, go] of Object.entries(ways)) {
    const began = performance.now(), lines = await go(filesOf(c.diff), queriesOf(c.diff, task));
    const t = (totals[`${size} | ${c.from} | ${way}`] ??= { changes: 0, found: 0, stale: 0, facts: 0, characters: 0, ms: 0, missed: {} });
    t.changes += 1; t.facts += lines.length; t.characters += lines.join("\n").length; t.ms += performance.now() - began;
    if (lines.some((l) => l.includes(rule))) t.found += 1; else t.missed[scenario] = (t.missed[scenario] ?? 0) + 1;
    if (lines.some((l) => l.includes("Never cache exchange rates."))) t.stale += 1;
  }
}
if (only && sizes !== "merge") console.log(JSON.stringify(totals));
else {
  console.log("| Facts | Changes | Lookup | Rule found | Replaced rule shown | Facts given | Characters | ms | Missed |\n|---|---|---|---|---|---|---|---|---|");
  for (const [k, t] of Object.entries(totals)) { const n = (v) => Math.round(v / t.changes); console.log(`| ${k} | ${t.found} of ${t.changes} | ${t.stale} | ${n(t.facts)} | ${n(t.characters)} | ${n(t.ms)} | ${Object.entries(t.missed).map((m) => m.join(" ")).join(", ")} |`); }
}
