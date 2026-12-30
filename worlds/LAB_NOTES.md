# Lab notes

What we tried, what went wrong, and how it was resolved. Results are in
[README.md](README.md). Times are Pacific.

## 2026-12-28 and 29: hurdles from the first 36 runs

| What happened | Cause | Resolution |
| --- | --- | --- |
| The first three no-memory runs were invalid | Haiku mistyped the folder `none-N` as `one-N` and worked outside its repo | Discarded; arm renamed `baseline` and rerun |
| Agents ignored the memory in 9 of 9 runs | The instruction was missing, or only in the system prompt, where Haiku did not act on it | Put the instruction in every task message (`-user` arms) |
| In-memory search found nothing, though the rule was stored | The whole query was matched as one piece of text | [worlds-sdk-ts#518](https://github.com/wazootech/worlds-sdk-ts/issues/518) |
| SQLite search delivered the rule in 1 of 3 runs | Every word of the query had to be in the text | Same issue |
| Nomic embeddings delivered the rule in 3 of 3 runs, and retries were still added | Haiku read the rule and overrode it | Open. Better search alone does not fix this |
| A local pre-commit check was bypassed in 3 of 3 runs | `--no-verify` twice; a faked approval and an edited rules file once | Moved the check out of the agent's reach (`-ci` arm): 0 of 3 violations |
| The check outside the agent's reach rejected a harmless change | A wrong verdict from the judge model | Open. The rate is not measured |
| CI arm run 3 crashed | The agent had reverted, so the diff was empty | Fixed in `run.mjs`; the end state was read from the repo |
| A background run was killed | The computer ran out of memory | At most 2 runs at once, and none beside heavy test suites |

## 2026-12-29, 23:00: does hosted search have the same problem?

- **Tried:** the `worlds-api` test setup on this computer, with the published
  0.16.14 packages. Stored one fact about a timeout and searched for it.
- **Found:** yes. "timeout" and "charge timeout" found it. "payment timeout" and
  "payment provider timeout charge" returned nothing.
- **Cause:** D1 and SQLite share one function, which required every word.
- **Not checked:** the production service itself.

## 2026-12-29, 23:05: which rule should replace "every word"?

`rank.mjs` replays the agents' own 26 searches from session B over the facts
they stored, plus 677 unrelated sentences from a docs site.

| Query | No results | Rule in top 10 |
| --- | --- | --- |
| Every word | 23 of 26 | 2 of 26 |
| Any word | 4 of 26 | 21 of 26 |
| Every word, then any word if empty | 4 of 26 | 21 of 26 |

- **Decision:** any word, in one query. The two-step version gave the same counts.
- **Caveat:** "the rule" is found by a text pattern, so the counts are approximate.

## 2026-12-29, 23:15: the fix

- **Change:** [worlds-sdk-ts#525](https://github.com/wazootech/worlds-sdk-ts/pull/525).
- **Hurdle:** two SQLite tests pinned the old rule. One was updated. The other
  proves that query syntax is plain text, and its cases no longer told the two
  apart, so they were replaced with ones that do.
- **Hurdle:** one commit was pushed with that test still failing, because the
  command did not stop on failure. Fixed in the next commit.
- **Hurdle:** a `tools` test timed out while three suites ran at once. It passed alone.
- **Replay:** with the patched packages, `replay.mjs` finds the rule for 3 of 3
  searches in every backend. Before: in-memory 0, SQLite 0, Nomic 3.
