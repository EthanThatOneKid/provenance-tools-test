// What search returns. Each example runs in kit.test.mjs, so none of them can go stale.
// The examples are about a garden, so that they give no hint about the benchmark's tasks.
// `only` marks a guide that fits one store; all other words are the same for every store.
/** What happens to a replaced fact differs by store, and a guide must not promise an agent more than it gets. */
const REPLACED = { worlds: "Replaced facts are left out.", file: "A replaced fact can still be returned beside the newer one, which says what it replaces. The newer one counts." };
export const DOCS = [
  { title: "Before you change code: read what is recorded about the files", words: "rules rule lookup find files folder change edit before constraints",
    text: "factsFor takes the files you will change. It returns the current facts about them, their folders and the rest of their folder, and then facts about what those mention, nearest first, as { id, text, about, by, date }. ${REPLACED} Add a search for anything that is not tied to a file.",
    code: 'const rules = await world.factsFor(["garden/water.py"]);\nconst more = await world.search("watering in winter", 5);\nreturn { rules, more };' },
  { title: "Record a rule or a decision", words: "save store remember write import rdf turtle add fact decision reason",
    text: "remember takes plain fields and returns ids. No RDF is needed. text, reason, by and appliesTo are required. appliesTo lists files, folders or topics. Give an array to save several facts, all or none. If the fact names something with facts of its own, list it in mentions, so that later lookups reach it. A date is optional and defaults to today.",
    code: 'return await world.remember({\n  text: "Watering follows the greenhouse clock.",\n  reason: "The two used to drift apart.",\n  by: "gardener",\n  appliesTo: ["garden/water.py"],\n  mentions: ["greenhouse"],\n});' },
  { title: "Replace a rule that changed", words: "replace update change outdated old supersede correct delete",
    text: "Find the old fact and pass its id as replaces. ${REPLACED}",
    code: 'const [old] = await world.search("watering starts at 06:00", 1);\nreturn await world.remember({\n  text: "Watering starts at 07:00.",\n  reason: "The neighbours asked for it.",\n  by: "gardener",\n  appliesTo: ["garden"],\n  replaces: old.id,\n});' },
  { title: "Ask a precise question with SPARQL", only: "worlds", words: "sparql query select count filter who when author date advanced",
    text: "query runs a read-only SPARQL query and returns rows as plain objects. Facts have schema:text, schema:author, schema:dateCreated and ex:appliesTo. Use it for counting and filtering; use search for words.",
    code: 'return await world.query(`\n  PREFIX schema: <https://schema.org/>\n  SELECT ?by (COUNT(?f) AS ?facts) WHERE { ?f schema:text ?t ; schema:author ?by }\n  GROUP BY ?by ORDER BY DESC(?facts) LIMIT 5`);' },
  { title: "Limits of execute", words: "limits error timeout sandbox network files memory",
    text: "The code is the body of an async JavaScript function. It can reach only world: no files, network or imports. It may run for 30 seconds, make 50 world calls, and return 20,000 characters. Return only what you need.",
    code: 'const facts = await world.factsFor(["garden"]);\nreturn facts.filter((f) => f.date > "2026-06-01").map((f) => f.text);' },
];

// In the first paid trials, 4 of 4 agents took this for a search of the memory, read "No match", and never looked anything up.
const NOTE = "These are guides. Nothing has been looked up in the project memory yet: use execute for that.";
/** searchDocs returns the best matches. When nothing matches, it returns how to look up facts, and every title. */
export function searchDocs(query = "", store = "worlds") {
  const docs = DOCS.filter((d) => !d.only || d.only === store);
  const asked = query.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  const ranked = docs.map((d) => ({ d, score: asked.filter((w) => `${d.title} ${d.words}`.toLowerCase().includes(w)).length })).filter((r) => r.score).sort((a, b) => b.score - a.score).slice(0, 2);
  const show = (d) => `## ${d.title}\n${d.text.replace("${REPLACED}", REPLACED[store])}\n\`\`\`js\n${d.code}\n\`\`\``;
  if (!ranked.length) return `${NOTE}\n\n${show(docs[0])}\n\nTopics:\n${docs.map((d) => `- ${d.title}`).join("\n")}`;
  return `${NOTE}\n\n${ranked.map(({ d }) => show(d)).join("\n\n")}`;
}
