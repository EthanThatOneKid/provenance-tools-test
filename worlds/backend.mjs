// Picks the Worlds backend: memory (in-memory), sqlite (FTS5), nomic (FTS5 + Ollama vectors).
import { Database } from "bun:sqlite";
import { join } from "node:path";
import { MemoryStore, WazooSparqlEngine } from "@wazootech/sparql-engine";
import { WorldsSdk } from "@wazootech/worlds-sdk";
import { RdfjsQuadStore, RdfjsSearchIndex } from "@wazootech/worlds-sdk/rdfjs";
import { createSqliteWorldsSdk } from "@wazootech/worlds-sqlite";

// Nomic wants a different prefix for queries than for stored text, which
// EmbeddingService cannot express, so the caller flips this around a search.
export const embedding = { querying: false, calls: 0 };
const nomic = {
  async embed(texts) {
    const seen = embedding.querying ? asked : known, missing = [...new Set(texts)].filter((t) => !seen.has(t));
    if (missing.length) {
      const vectors = await request(missing);
      missing.forEach((t, i) => seen.set(t, vectors[i]));
    }
    return texts.map((t) => seen.get(t));
  },
};
/** Vectors of stored texts, so that text shared by several worlds is embedded once. */
const known = new Map();
/** Vectors of searches, which Nomic embeds with another prefix. */
const asked = new Map();
async function request(texts) {
  embedding.calls += 1;
  const prefix = embedding.querying ? "search_query: " : "search_document: ";
  const res = await fetch("http://127.0.0.1:11434/api/embed", {
    method: "POST",
    body: JSON.stringify({ model: "nomic-embed-text", input: texts.map((t) => prefix + t) }),
  });
  if (!res.ok) throw new Error(`ollama ${res.status}: ${await res.text()}`);
  return (await res.json()).embeddings;
}

export async function openWorld(kind, dir) {
  if (kind === "memory") {
    const store = new MemoryStore();
    return new WorldsSdk({
      quadStore: new RdfjsQuadStore({ store }),
      searchIndex: new RdfjsSearchIndex(store),
      sparqlEngine: new WazooSparqlEngine({ store }),
    });
  }
  return createSqliteWorldsSdk({
    path: join(dir, "world.sqlite"),
    createHandle: (path) => new Database(path),
    ...(kind === "nomic" ? { embeddingService: nomic, vectorDimensions: 768 } : { loadVectorExtension: false }),
  });
}

export { createTools } from "@wazootech/tools";
