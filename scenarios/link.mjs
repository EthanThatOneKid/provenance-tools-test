// Adds links (applies to, part of, replaces) to copies of the frozen worlds: bun link.mjs <size>-<scenario>...
// The words stay the same, and the links say only what the words already say.
import { cpSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { embedding, openWorld } from "../worlds/backend.mjs";
import { factsOf } from "./facts.mjs";
import { importTurtle, linksFor, mentionsFor, replacesLink } from "../worlds/kit/memory.mjs";

const root = join(import.meta.dirname, "fixtures"), id = (i) => `<https://example.org/decisions/${i + 1}>`;
const common = (a, b) => { const other = new Set(b.toLowerCase().match(/[a-z]{4,}/g)); return (a.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => other.has(w)).length; };
const PAIRS = [["Never cache exchange", "Exchange rates may"], ["Failed webhooks are", "Webhooks now"], ["Session cookies last", "Session cookies follow"], ["Product pages are cached", "Product pages follow"], ["Label requests run one", "Label requests may"], ["Slots from Tamarack may be kept for up to 10", "Slots from Tamarack may be kept for at most"]];
for (const name of process.argv.slice(2)) {
  const [size, scenario] = name.split("-"), dir = join(root, name), facts = factsOf(scenario, size);
  if (existsSync(join(dir, "linked"))) rmSync(join(dir, "linked"), { recursive: true });
  cpSync(join(dir, "world"), join(dir, "linked"), { recursive: true });
  let data = "", replaced = [];
  facts.forEach((f, i) => {
    data += linksFor(id(i), [f.about]) + mentionsFor(id(i), f.links ?? []);
    if (!/This replaces/.test(f.text)) return;
    // The older fact is the earlier one on the same topic that shares the most words.
    const words = f.text.split("This replaces")[0];
    const old = facts.map((g, j) => [j, j < i && g.about === f.about && !/This replaces/.test(g.text) ? common(g.text, words) : 0]).sort((a, b) => b[1] - a[1])[0];
    if (!PAIRS.some(([a, b]) => facts[old[0]].text.startsWith(a) && f.text.startsWith(b))) throw new Error(`wrong pair: ${facts[old[0]].text} -> ${f.text}`);
    data += replacesLink(id(i), id(old[0])); replaced.push(`${facts[old[0]].text} -> ${f.text}`);
  });
  const before = embedding.calls;
  await importTurtle(await openWorld("nomic", join(dir, "linked")), data);
  console.log(name, facts.length, "facts,", replaced.length, "replaced,", embedding.calls - before, "embedding calls");
  if (process.env.SHOW) console.log(replaced.join("\n"));
}
