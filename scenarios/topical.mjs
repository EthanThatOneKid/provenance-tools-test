// Builds worlds whose searchable text starts with the topic ("contacts: Never have ..."): bun topical.mjs <size>-<scenario>...
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { openWorld } from "../worlds/backend.mjs";
import { factsOf, toTurtle } from "./facts.mjs";
import { importTurtle } from "../worlds/kit/memory.mjs";

for (const name of process.argv.slice(2)) {
  const [size, scenario] = name.split("-"), dir = join(import.meta.dirname, "fixtures", name, "topical");
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const client = await openWorld("nomic", dir), facts = factsOf(scenario, size).map((f) => ({ ...f, text: `${f.about}: ${f.text}` }));
  for (let i = 0; i < facts.length; i += 20) await importTurtle(client, toTurtle(facts.slice(i, i + 20), i));
  console.log(name, facts.length);
}
