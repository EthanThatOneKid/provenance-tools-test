// Gathers the summaries of a work folder into one file, without local paths: bun collect.mjs <workRoot> <out.jsonl>
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [root, out] = process.argv.slice(2);
const rows = readdirSync(root).filter((d) => !d.includes("unfinished") && existsSync(join(root, d, "summary.json")))
  .map((d) => JSON.stringify(JSON.parse(readFileSync(join(root, d, "summary.json"), "utf8")))
    .replace(/[A-Za-z]:(?:\\\\|\/)+Users(?:\\\\|\/)+[^\s"'`)]*/g, "<path>").replace(/\/c\/Users\/[^\s"'`)\\]*/g, "<path>"));
writeFileSync(out, rows.join("\n") + "\n");
console.log(rows.length, "runs");
