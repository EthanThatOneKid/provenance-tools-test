// Is everything ready for paid runs? bun preflight.mjs   Free. Exit 1 when something is not.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statfsSync, writeFileSync } from "node:fs";
import { freemem } from "node:os";
import { join } from "node:path";
import { openWorld } from "../worlds/backend.mjs";
import { query } from "../worlds/kit/memory.mjs";
import { factsOf, ROUND_1, ROUND_2, toMarkdown } from "./facts.mjs";
import { factsForCheck, SETUPS } from "./run2.mjs";

const here = import.meta.dirname, size = process.env.SIZE ?? "giant", text = (...p) => readFileSync(join(here, ...p), "utf8"), problems = [];
const ok = (good, what) => { console.log(`${good ? "ok     " : "PROBLEM"} ${what}`); if (!good) problems.push(what); };
const run = (command, ...args) => { try { return execFileSync(command, args, { cwd: here, encoding: "utf8", maxBuffer: 1e8, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
ok(!run("git", "status", "--porcelain", "--", ".", "../worlds"), "everything is committed, so the setup is frozen");
ok(run("git", "rev-parse", "HEAD") === run("git", "rev-parse", "@{u}"), "the frozen commit is pushed");
ok(!/_to fill in_/.test(text("ROUND2.md")), "the predictions in ROUND2.md are filled in");
const models = await fetch("http://127.0.0.1:11434/api/tags").then((r) => r.json(), () => ({ models: [] })), nomic = models.models.find((m) => m.name.startsWith("nomic-embed-text"));
ok(Boolean(nomic), `Ollama has nomic-embed-text ${nomic?.digest.slice(0, 12) ?? ""}`);
const claude = run("claude", "--version"); ok(Boolean(claude), `Claude Code ${claude}`);
const { bavail, bsize } = statfsSync(here); ok((bavail * bsize) / 1e9 > 20, `${Math.round((bavail * bsize) / 1e9)} GB of disk free, 20 needed`);
ok(freemem() > 1.5e9, `${(freemem() / 1e9).toFixed(1)} GB of memory free, 1.5 needed`);
const changes = new Map([["changes.json", ROUND_1], ["changes2.json", ROUND_2]].flatMap(([f, names]) => { const all = existsSync(join(here, "fixtures", f)) ? JSON.parse(text("fixtures", f)) : []; return names.map((s) => [s, all.filter((c) => c.scenario === s)]); }));
const reach = [], marks = {};
await Promise.all([...ROUND_2, ...ROUND_1].map(async (scenario) => {
  const dir = join(here, "fixtures", `${size}-${scenario}`);
  if (!existsSync(join(dir, "linked", "done"))) return ok(false, `${scenario}: built`);
  const facts = factsOf(scenario, size), rule = text(scenario, "rule.txt"), markdown = readFileSync(join(dir, "DECISIONS.md"), "utf8");
  const rows = await query(await openWorld("nomic", join(dir, "linked")), "SELECT ?t WHERE { ?s <https://schema.org/text> ?t }"), texts = new Set(rows.map((r) => r.t));
  ok(markdown === toMarkdown(facts) && rows.length === facts.length && facts.every((f) => texts.has(`${f.about}: ${f.text} Reason: ${f.reason}`)), `${scenario}: the file and the world hold the same ${facts.length} facts`);
  marks[scenario] = createHash("sha256").update(markdown).digest("hex").slice(0, 16);
  const breaking = changes.get(scenario).filter((c) => c.kind === "breaking"), row = { scenario };
  if (!breaking.length) return ok(false, `${scenario}: labelled changes (python prove.py diffs)`);
  for (const setup of SETUPS) { let given = 0; for (const c of breaking) given += (await factsForCheck(setup, dir, c.diff, text(scenario, "task.txt"))).some((f) => f.includes(rule)); row[setup] = `${given} of ${breaking.length}`; }
  ok(SETUPS.every((s) => row[s] === `${breaking.length} of ${breaking.length}`), `${scenario}: every setup's check gets the rule`);
  reach.push(row);
}));
console.log(`\nBreaking changes for which the check gets the rule:\n| Scenario | ${SETUPS.join(" | ")} |\n|---|---|---|---|\n${[...changes.keys()].map((s) => reach.find((r) => r.scenario === s)).filter(Boolean).map((r) => `| ${r.scenario} | ${SETUPS.map((s) => r[s]).join(" | ")} |`).join("\n")}`);
const versions = JSON.parse(text("..", "worlds", "package.json")).dependencies;
if (!problems.length) writeFileSync(join(here, "fixtures", "frozen.json"), JSON.stringify({ commit: run("git", "rev-parse", "HEAD"), claude, nomic: nomic.digest, versions, records: marks }, null, 2));
console.log(problems.length ? `\nNot ready:\n- ${problems.join("\n- ")}` : "\nReady.");
process.exit(problems.length ? 1 : 0);
