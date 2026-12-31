// At which place does Worlds search return the rule for the agents' own searches?
//   bun why.mjs <workRoot> <size> [scenario]   Keyword-only against keywords with embeddings. No agent, no cost.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTools, embedding, openWorld } from "../worlds/backend.mjs";

const [root, size, only] = process.argv.slice(2), here = import.meta.dirname;
for (const scenario of only ? [only] : ["money", "privacy", "limit", "oddity", "replaced"]) {
  const rule = readFileSync(join(here, scenario, "rule.txt"), "utf8"), queries = new Set();
  for (const d of readdirSync(root).filter((d) => d.startsWith("worlds") && d.includes(`-${size}-${scenario}-`) && !d.includes("unfinished"))) {
    const calls = join(root, d, "world", "calls.jsonl");
    if (existsSync(calls)) for (const l of readFileSync(calls, "utf8").split("\n").filter(Boolean)) { const c = JSON.parse(l); if (c.tool === "searchWorld" && c.input.query) queries.add(c.input.query); }
  }
  const dir = mkdtempSync(join(tmpdir(), "why-"));
  cpSync(join(here, "fixtures", `${size}-${scenario}`, "world"), dir, { recursive: true });
  const places = {};
  for (const kind of ["sqlite", "nomic"]) {
    const tools = createTools({ client: await openWorld(kind, dir) });
    for (const query of queries) {
      embedding.querying = true;
      const out = await tools.searchWorld.execute({ query, topK: 100 }, { toolCallId: "why", messages: [] });
      const i = out.data.results.findIndex((r) => r.text.includes(rule));
      (places[query] ??= {})[kind] = i < 0 ? "not in 100" : i + 1;
    }
  }
  console.log(`\n${scenario}`);
  for (const [q, p] of Object.entries(places)) console.log(`  keywords ${String(p.sqlite).padEnd(10)} with embeddings ${String(p.nomic).padEnd(10)} ${q}`);
}
