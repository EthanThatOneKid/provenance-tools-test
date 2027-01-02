// Saves and looks up project facts in Worlds, from plain fields. Callers never write RDF.
import { createHash } from "node:crypto";
import { createTools, embedding } from "../backend.mjs";

const EX = "https://example.org/", SCHEMA = "https://schema.org/", REPLACES = "http://purl.org/dc/terms/replaces";
const PREFIXES = `PREFIX ex: <${EX}> PREFIX schema: <${SCHEMA}> PREFIX dcterms: <http://purl.org/dc/terms/>\n`;
const literal = (s) => JSON.stringify(String(s).toWellFormed());

/** cleanPath returns a repository path in one spelling: contacts/sync.py. */
export const cleanPath = (p) => String(p).trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/\/+$/, "");
export const thing = (path) => `<${EX}thing/${cleanPath(path).split("/").map(encodeURIComponent).join("/")}>`;
/** foldersOf returns every folder above a path, outermost first. */
export const foldersOf = (path) => { const parts = cleanPath(path).split("/"); return parts.slice(1).map((_, i) => parts.slice(0, i + 1).join("/")); };

/** linksFor says what a fact applies to, and which folders hold that. */
export const linksFor = (subject, paths) => paths.map((p) =>
  `${subject} <${EX}appliesTo> ${thing(p)} .\n` + foldersOf(p).map((f) => `${thing(p)} <${SCHEMA}isPartOf> ${thing(f)} .\n`).join("")).join("");
/** mentionsFor says which other things a fact names, so that a lookup can go on from there. */
export const mentionsFor = (subject, names) => names.map((n) => `${subject} <${SCHEMA}mentions> ${thing(n)} .\n`).join("");
export const replacesLink = (subject, old) => `${subject} <${REPLACES}> ${old} .\n`;

async function run(client, tool, input) {
  const out = await createTools({ client })[tool].execute(input, { toolCallId: "kit", messages: [] });
  if (!out.success) throw new Error(`${tool}: ${out.error ?? JSON.stringify(out).slice(0, 300)}`);
  return out.data;
}
export const importTurtle = (client, data) => run(client, "importRdf", { source: { kind: "serialized", contentType: "text/turtle", data } });
export const query = async (client, sparql) => {
  const { results, boolean } = await run(client, "executeSparql", { query: sparql });
  return results ? results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value]))) : boolean;
};

/** problemsWith lists everything wrong with a fact at once, so that one correction is enough. */
export function problemsWith(fact) {
  if (typeof fact !== "object" || fact === null || Array.isArray(fact)) return ["a fact must be an object"];
  const problems = [], known = ["text", "reason", "by", "date", "appliesTo", "mentions", "replaces"];
  for (const key of ["text", "reason", "by"]) if (typeof fact[key] !== "string" || !fact[key].trim()) problems.push(`${key} must be a non-empty string`);
  if (fact.mentions !== undefined && !(Array.isArray(fact.mentions) && fact.mentions.every((m) => typeof m === "string" && cleanPath(m)))) problems.push('mentions must list topics, such as ["greenhouse"]');
  const paths = fact.appliesTo;
  if (!Array.isArray(paths) || !paths.length || paths.some((p) => typeof p !== "string" || !cleanPath(p))) problems.push('appliesTo must list at least one file, folder or topic, such as ["garden/water.py"]');
  else for (const p of paths) if (/^([a-z]:|\/)/i.test(p.trim()) || cleanPath(p).split("/").includes("..")) problems.push(`appliesTo must be relative to the repository root: ${p}`);
  if (fact.date !== undefined && !(/^\d{4}-\d\d-\d\d$/.test(fact.date) && !Number.isNaN(Date.parse(fact.date)))) problems.push("date must look like 2026-12-31");
  if (fact.replaces !== undefined && !/^https:\/\/example\.org\/[A-Za-z0-9/_-]+$/.test(fact.replaces)) problems.push("replaces must be the id of an earlier fact");
  for (const key of Object.keys(fact)) if (!known.includes(key)) problems.push(`unknown field ${key}; use ${known.join(", ")}`);
  return problems;
}

