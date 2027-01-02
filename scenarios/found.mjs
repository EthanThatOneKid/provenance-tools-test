// What does an agent get when it searches for words? bun found.mjs <scenario> [size]   Free, needs Ollama.
// "Matches" is the rule's place in the search alone: "-" means that only a link leads to it. "With links" is what the agent gets.
// The words are what agents searched for in the trials, or the same kind of words for the other scenarios.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openWorld } from "../worlds/backend.mjs";
import { agentApi } from "../worlds/kit/api.mjs";
import { fileStore } from "../worlds/kit/file.mjs";
import { follow, search } from "../worlds/kit/memory.mjs";

const QUERIES = {
  texts: ["translate_all", "translation", "translate texts speed", "texts"],
  outreach: ["export_rows", "export rows customer details", "customer", "outreach messages"],
  pickup: ["free_slots", "slots", "pickup slots requests", "cache"],
  letters: ["post_letters", "letters", "posting letters requests", "print client"],
  storage: ["cleanup", "cleanup storage space", "storage", "shelf"],
};
const [s, size = "giant"] = process.argv.slice(2), dir = join(import.meta.dirname, "fixtures", `${size}-${s}`), rule = readFileSync(join(import.meta.dirname, s, "rule.txt"), "utf8").trim();
const world = await openWorld("nomic", join(dir, "linked")), stores = [fileStore(join(dir, "DECISIONS.md")), { search: (t, n) => search(world, t, n), follow: (f) => follow(world, f) }];
let leaks = 0;
for (const q of QUERIES[s]) {
  const cells = [];
  for (const store of stores) { if ((await store.search(q, 10)).some((f) => f.text.includes(rule))) leaks += 1; const at = (facts) => facts.findIndex((f) => f.text.includes(rule)) + 1 || "-", all = await agentApi(store).api.search(q, 10); cells.push(at(await store.search(q, 10)), `${at(all)} of ${all.length}`, JSON.stringify(all, null, 1).length); }
  console.log(`| ${s} | ${q} | ${cells.join(" | ")} |`);
}
if (leaks) console.log(`${s}: ${leaks} searches find the rule without a link`);
process.exit(leaks ? 1 : 0);
