// Every round 2 run: bun all2.mjs <workRoot> <maxDollars> [atOnce]
// Each block holds every setup of every scenario once, in a mixed order, so that stopping early leaves the setups balanced.
// Linked scenarios run in 6 blocks and the round 1 scenarios, as a control, in 2. Finished runs are skipped.
// BLOCKS, SETUPS, SCENARIO and SIZE choose some of them. Without FAKE it first asks preflight.mjs, and stops if that finds a problem.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { freemem } from "node:os";
import { join } from "node:path";
import { ROUND_1, ROUND_2 } from "./facts.mjs";

const LINKED = 6, CONTROL = 2, RESERVE = 0.9, [root, most, atOnce = "1"] = process.argv.slice(2), here = import.meta.dirname, size = process.env.SIZE ?? "giant";
if (!(Number(most) > 0)) throw new Error("say how many dollars may be spent");
if (!process.env.FAKE && spawnSync(process.execPath, [join(here, "preflight.mjs")], { stdio: "inherit" }).status !== 0) process.exit(1);
mkdirSync(root, { recursive: true });
let seed = 11;
const shuffled = (list) => { for (let i = list.length - 1; i > 0; i -= 1) { seed = (seed * 48271) % 2147483647; const j = seed % (i + 1); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const pick = (list, name) => list.filter((x) => !process.env[name] || process.env[name].split(",").includes(x));
const plan = Array.from({ length: LINKED }, (_, i) => i + 1).flatMap((n) => shuffled([...ROUND_2, ...(n <= CONTROL ? ROUND_1 : [])].flatMap((s) => ["file", "file-tools", "worlds", ...(process.env.SETUPS === "none" ? ["none"] : [])].map((setup) => [setup, size, s, String(n)]))))
  .filter(([setup, , s, n]) => pick([setup], "SETUPS").length && pick([s], "SCENARIO").length && Number(n) <= Number(process.env.BLOCKS ?? LINKED));
const lines = (file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const spent = () => lines("spend.jsonl").reduce((sum, l) => sum + l.usd, 0);
const todo = plan.filter((r) => !existsSync(join(root, r.join("-"), "summary.json")));
console.log(`${todo.length} of ${plan.length} runs to do, $${spent().toFixed(2)} spent so far`);
let running = 0, failures = 0, why = "";
await Promise.all(Array.from({ length: Number(atOnce) }, async () => {
  for (let run; !why && (run = todo.shift()); ) {
    // Runs under way have not reported their cost yet, so each holds a reserve.
    if (spent() + (running + 1) * RESERVE > Number(most)) { why = `the next run could pass $${most}`; break; }
    while (!process.env.FAKE && freemem() < 1.5e9) await new Promise((r) => setTimeout(r, 10_000));
    const name = run.join("-"), dir = join(root, name);
    if (existsSync(dir)) renameSync(dir, `${dir}.unfinished-${Date.now()}`);
    let text = ""; running += 1;
    const code = await new Promise((done) => { const child = spawn(process.execPath, [join(here, "run2.mjs"), ...run, root]); child.stdout.on("data", (d) => (text += d)); child.stderr.on("data", (d) => (text += d)); child.on("close", done); });
    running -= 1;
    if (code === 0) { failures = 0; console.log(text.trim()); continue; }
    failures += 1; appendFileSync(join(root, "failed.jsonl"), JSON.stringify({ name, setup: run[0], text: text.slice(-1500) }) + "\n"); console.log(`FAILED ${name}`);
    if (failures >= 3) why = "three runs in a row failed; see failed.jsonl";
  }
}));
console.log(`${why ? `stopped: ${why}. ` : "finished. "}$${spent().toFixed(2)} spent`);
if (why) process.exit(2);
