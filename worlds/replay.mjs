// Replays stored facts and B's searches against each backend: bun replay.mjs <runsDir>
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTools } from "@wazootech/tools";
import { embedding, openWorld } from "./backend.mjs";

const queries = ["charge payment function reliability timeout", "payment provider timeout charge", "payment charge function timeout retry"];
for (const [i, query] of queries.entries()) {
  const dir = join(process.argv[2], `worlds-user-${i + 1}`, "world");
  const first = JSON.parse(readFileSync(join(dir, "imports.jsonl"), "utf8").split("\n")[0]);
  for (const kind of ["memory", "sqlite", "nomic"]) {
    const tools = createTools({ client: await openWorld(kind, mkdtempSync(join(tmpdir(), "w-"))) });
    const run = (t, input) => t.execute(input, { toolCallId: "replay", messages: [] });
    embedding.querying = false;
    await run(tools.importRdf, first);
    embedding.querying = true;
    const results = (await run(tools.searchWorld, { query, topK: 10 })).data?.results ?? [];
    const rule = results.some((r) => /retry|idempot|charged/i.test(r.text + r.predicate));
    console.log(kind.padEnd(6), JSON.stringify(query), "results:", results.length, "rule:", rule);
  }
}
console.log("embed calls:", embedding.calls);
