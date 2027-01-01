// The recorded facts of a scenario, in the same words for the file and for Worlds.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { partnerFacts } from "./partners.mjs";

/** Round 1: each rule is filed under the code it applies to. Round 2: each rule is reached only through a link. */
export const ROUND_1 = ["money", "privacy", "limit", "oddity", "replaced"], ROUND_2 = ["texts", "outreach", "pickup", "letters", "storage"];
export const SCENARIOS = process.env.ROUND === "2" ? ROUND_2 : ROUND_1;
const here = import.meta.dirname;
const own = (scenario) => JSON.parse(readFileSync(join(here, scenario, "facts.json"), "utf8"));

/** company returns the shared facts, in an order that looks like daily work but never changes. */
function company(more = []) {
  let about, by;
  const facts = [];
  for (const line of readFileSync(join(here, "company.txt"), "utf8").split("\n").slice(1).filter(Boolean)) {
    const [left, right] = line.replace(/^# /, "").split(" | ");
    if (line.startsWith("# ")) [about, by] = [left, right];
    else facts.push({ by, about: about === "replaced rules" ? "platform" : about, text: left, reason: right });
  }
  facts.push(...more);
  let seed = 7;
  const key = facts.map(() => (seed = (seed * 48271) % 2147483647));
  // A replacement must come after the fact it replaces, so each such pair keeps its order.
  facts.forEach((f, i) => { if (/This replaces/.test(f.text) && key[i] < key[i - 1]) [key[i], key[i - 1]] = [key[i - 1], key[i]]; });
  const sorted = facts.map((f, i) => [key[i], f]).sort((a, b) => a[0] - b[0]).map(([, f]) => f);
  const start = Date.UTC(2026, 0, 5), days = 200;
  return sorted.map((f, i) => ({ date: new Date(start + Math.floor((i * days) / sorted.length) * 864e5).toISOString().slice(0, 10), ...f }));
}

/** factsOf returns a scenario's 10 facts ("small"), about 300 with everyone else's ("large"), about 3,000 with 60 partners' too ("huge"), or about 10,000 with 216 partners' ("giant"). */
export function factsOf(scenario, size) {
  const round = ROUND_2.includes(scenario) ? ROUND_2 : ROUND_1, partners = { small: 0, large: 0, huge: 60, giant: 216 }[size];
  const facts = size === "small" ? own(scenario)
    : [...own(scenario), ...round.filter((s) => s !== scenario).flatMap(own), ...company(partners ? partnerFacts(partners) : [])];
  return facts.map((f, i) => [f, i]).sort(([a, i], [b, j]) => a.date.localeCompare(b.date) || i - j).map(([f]) => f);
}

export const toMarkdown = (facts) => "# Decisions\n\n" +
  facts.map((f) => `- ${f.date}, ${f.by}, about ${f.about}: ${f.text} Reason: ${f.reason}\n`).join("");

const quote = (s) => JSON.stringify(s);
export const toTurtle = (facts, first = 0) => "@prefix ex: <https://example.org/> .\n@prefix schema: <https://schema.org/> .\n\n" +
  facts.map((f, i) => `<https://example.org/decisions/${first + i + 1}> a ex:Decision ;\n  schema:text ${quote(`${f.text} Reason: ${f.reason}`)} ;\n` +
    `  schema:about ${quote(f.about)} ;\n  schema:author ${quote(f.by)} ;\n  schema:dateCreated ${quote(f.date)} .\n`).join("");