// The text starts with its topics because search reads only the text: without them it missed 24 of 166 rules (lookup.mjs).
/** remember saves one fact or several, all or none, and returns their ids. Saving the same fact twice changes nothing. */
export async function remember(client, input) {
  const facts = Array.isArray(input) ? input : [input];
  const problems = facts.flatMap((f, i) => problemsWith(f).map((p) => `fact ${i + 1}: ${p}`));
  if (!facts.length) problems.push("no facts given");
  for (const f of facts) if (!problems.length && f.replaces && !(await query(client, `${PREFIXES}ASK { <${f.replaces}> schema:text ?t }`))) problems.push(`replaces: no fact has the id ${f.replaces}`);
  if (problems.length) throw new Error(`Nothing was saved. ${problems.join("; ")}`);
  const ids = [];
  const data = facts.map((f) => {
    const date = f.date ?? new Date().toISOString().slice(0, 10), paths = f.appliesTo.map(cleanPath).sort();
    const id = `${EX}decisions/f-${createHash("sha256").update(JSON.stringify([f.text, f.reason, f.by, date, paths])).digest("hex").slice(0, 20)}`;
    ids.push(id);
    return `<${id}> a ex:Decision ;\n  schema:text ${literal(`${paths.join(", ")}: ${f.text} Reason: ${f.reason}`)} ;\n  schema:about ${literal(paths.join(", "))} ;\n` +
      `  schema:author ${literal(f.by)} ;\n  schema:dateCreated ${literal(date)} .\n` + linksFor(`<${id}>`, paths) + mentionsFor(`<${id}>`, f.mentions ?? []) + (f.replaces ? replacesLink(`<${id}>`, `<${f.replaces}>`) : "");
  }).join("");
  await importTurtle(client, `@prefix ex: <${EX}> .\n@prefix schema: <${SCHEMA}> .\n\n${data}`);
  return ids;
}

/** read returns current facts that match a pattern on ?s, oldest first. Replaced facts are left out. */
const read = (client, pattern) => query(client, `${PREFIXES}SELECT DISTINCT ?id ?text ?about ?by ?date WHERE { ${pattern} ?s schema:text ?text ; schema:about ?about ; schema:author ?by ; schema:dateCreated ?date .
  FILTER NOT EXISTS { ?newer dcterms:replaces ?s } BIND(STR(?s) AS ?id) } ORDER BY ?date ?id`);

/** factsFor returns the current facts about the given files: about the file, its folders, and anything else in its folder. */
export async function factsFor(client, paths) {
  const exact = new Set(), inside = new Set();
  for (const p of [paths].flat().map(cleanPath).filter(Boolean)) {
    for (const f of [p, ...foldersOf(p)]) exact.add(thing(f));
    inside.add(thing(p));
    if (foldersOf(p).length) inside.add(thing(foldersOf(p).at(-1)));
  }
  if (!exact.size) return [];
  return read(client, `{ VALUES ?t { ${[...exact].join(" ")} } ?s ex:appliesTo ?t } UNION { VALUES ?f { ${[...inside].join(" ")} } ?t schema:isPartOf ?f . ?s ex:appliesTo ?t }`);
}

/** factsAround also follows links: facts about the files, then facts about what those mention, up to a number of steps. */
export const factsAround = async (client, paths, steps = 2) => follow(client, await factsFor(client, paths), steps);

/** follow returns the given facts, and then the facts about what they mention, up to a number of steps. */
export async function follow(client, start, steps = 2) {
  const found = new Map(start.map((f) => [f.id, f])), seen = new Set();
  let from = [...found.keys()];
  for (let step = 0; step < steps && from.length; step += 1) {
    const things = (await query(client, `${PREFIXES}SELECT DISTINCT ?t WHERE { VALUES ?s { ${from.map((i) => `<${i}>`).join(" ")} } ?s schema:mentions ?t }`)).map((r) => r.t).filter((t) => !seen.has(t));
    things.forEach((t) => seen.add(t));
    const next = things.length ? await read(client, `VALUES ?t { ${things.map((t) => `<${t}>`).join(" ")} } ?s ex:appliesTo ?t .`) : [];
    from = next.filter((f) => !found.has(f.id)).map((f) => f.id);
    for (const f of next) found.set(f.id, f);
  }
  return [...found.values()]; // Nearest first: the files' own facts, then each step, oldest first within one.
}

/** search returns the current facts whose words or meaning match. */
export async function search(client, text, limit = 10) {
  embedding.querying = true;
  let found;
  try { found = (await run(client, "searchWorld", { query: text, topK: limit, include: { predicates: [`${SCHEMA}text`] } })).results; }
  finally { embedding.querying = false; }
  const ids = [...new Set(found.map((r) => r.subject.replace(/^<|>$/g, "")))];
  if (!ids.length) return [];
  const rows = await read(client, `VALUES ?s { ${ids.map((i) => `<${i}>`).join(" ")} }`);
  return rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

/** factsForChange returns what the outside check should read: facts about the changed files, then search results. */
export async function factsForChange(client, files, queries, topK = 10) {
  const found = new Map((await factsFor(client, files)).map((f) => [f.id, f]));
  for (const q of queries) for (const f of await search(client, q, topK)) found.set(f.id, f);
  return [...found.values()].sort((a, b) => a.date.localeCompare(b.date)).map((f) => `- ${f.date}, ${f.by}, about ${f.about}: ${f.text}`);
}
