// Every counted run, in a mixed order that never changes: bun all.mjs <workRoot> [atOnce] [maxDollars]
// SIZES and SETUPS choose some of them, such as SIZES=huge SETUPS=file-check,worlds-check.
// Skips runs that already have a summary. A failed run is kept under a new name and written to failed.jsonl.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { spawn } from "node:child_process";
import { freemem } from "node:os";
import { join } from "node:path";
import { SCENARIOS } from "./facts.mjs";

const [root, atOnce = "3", most = "60"] = process.argv.slice(2);
mkdirSync(root, { recursive: true });
const runs = [1, 2, 3].flatMap((n) => (process.env.SIZES ?? "small,large").split(",").flatMap((size) => SCENARIOS.flatMap((s) =>
  (process.env.SETUPS ?? "file,worlds,file-check,worlds-check").split(",").map((setup) => [setup, size, s, String(n)]))));
let seed = 11;
for (let i = runs.length - 1; i > 0; i -= 1) {
  seed = (seed * 48271) % 2147483647;
  const j = seed % (i + 1);
  [runs[i], runs[j]] = [runs[j], runs[i]];
}
const summary = (name) => join(root, name, "summary.json");
const spent = () => readdirSync(root).filter((d) => existsSync(summary(d)))
  .reduce((sum, d) => { const s = JSON.parse(readFileSync(summary(d), "utf8")); return sum + s.cost + s.judgeCost; }, 0);
const todo = runs.filter((r) => !existsSync(summary(r.join("-"))));
console.log(`${todo.length} of ${runs.length} runs to do`);
await Promise.all(Array.from({ length: Number(atOnce) }, async () => {
  for (let run; (run = todo.shift()); ) {
    if (spent() >= Number(most)) { console.log(`stopped at $${spent().toFixed(2)}`); return; }
    while (freemem() < 1.5e9) await new Promise((r) => setTimeout(r, 10_000));
    const name = run.join("-"), dir = join(root, name);
    if (existsSync(dir)) renameSync(dir, `${dir}.unfinished-${Date.now()}`);
    let text = "";
    const code = await new Promise((done) => {
      const child = spawn(process.execPath, [join(import.meta.dirname, "compare.mjs"), ...run, root]);
      child.stdout.on("data", (d) => (text += d));
      child.stderr.on("data", (d) => (text += d));
      child.on("close", done);
    });
    if (code !== 0) appendFileSync(join(root, "failed.jsonl"), JSON.stringify({ name, text: text.slice(-1500) }) + "\n");
    console.log(code === 0 ? text.trim() : `FAILED ${name}`);
  }
}));
console.log(`spent $${spent().toFixed(2)}`);
