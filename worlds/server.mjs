// Stdio MCP server exposing @wazootech/tools over a local Worlds graph.
// WORLD_DIR holds imports.jsonl (replayed at start) and calls.jsonl (evidence).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { createTools } from "@wazootech/tools";
import { asSchema } from "ai";
import { embedding, openWorld } from "./backend.mjs";

const dir = process.env.WORLD_DIR;
mkdirSync(dir, { recursive: true });
const imports = join(dir, "imports.jsonl");
const backend = process.env.WORLD_BACKEND ?? "memory";
const client = await openWorld(backend, dir);
const all = createTools({ client });
const tools = { searchWorld: all.searchWorld, executeSparql: all.executeSparql, importRdf: all.importRdf };

// SQLite keeps its own file; only the in-memory world needs a replay.
if (backend === "memory" && existsSync(imports)) {
  for (const line of readFileSync(imports, "utf8").split("\n").filter(Boolean)) {
    await tools.importRdf.execute(JSON.parse(line), { toolCallId: "replay", messages: [] });
  }
}

const server = new Server({ name: "worlds", version: "1.0.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: await Promise.all(Object.entries(tools).map(async ([name, t]) => ({
    name, description: t.description, inputSchema: await asSchema(t.inputSchema).jsonSchema,
  }))),
}));
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  const input = params.arguments ?? {};
  let text, isError = false;
  try {
    embedding.querying = params.name === "searchWorld";
    const out = await tools[params.name].execute(input, { toolCallId: "mcp", messages: [] });
    text = JSON.stringify(out) ?? "ok";
    if (params.name === "importRdf") appendFileSync(imports, JSON.stringify(input) + "\n");
  } catch (error) {
    text = String(error?.message ?? error);
    isError = true;
  }
  appendFileSync(join(dir, "calls.jsonl"), JSON.stringify({ tool: params.name, input, output: text.slice(0, 2000), isError }) + "\n");
  return { content: [{ type: "text", text }], isError };
});
await server.connect(new StdioServerTransport());
