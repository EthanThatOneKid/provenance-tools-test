// Builds the round 2 records the recommended way, topics in the text and links between facts:
//   bun build2.mjs large huge giant      (ROUND=1 builds the round 1 scenarios, as a control; only for giant, which round 1 never used)
// Needs Ollama with nomic-embed-text. One process embeds each shared text once.
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openWorld } from "../worlds/backend.mjs";
import { factsOf, ROUND_1, ROUND_2, toMarkdown, toTurtle } from "./facts.mjs";
import { importTurtle, linksFor, mentionsFor, replacesLink } from "../worlds/kit/memory.mjs";

const PAIRS = [["Failed webhooks are", "Webhooks now"], ["Session cookies last", "Session cookies follow"], ["Product pages are cached", "Product pages follow"], ["Label requests run one", "Label requests may"],
  ["Answers from Tamarack may be kept for up to 10", "Answers from Tamarack may be kept for at most"]];
const id = (i) => `<https://example.org/decisions/${i + 1}>`;
for (const size of process.argv.slice(2)) for (const scenario of process.env.ROUND === "1" ? ROUND_1 : ROUND_2) {
  const dir = join(import.meta.dirname, "fixtures", `${size}-${scenario}`), world = join(dir, "linked"), facts = factsOf(scenario, size);
  if (existsSync(join(world, "done"))) continue;
  rmSync(world, { recursive: true, force: true }); mkdirSync(world, { recursive: true });
  writeFileSync(join(dir, "DECISIONS.md"), toMarkdown(facts));
  const client = await openWorld("nomic", world), topical = facts.map((f) => ({ ...f, text: `${f.about}: ${f.text}` }));
  for (let i = 0; i < facts.length; i += 20) await importTurtle(client, toTurtle(topical.slice(i, i + 20), i));
  const links = facts.map((f, i) => {
    const pair = PAIRS.find(([, b]) => f.text.startsWith(b)), old = pair && facts.findIndex((g) => g.text.startsWith(pair[0]));
    if (pair && (old < 0 || old >= i)) throw new Error(`no earlier fact for: ${f.text}`);
    return linksFor(id(i), [f.about]) + mentionsFor(id(i), f.links ?? []) + (pair ? replacesLink(id(i), id(old)) : "");
  });
  for (let i = 0; i < links.length; i += 500) await importTurtle(client, links.slice(i, i + 500).join(""));
  writeFileSync(join(world, "done"), "");
  console.log(new Date().toTimeString().slice(0, 8), size, scenario, facts.length);
}
