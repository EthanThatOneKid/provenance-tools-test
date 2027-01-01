// The same lookups for a plain DECISIONS.md, so that Worlds isn't compared with a weak opponent.
import { cleanPath, foldersOf } from "./memory.mjs";

const words = (s) => (s.toLowerCase().replace(/([a-z])([A-Z])/g, "$1 $2").match(/[a-z0-9]+/g) ?? []).map((w) => (w.length > 3 ? w.replace(/(ies|es|s|ing|ed)$/, "") : w));
export const parse = (markdown) => markdown.split("\n").filter((l) => l.startsWith("- ")).map((line) => ({ line, about: /, about (.+?): /.exec(line)?.[1] ?? "" }));

/** linesFor returns the lines about the given files, their folders, and anything else in their folder. */
export function linesFor(facts, paths) {
  const all = paths.map(cleanPath);
  return facts.filter(({ about }) => about.split(", ").some((a) => all.some((p) => {
    const folder = foldersOf(p).at(-1);
    return a === p || foldersOf(p).includes(a) || a.startsWith(`${p}/`) || (folder && a.startsWith(`${folder}/`));
  })));
}

/** linesAround also follows names: when a line names another topic, it adds the lines about that topic. */
export function linesAround(facts, paths, steps = 2) {
  const topics = new Map();
  for (const f of facts) topics.set(f.about, [...(topics.get(f.about) ?? []), f]);
  const found = new Set(linesFor(facts, paths));
  let from = [...found];
  for (let step = 0; step < steps; step += 1) {
    const said = new Set(from.flatMap((f) => f.line.slice(f.line.indexOf(`about ${f.about}: `) + 8 + f.about.length).toLowerCase().match(/[a-z0-9]+/g) ?? []));
    from = [...topics].filter(([t]) => t.split("/").at(-1).split("-").every((w) => said.has(w.toLowerCase()))).flatMap(([, some]) => some).filter((f) => !found.has(f));
    from.forEach((f) => found.add(f));
  }
  return facts.filter((f) => found.has(f));
}

/** searchLines ranks lines by BM25, the usual keyword score. */
export function searchLines(facts, text, limit = 10) {
  const docs = facts.map((f) => words(f.line)), average = docs.reduce((n, d) => n + d.length, 0) / docs.length;
  const scores = new Float64Array(docs.length);
  for (const w of new Set(words(text))) {
    const counts = docs.map((d) => d.filter((x) => x === w).length), holders = counts.filter(Boolean).length;
    const weight = Math.log(1 + (docs.length - holders + 0.5) / (holders + 0.5));
    counts.forEach((c, i) => { if (c) scores[i] += (weight * c * 2.2) / (c + 1.2 * (0.25 + (0.75 * docs[i].length) / average)); });
  }
  return [...scores.keys()].filter((i) => scores[i] > 0).sort((a, b) => scores[b] - scores[a]).slice(0, limit).map((i) => facts[i]);
}

/** linesForChange is the file's version of factsForChange. */
export function linesForChange(markdown, files, queries, topK = 10) {
  const facts = parse(markdown), found = new Set(linesFor(facts, files));
  for (const q of queries) for (const f of searchLines(facts, q, topK)) found.add(f);
  return facts.filter((f) => found.has(f)).map((f) => f.line);
}
