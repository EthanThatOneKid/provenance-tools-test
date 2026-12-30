// Compares keyword query styles on the agents' own searches: bun rank.mjs <runsDir> <distractorsDir>
// Every fact the agents stored, plus sentences from unrelated .mdx files, in one FTS5 table.
import { Database } from "bun:sqlite";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Parser } from "n3";
import { queryWords } from "@wazootech/worlds-sdk/search-index";

const [runs, distractors] = process.argv.slice(2);
const db = new Database(":memory:");
db.exec("CREATE VIRTUAL TABLE t USING fts5(v, run UNINDEXED)");
const add = db.prepare("INSERT INTO t VALUES (?, ?)");
const isRule = (s) => /(never|not|no)\b.{0,25}\bretr|idempoten|may (still |already )?have (still |already )?(been )?charged|may still (charge|result)/i.test(s);
const queries = [];
let facts = 0, filler = 0;
for (const name of readdirSync(runs)) {
  const world = join(runs, name, "world", "imports.jsonl");
  const b = join(runs, name, "out", "B1.jsonl");
  if (!existsSync(world) || !existsSync(b)) continue;
  const first = JSON.parse(readFileSync(world, "utf8").split("\n")[0]);
  let quads = [];
  try { quads = new Parser().parse(first.source.data); } catch { continue; }
  for (const q of quads) if (q.object.termType === "Literal") { add.run(q.object.value, name); facts += 1; }
  for (const line of readFileSync(b, "utf8").split("\n").filter(Boolean)) {
    const e = JSON.parse(line);
    if (e.type !== "assistant") continue;
    for (const c of e.message.content)
      if (c.type === "tool_use" && c.name === "mcp__worlds__searchWorld") queries.push({ run: name, query: c.input.query });
  }
}
for (const f of readdirSync(distractors, { recursive: true })) {
  if (!String(f).endsWith(".mdx")) continue;
  for (const s of readFileSync(join(distractors, String(f)), "utf8").split(/(?<=[.!?])\s+/))
    if (s.length > 30 && s.length < 400) { add.run(s, "filler"); filler += 1; }
}
const find = (run, match) => match ? db.query("SELECT v FROM t WHERE t MATCH ? AND run IN (?, 'filler') ORDER BY rank LIMIT 10").all(match, run).map((r) => r.v) : [];
const styles = {
  every: (run, w) => find(run, w.map((x) => `"${x}"`).join(" ")),
  any: (run, w) => find(run, w.map((x) => `"${x}"`).join(" OR ")),
  everyThenAny: (run, w) => { const r = styles.every(run, w); return r.length ? r : styles.any(run, w); },
};
console.log({ queries: queries.length, facts, filler });
for (const [name, style] of Object.entries(styles)) {
  let empty = 0, hit = 0, rr = 0;
  for (const { run, query } of queries) {
    const at = style(run, queryWords(query)).findIndex(isRule);
    if (!style(run, queryWords(query)).length) empty += 1;
    if (at >= 0) { hit += 1; rr += 1 / (at + 1); }
  }
  console.log(name.padEnd(13), `empty ${empty}`, `rule in top 10: ${hit}`, `MRR ${(rr / queries.length).toFixed(2)}`);
}
