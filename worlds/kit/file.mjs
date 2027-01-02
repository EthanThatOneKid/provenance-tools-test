// The same lookups for a plain DECISIONS.md, so that Worlds isn't compared with a weak opponent.
import { appendFileSync, readFileSync } from "node:fs";
import { cleanPath, foldersOf, problemsWith } from "./memory.mjs";

const words = (s) => (s.toLowerCase().replace(/([a-z])([A-Z])/g, "$1 $2").match(/[a-z0-9]+/g) ?? []).map((w) => (w.length > 3 ? w.replace(/(ies|es|s|ing|ed)$/, "") : w));
export const parse = (markdown) => markdown.split("\n").filter((l) => l.startsWith("- ")).map((line, i) => {
  const [, date = "", by = "", about = "", text = line] = /^- (\S+), (.+?), about (.+?): (.*)$/.exec(line) ?? [];
  return { line, id: `https://example.org/decisions/line-${i + 1}`, text: about ? `${about}: ${text}` : text, about, by, date };
});

/** linesFor returns the lines about the given files, their folders, and anything else in their folder. */
export function linesFor(facts, paths) {
  const all = paths.map(cleanPath);
  return facts.filter(({ about }) => about.split(", ").some((a) => all.some((p) => {
    const folder = foldersOf(p).at(-1);
    return a === p || foldersOf(p).includes(a) || a.startsWith(`${p}/`) || (folder && a.startsWith(`${folder}/`));
  })));
}

/** linesAround also follows names: when a line names another topic, it adds the lines about that topic. */
export const linesAround = (facts, paths, steps = 2) => followNames(facts, linesFor(facts, paths), steps);

/** followNames returns the given lines, and then the lines about topics that they name, up to a number of steps. */
export function followNames(facts, start, steps = 2) {
  const topics = new Map();
  for (const f of facts) topics.set(f.about, [...(topics.get(f.about) ?? []), f]);
  const found = new Set(start);
  let from = [...found];
  for (let step = 0; step < steps; step += 1) {
    // A line that names its own topic, as most do, isn't a link: following it would add everything about that topic.
    const said = from.map((f) => ({ about: f.about.split(", "), words: new Set(f.line.slice(f.line.indexOf(`about ${f.about}: `) + 8 + f.about.length).toLowerCase().match(/[a-z0-9]+/g) ?? []) }));
    const named = (t) => { const name = t.split("/").at(-1).toLowerCase().split("-"); return said.some((s) => !s.about.includes(t) && name.every((w) => s.words.has(w))); };
    from = [...topics].filter(([t]) => named(t)).flatMap(([, some]) => some).filter((f) => !found.has(f));
    from = facts.filter((f) => from.includes(f));
    from.forEach((f) => found.add(f));
  }
  return [...found]; // Nearest first, as in memory.mjs.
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

/** fileStore offers the same functions as a world, over a DECISIONS.md. It reads the file on each call. */
export function fileStore(path) {
  const load = () => parse(readFileSync(path, "utf8")), show = (facts) => facts.map(({ line: _, ...f }) => f);
  return {
    factsFor: async (paths, steps = 2) => show(linesAround(load(), [paths].flat(), steps)),
    follow: async (given, steps = 2) => { const all = load(), ids = given.map((g) => g.id); return show(followNames(all, ids.map((i) => all.find((f) => f.id === i)).filter(Boolean), steps)); },
    search: async (text, limit = 10) => show(searchLines(load(), String(text), Math.min(limit, 50))),
    remember: async (input) => {
      const facts = Array.isArray(input) ? input : [input], now = load(), problems = facts.flatMap((f, i) => problemsWith(f).map((p) => `fact ${i + 1}: ${p}`));
      if (!facts.length) problems.push("no facts given");
      for (const f of facts) if (!problems.length && f.replaces && !now.some((o) => o.id === f.replaces)) problems.push(`replaces: no fact has the id ${f.replaces}`);
      if (problems.length) throw new Error(`Nothing was saved. ${problems.join("; ")}`);
      const flat = (t) => t.replace(/\s+/g, " ").trim(), lines = facts.map((f) => {
        const old = f.replaces && now.find((o) => o.id === f.replaces);
        return `- ${f.date ?? new Date().toISOString().slice(0, 10)}, ${flat(f.by)}, about ${f.appliesTo.map(cleanPath).sort().join(", ")}: ${flat(f.text)}${old ? ` This replaces: ${old.text}` : ""} Reason: ${flat(f.reason)}`;
      });
      appendFileSync(path, lines.map((l) => `${l}\n`).join(""));
      return lines.map((_, i) => `https://example.org/decisions/line-${now.length + i + 1}`);
    },
  };
}
