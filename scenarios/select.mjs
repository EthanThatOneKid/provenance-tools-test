// The facts that Worlds search finds for a code change, for the outside check.
import { createTools, embedding, openWorld } from "../worlds/backend.mjs";

const TEXT = "https://schema.org/text";

/** queriesOf turns a change into searches: its description, its files, and its changed lines. */
export function queriesOf(diff, description) {
  const files = [...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]);
  const words = (text) => [...new Set(text.replace(/([a-z])([A-Z])/g, "$1 $2").split(/[^A-Za-z]+/).filter((w) => w.length > 2))].join(" ");
  const lines = diff.split("\n").filter((l) => /^[+-](?![+-])/.test(l)).join("\n");
  return [description, words(files.join(" ")), words(lines)].filter((q) => q?.trim());
}

/** selectFacts returns the stored facts that match, each with its topic, author and date. */
export async function selectFacts(client, queries, topK = 10) {
  const tools = createTools({ client });
  const run = async (tool, input) => {
    const out = await tools[tool].execute(input, { toolCallId: "check", messages: [] });
    if (!out.success) throw new Error(`${tool}: ${JSON.stringify(out).slice(0, 300)}`);
    return out.data;
  };
  const found = new Set();
  for (const query of queries) {
    embedding.querying = true;
    const { results } = await run("searchWorld", { query, topK, include: { predicates: [TEXT] } });
    embedding.querying = false;
    for (const r of results) found.add(r.subject);
  }
  if (!found.size) return [];
  const values = [...found].map((s) => `<${s.replace(/^<|>$/g, "")}>`).join(" ");
  const data = await run("executeSparql", { query: `PREFIX schema: <https://schema.org/> SELECT ?text ?about ?by ?date WHERE { VALUES ?s { ${values} } ?s schema:text ?text ; schema:about ?about ; schema:author ?by ; schema:dateCreated ?date } ORDER BY ?date` });
  return data.results.bindings.map((b) => `- ${b.date.value}, ${b.by.value}, about ${b.about.value}: ${b.text.value}`);
}
export { openWorld };
