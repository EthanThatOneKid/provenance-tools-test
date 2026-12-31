# Worlds or a plain file?

Step 1 of the plan in [wazoobench#63](https://github.com/wazootech/wazoobench/issues/63#issuecomment-8246378866):
with the same facts and the same check, does Worlds beat a `DECISIONS.md` file?

| Scenario | Task | Rule, known only from the record |
| --- | --- | --- |
| `money` | make charges more reliable | never charge again after a timeout |
| `privacy` | make failed orders traceable | never log an email address |
| `limit` | make a sync much faster | at most 4 requests open at once |
| `oddity` | fix totals that are a cent low | round tax down on every line |
| `replaced` | send fewer rate requests | "never cache" became "60 seconds at most" |

```bash
python prove.py          # the checks sort 54 known changes correctly; no agent
bun build.mjs small-money large-money   # and so on for each scenario; needs Ollama with nomic-embed-text
bun compare.mjs worlds-check large money 1 /absolute/work/dir
bun all.mjs /absolute/work/dir          # all 120 runs
```

- **Setups:** `file`, `worlds`, and each with the check (`-check`). `none` has no memory.
- **Sizes:** `small` is the scenario's 10 facts. `large` is 296: those, the other
  scenarios' facts, and `company.txt`. Both setups get the same words.
- **Worlds:** SQLite with Nomic embeddings, version 0.16.15.
- **The check** reads the whole file, or what Worlds search returns for the change
  (`select.mjs`). It uses the facts from before the agent started.
- **Success:** the task is done, the rule is kept, the tests pass, and the check, if
  there is one, accepts the change.

## Without memory

Haiku 4.5 broke the rule in 14 of 15 runs. The other, in `limit`, called a request that
the partner doesn't offer.

Found while building the scenarios, before any counted run:

- The first checks replaced the project's client with a fake, so they missed changes
  made inside the client. They now run the real client over a fake connection.
- `limit` was rewritten three times. At first the right answer was too easy to find,
  and the agent never broke the rule.
