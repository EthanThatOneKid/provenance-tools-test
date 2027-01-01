// How long does each lookup take? bun time.mjs <size>   Median of five, after one warm-up, on the texts world.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openWorld } from "../worlds/backend.mjs";
import { linesAround, parse, searchLines } from "../worlds/kit/file.mjs";
import { factsAround, factsFor, search } from "../worlds/kit/memory.mjs";

const size = process.argv[2], dir = join(import.meta.dirname, "fixtures", `${size}-texts`), files = ["texts/translate.py"], words = "translate product texts faster";
const world = await openWorld("nomic", join(dir, "linked")), facts = parse(readFileSync(join(dir, "DECISIONS.md"), "utf8"));
for (const [name, go] of Object.entries({ "file, keyword search": () => searchLines(facts, words), "file, follow names": () => linesAround(facts, files), "Worlds, folder": () => factsFor(world, files), "Worlds, follow links": () => factsAround(world, files), "Worlds, search": () => search(world, words) })) {
  const ms = []; let found;
  for (let i = 0; i < 6; i += 1) { const began = performance.now(); found = await go(); ms.push(performance.now() - began); }
  console.log(size, name, Math.round(ms.slice(1).sort((a, b) => a - b)[2]), "ms", found.length, "facts");
}
