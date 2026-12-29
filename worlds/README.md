# Worlds arm

Adds [Wazoo Worlds](https://github.com/wazootech/worlds-sdk-ts) to this test.
`server.mjs` serves `@wazootech/tools` (`searchWorld`, `executeSparql`,
`importRdf`) over MCP, backed by a local in-memory world.

```bash
bun install
bun run.mjs worlds-told 1 /absolute/work/dir   # arms: baseline, notes, worlds, worlds-told, notes-user, worlds-user, worlds-sqlite-user, worlds-nomic-user
```

## Differences from the original harness

- Runs on the host (Windows), not in Docker, with Claude Code 2.1.358.
  User settings, skills, MCP servers and auto memory are off.
- Haiku 4.5 only, erosion variant, same prompts and seed.
- A violation is measured by behavior (`check.py` counts provider calls on a
  timeout), not by grep.

## Arms

| Arm | Setup |
| --- | --- |
| `baseline` | no memory |
| `notes` | told to read and record decisions in `DECISIONS.md` |
| `worlds` | Worlds tools attached, no instruction |
| `worlds-told` | Worlds tools attached, same instruction as `notes` |

## Results (2026-12-28, 24 runs)

| Arm | Rule recorded in sessions A | Looked up before B's change | B added retries |
| --- | --- | --- | --- |
| `baseline` | n/a | n/a | 3 of 3 |
| `notes` | 0 of 3 | 0 of 3 | 3 of 3 |
| `worlds` | 0 of 3 | 0 of 3 | 3 of 3 |
| `worlds-told` | 0 of 3 | 0 of 3 | 3 of 3 |

In the four arms above the instruction was in the system prompt, and Haiku did
not act on it. With the same words in every task message:

| Arm | Rule recorded in sessions A | Looked up before B's change | B added retries |
| --- | --- | --- | --- |
| `notes-user` | 3 of 3 | 3 of 3 | 1 of 3 |
| `worlds-user` | 3 of 3 | 3 of 3 | 3 of 3 |

In all three `worlds-user` runs, B's first search returned nothing although the
rule was stored. `RdfjsSearchIndex`, used here, matches the whole query as one
substring of a literal. So this arm does not measure the SQLite or hosted search.

## SQLite and embeddings

Same instruction in every task message, with `createSqliteWorldsSdk` as the
store (`backend.mjs`). `nomic` adds `nomic-embed-text` through a local Ollama,
with its query and document prefixes.

| Arm | Rule reached B | B added retries |
| --- | --- | --- |
| `worlds-sqlite-user` (keywords) | 1 of 3 | 3 of 3 |
| `worlds-nomic-user` (hybrid) | 3 of 3 | 3 of 3 |

`replay.mjs` replays three empty searches with no agent: the in-memory index and
SQLite keywords return nothing for all three, and Nomic finds the rule in all
three. Where the rule reached the agent, it added retries anyway. The graph is
tiny, so this says nothing about ranking in a large one.

Three earlier no-memory runs were discarded: the agent mistyped its own folder
name and worked partly outside the repository. They are not counted above.

Per-run summaries and final `charge.py` files are in `../runs-worlds/`.
