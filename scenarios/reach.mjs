// Does the lookup that an agent would make reach the rule? bun reach.mjs [size]   Free.
// Gives the full Windows path of each code file of each scenario to both stores, through the same code as the tools.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { openWorld } from "../worlds/backend.mjs";
import { agentApi } from "../worlds/kit/api.mjs";
import { executeCode } from "../worlds/kit/execute.mjs";
import { fileStore } from "../worlds/kit/file.mjs";
import { factsAround } from "../worlds/kit/memory.mjs";
import { ROUND_1, ROUND_2 } from "./facts.mjs";

const here = import.meta.dirname, size = process.argv[2] ?? "giant", root = "C:\\x\\project-ab\\repo";
console.log("| Scenario | File | Worlds: place of the rule | characters | File with tools: place | characters |\n|---|---|---|---|---|---|");
let missed = 0;
for (const scenario of [...ROUND_2, ...ROUND_1]) {
  const dir = join(here, "fixtures", `${size}-${scenario}`), rule = readFileSync(join(here, scenario, "rule.txt"), "utf8"), world = await openWorld("nomic", join(dir, "linked"));
  const stores = [{ factsFor: (p) => factsAround(world, p) }, fileStore(join(dir, "DECISIONS.md"))];
  const folder = readdirSync(join(here, scenario, "seed"), { withFileTypes: true }).find((e) => e.isDirectory()).name;
  for (const file of readdirSync(join(here, scenario, "seed", folder)).filter((f) => /^(?!test_|__).*\.py$/.test(f))) {
    const cells = [];
    for (const store of stores) { const r = await executeCode(`return await world.factsFor([${JSON.stringify(`${root}\\${folder}\\${file}`)}]);`, agentApi(store, root).api), at = r.ok ? r.result.findIndex((f) => f.text.includes(rule)) + 1 : 0; if (!at) missed += 1; cells.push(r.ok ? `${at || "MISSED"} of ${r.result.length}` : r.error, r.ok ? JSON.stringify(r.result, null, 1).length : "-"); }
    console.log(`| ${scenario} | ${folder}/${file} | ${cells.join(" | ")} |`);
  }
}
console.log(missed ? `\n${missed} lookups missed the rule` : "\nEvery lookup reached the rule"); process.exit(missed ? 1 : 0);
