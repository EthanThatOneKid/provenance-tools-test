// MCP server with two tools, search and execute. WORLD_DIR holds a world, or a DECISIONS.md when STORE=file.
// Apart from world.query, which needs SPARQL, both stores look the same to an agent.
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { openWorld } from "../backend.mjs";
import { searchDocs } from "./docs.mjs";
import { fileStore } from "./file.mjs";
import { factsAround, follow, query, remember, search } from "./memory.mjs";
import { executeCode } from "./execute.mjs";
import { agentApi } from "./api.mjs";

const dir = process.env.WORLD_DIR, store = process.env.STORE ?? "worlds";
const client = store === "worlds" && (await openWorld(process.env.WORLD_BACKEND ?? "nomic", dir));
const root = process.env.REPO_ROOT ?? process.cwd();
const base = store === "file" ? fileStore(join(dir, "DECISIONS.md")) : { factsFor: (paths, steps = 2) => factsAround(client, paths, steps), search: (text, limit = 10) => search(client, text, Math.min(limit, 50)), follow: (facts) => follow(client, facts), remember: (facts) => remember(client, facts), query: (sparql) => query(client, sparql) };
const TOOLS = [
  { name: "search", description: "Search the guides on how to use the project memory. It does not search the memory itself: to look up facts, use execute. Returns working examples.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "What you want to do, such as: record a decision" } }, required: ["query"] } },
  { name: "execute", description: "Run JavaScript against the project memory. The code is an async function body and returns a value. Look up facts with world.factsFor(files) and world.search(text, limit). Both add facts about what those mention. Record one with world.remember({ text, reason, by, appliesTo: [files] }). " + (store === "worlds" ? "world.query(sparql) is there too. " : "") + "Calls can be chained. " +
      'Example: return await world.factsFor(["src/app.py"]);',
    inputSchema: { type: "object", properties: { code: { type: "string", description: "Body of an async function" } }, required: ["code"] } },
];
const server = new Server({ name: "memory", version: "2.0.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  const input = params.arguments ?? {};
  let out;
  if (params.name === "search") out = { text: searchDocs(String(input.query ?? ""), store) };
  else if (params.name === "execute" && typeof input.code === "string") { const { api, notes, saved } = agentApi(base, root), r = await executeCode(input.code, api);
    if (r.nothing && saved.length) notes.push(`Saved as ${saved.join(", ")}.`);
    else if (r.nothing) notes.push("Your code ran but returned nothing. Put return before the result, such as: return await world.factsFor([\"garden/water.py\"]);");
    out = { text: (r.ok ? JSON.stringify(r.result, null, 1) : `Error: ${r.error}`) + notes.map((n) => `\n\nNote: ${n}`).join(""), isError: !r.ok, calls: r.calls }; }
  else out = { text: params.name === "execute" ? "Error: code must be a string" : `Error: unknown tool ${params.name}`, isError: true };
  appendFileSync(join(dir, "calls.jsonl"), JSON.stringify({ tool: params.name, input, output: out.text.slice(0, 2000), isError: Boolean(out.isError), calls: out.calls }) + "\n");
  return { content: [{ type: "text", text: out.text }], isError: Boolean(out.isError) };
});
await server.connect(new StdioServerTransport());
