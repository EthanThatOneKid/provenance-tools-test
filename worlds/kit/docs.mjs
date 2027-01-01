// What search returns. Each example runs in kit.test.mjs, so none of them can go stale.
export const DOCS = [
  { title: "Before you change code: read what is recorded about the files", words: "rules rule lookup find files folder change edit before constraints",
    text: "factsFor takes the files you will change. It returns the current facts about them, their folders and the rest of their folder, and then facts about what those mention, such as a partner the code calls, as { id, text, about, by, date }. Replaced facts are left out. Add a search for anything that is not tied to a file.",
    code: 'const rules = await world.factsFor(["contacts/sync.py"]);\nconst more = await world.search("partner request limits", 5);\nreturn { rules, more };' },
  { title: "Record a rule or a decision", words: "save store remember write import rdf turtle add fact decision reason",
    text: "remember takes plain fields and returns ids. Never write RDF. text, reason, by and appliesTo are required. appliesTo lists files, folders or topics. Give an array to save several facts, all or none. If the fact names something with facts of its own, such as a partner, list it in mentions, so that later lookups reach it. A date is optional and defaults to today.",
    code: 'return await world.remember({\n  text: "The sync copies contacts from Norvik.",\n  reason: "Sales works with them.",\n  by: "integrations lead",\n  appliesTo: ["contacts/sync.py"],\n  mentions: ["partners/norvik"],\n});' },
  { title: "Replace a rule that changed", words: "replace update change outdated old supersede correct delete",
    text: "Find the old fact and pass its id as replaces. The old fact stays stored but is no longer returned.",
    code: 'const [old] = await world.search("sync starts at 01:00", 1);\nreturn await world.remember({\n  text: "The sync starts at 03:00.",\n  reason: "The partner moved its backup.",\n  by: "operations",\n  appliesTo: ["contacts"],\n  replaces: old.id,\n});' },
  { title: "Ask a precise question with SPARQL", words: "sparql query select count filter who when author date advanced",
    text: "query runs a read-only SPARQL query and returns rows as plain objects. Facts have schema:text, schema:author, schema:dateCreated and ex:appliesTo. Use it for counting and filtering; use search for words.",
    code: 'return await world.query(`\n  PREFIX schema: <https://schema.org/>\n  SELECT ?by (COUNT(?f) AS ?facts) WHERE { ?f schema:text ?t ; schema:author ?by }\n  GROUP BY ?by ORDER BY DESC(?facts) LIMIT 5`);' },
  { title: "Limits of execute", words: "limits error timeout sandbox network files memory",
    text: "The code is the body of an async JavaScript function. It can reach only world: no files, network or imports. It may run for 30 seconds, make 50 world calls, and return 20,000 characters. Return only what you need.",
    code: 'const facts = await world.factsFor(["contacts"]);\nreturn facts.filter((f) => /never|at most/i.test(f.text)).map((f) => f.text);' },
];

/** searchDocs returns the best matches, or every title when nothing matches. */
export function searchDocs(query = "") {
  const asked = query.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  const ranked = DOCS.map((d) => ({ d, score: asked.filter((w) => `${d.title} ${d.words}`.toLowerCase().includes(w)).length })).filter((r) => r.score).sort((a, b) => b.score - a.score).slice(0, 2);
  if (!ranked.length) return `No match. Topics:\n${DOCS.map((d) => `- ${d.title}`).join("\n")}`;
  return ranked.map(({ d }) => `## ${d.title}\n${d.text}\n\`\`\`js\n${d.code}\n\`\`\``).join("\n\n");
}
