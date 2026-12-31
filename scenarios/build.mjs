// Writes the frozen starting facts to fixtures/<size>-<scenario>/: bun build.mjs <size>-<scenario>
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createTools, openWorld } from "../worlds/backend.mjs";
import { factsOf, toMarkdown, toTurtle } from "./facts.mjs";

const root = join(import.meta.dirname, "fixtures");
for (const name of process.argv.slice(2)) {
  const [size, scenario] = name.split("-"), dir = join(root, name), facts = factsOf(scenario, size);
  if (existsSync(dir)) rmSync(dir, { recursive: true });
  writeFileSync((mkdirSync(join(dir, "world"), { recursive: true }), join(dir, "DECISIONS.md")), toMarkdown(facts));
  const tools = createTools({ client: await openWorld("nomic", join(dir, "world")) });
  // Many texts in one import make the local embedding model time out.
  for (let start = 0; start < facts.length; start += 20) {
    const data = toTurtle(facts.slice(start, start + 20), start);
    const out = await tools.importRdf.execute({ source: { kind: "serialized", contentType: "text/turtle", data } }, { toolCallId: "build", messages: [] });
    if (!out.success) throw new Error(JSON.stringify(out).slice(0, 500));
  }
  console.log(size, scenario, facts.length, "facts", toMarkdown(facts).length, "characters");
}
