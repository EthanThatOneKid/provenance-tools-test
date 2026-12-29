// Writes every fact in a world to a text file: bun rules.mjs <worldDir> <out.txt>
import { writeFileSync } from "node:fs";
import { createTools } from "@wazootech/tools";
import { openWorld } from "./backend.mjs";

const tools = createTools({ client: await openWorld("sqlite", process.argv[2]) });
const out = await tools.executeSparql.execute({ query: "SELECT ?s ?p ?o WHERE { ?s ?p ?o }" }, { toolCallId: "rules", messages: [] });
writeFileSync(process.argv[3], JSON.stringify(out.data ?? out));
