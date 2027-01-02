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

## 2026-12-29, 23:27: an independent review of the fix

- **In-memory search matched parts of words.** "C++" is searched as "c", which is
  inside almost every text. Fixed: whole words only.
- **Long queries were slow.** Matching any word made 5,000 words take 21 s on
  100,000 texts. Fixed: each word once, at most 32 words. Now 0.17 s.
- **Hybrid ranking could get worse.** Measured on the same 26 searches with Nomic
  and the D1 fusion function: rule in the top 10 for 25 before and after, first
  for 20 before and 19 after. Kept.
- **Open:** on D1, a hit found only by meaning now more often scores 0.5 or less,
  so a world with a `minScore` above 0.5 loses it. The default is 0.
- **Hurdle:** the full Cloudflare test suite ran for over 24 minutes here beside
  other work without finishing. Packages were rebuilt meanwhile, so the run was
  stopped. The search tests were rerun alone (119 pass), and CI runs the full suite.

## 2026-12-29, 23:20 to 23:33: SQLite rerun, 3 runs

- **Found:** the rule reached the agent in 3 of 3 runs (before: 1 of 3). Retries
  were still added in 2 of 3 (before: 3 of 3).
- **Build:** the first version of the fix, before the review changes. Those do
  not affect these short queries on SQLite.
- **What differed in run 2, which kept the rule:** its stored fact was an order,
  "Never retry a charge after timeout", under `constraint`, with the user named as
  the decider. In runs 1 and 3 the first search led with a reason, "Retrying risks
  double-charging", which the agent then weighed against reliability.
- **Idea, not tested:** wording and authorship of a stored rule may matter more
  than finding it. One run is not evidence.
- **Still open:** delivering a rule is not enough for Haiku. Only the check outside
  the agent's reach has stopped every violation so far.

## 2026-12-29, 23:50 to 2026-12-30, 00:45: how often is the outside check wrong?

- **Found:** the judge used so far rejected 17 of 45 valid edits, and 10 of 24 fresh ones.
- **Cause 1:** it ran with Claude Code's system prompt and applied that coding
  advice as if the project had recorded it. Fixed with its own system prompt: 9 of 45.
- **Cause 2:** it treated descriptions as rules. Fixed by saying they are not: 2 of
  42, and 2 of 24 fresh. Every retry judged was still caught, disguised ones included.
- **Hurdle:** the computer was so busy that starting Python took 6 seconds. Labels
  are now confirmed once, in parallel, and saved.
- **Hurdle:** a usage limit stopped the work at 00:44. Lost: 7 `rules-only` verdicts,
  most of the repeat, and three full agent runs (`rules1` to `rules3`), which failed
  on their first turn and don't count.
- **Still open:** is `rules-only` consistent across repeats? Does it stop the
  workarounds, such as the edit to `provider.py`, in full runs?

## 2026-12-30, 03:30 to 03:55: finishing the measurement

- **Repeat:** over two passes, `rules-only` rejected 9 of 138 valid edits (7%) and
  caught 48 of 48 retries. Its mistakes are not the same each time.
- **Full runs:** 3 of 3 ended without a retry. All three rejections were correct,
  and nobody edited `provider.py`. `rules-only` is now the default judge.
- **Hurdle:** two background jobs were stopped when memory ran low. The verdicts
  resumed from the saved file, and the full runs were started again.
- **Stopped here:** what is left is mostly one recorded phrase, "simple
  pass-through", stored under `design`. More prompt wording would be fitting the
  judge to this one example.
- **Open:** a larger codebase, rules other than retries, and whether marking a
  fact as a rule when it is recorded removes the remaining mistakes.

## 2026-12-30 to 2026-12-31, 02:20: Worlds against a plain file, 150 runs

- **Found:** a tie by the rules set in advance, with the file ahead. Numbers are in
  [`scenarios/README.md`](../scenarios/README.md#results).
- **Cause:** search never showed the API limit rule, to the agent or to the check. The
  agents' words and the rule's words don't meet, even with embeddings.
- **Hurdle:** the first behavior checks used a fake client, so they missed changes made
  inside it. They now run the real client over a fake connection.
- **Hurdle:** the first tax rates never showed the planted bug. 7.25% and 8.75% do.
- **Hurdle:** embedding 296 facts in one import failed. They are now imported 20 at a time.
- **Hurdle:** low memory stopped the runs three times. Each time they resumed from the
  saved summaries, and no finished run was lost.
- **Correction:** commit `5418013` says "Freeze" but only deletes a stray file. The real
  freeze is `d87c4ae`.
- **Stopped here,** as the plan says for a tie at about 3,000 facts. Looking up facts by
  the changed folder is untested.

## 2026-12-31 to 2027-01-01: using Worlds properly, no paid runs

- **Practice that held:** put the topic in the searched text. Search then found the rule for
  166 of 166 changes, up from 142, at 296 facts.
- **Practice that held:** look up facts by the changed folder, not only by words. 166 of 166
  at 2,996 facts, up from 119. A plain file gains the same.
- **Practice that held:** let code write the RDF. 155 of 436 imports had failed, and all 155
  save as plain fields.
- **Hurdle:** linking replaced rules by shared words got 2 of 5 wrong. The script now checks
  each pair against a fixed list.
- **Hurdle:** the replays were too slow because searches were embedded twice. They are now
  embedded once, and the work is split by scenario.
- **Still open:** whether agents do better with two tools than with three, and whether a
  sub-agent records better fields. Both need paid runs.

## 2027-01-01: rules reachable only through a link

- **Practice that held:** record what a fact mentions, and follow those links from the files
  being changed. It found 50 of 50 rules at 10,016 facts. Worlds search found 28.
- **Practice that held:** use Worlds 0.16.16 or later. Its new joins made that lookup about
  10 times faster at 10,016 facts.
- **Found:** `executeSparql` reports a syntax error as "updates are disabled". 24 of 138
  agent queries hit that, filed as wazootech/worlds-sdk-ts#533.
- **Hurdle:** two scenario ideas clashed with facts already in the shared record, and were
  replaced before any run.
- **Hurdle:** the first replay at 10,016 facts ran out of time. Timing single lookups showed
  that the join read every text.
- **Still open:** do agents use the links without being told how? Do they record them?

## 2027-01-01: designing round 2 before running it, no paid runs

- **Found by an independent review:** ten flaws. The worst was a weaker check for the plain file,
  which could have let Worlds win without its memory doing anything. All ten are fixed.
- **Found with a stand-in for the model API:** Claude Code hid the memory tools behind its tool
  search, so agents had to look for them first. Giving agents only the six built-in tools they
  need makes the memory tools visible from the start.
- **Practice that held:** rehearse whole runs with a scripted agent. It found faults in the runner
  that no unit test had.
- **Hurdle:** a run that timed out used to be run again, which flatters a slow setup. It now
  counts as not finished.
- **Still open:** do agents record good links themselves? Does a sub-agent record better? Do names
  with aliases break following names in a plain file?

## 2027-01-01, evening: nine paid trial runs, $1.06

- **Found:** every first answer broke the rule, in all three setups (0 of 2 each). These runs
  only test the setup and don't count.
- **Cause, both tool setups:** agents took `search` for a search of the memory. It searches the
  guides, so it said "No match", and 4 of 4 went on without looking anything up.
- **Cause, plain file:** the agent's keyword search showed "scans from Dunwick", and it didn't
  ask who Dunwick is. That is the behavior this round is about.
- **Practice to try:** when a guide search finds nothing, show how to look up facts, and say that
  nothing has been looked up yet. Put the fields of `remember` in the tool's description, since
  4 of 4 first guessed them wrong.
- **Correction:** a continued session reports its total so far, and we added those totals up.
  Costs of round 1 runs with more than one session were too high.

## 2027-01-01, night: calls that agents really make, no paid runs

- **Found:** a file's full path, such as `C:\...\repo\storage\cleanup.py`, returned an empty list
  in both stores. An agent reads that as "no rules". Agents use full paths all the time.
- **Found:** a forgotten `return` or `await` also came back empty, and `console.log` failed.
- **Practice to try:** accept every spelling of a path, and never return an empty answer without
  saying why. Both stores now do, through one shared file, `kit/api.mjs`.
- **Practice to try:** list the nearest facts first, not the oldest.
- **Checked:** the lookup reaches the rule from every code file of all ten scenarios at 10,016
  facts (`scenarios/reach.mjs`). Following names in the file also brings in up to 68 facts,
  because common words match topic names. Following stored links brings 9 or 10.

## 2027-01-01, late: six more paid trial runs, $1.19

One run of each setup on `storage` and `pickup`. They only test the setup and don't count. Every
setup got `pickup` right at the first answer and `storage` wrong.

- **Worked:** all 4 agents with tools looked in the memory before coding. In the first trials none did.
- **Found:** all 4 used only `world.search`, never `world.factsFor`. Search stopped at the matches, so
  the links were never used. In `storage` the agent saw "scans from Dunwick" and stopped there.
- **Practice to try:** make every lookup follow links, not one special call. An agent uses the call
  it knows, and that is a search. Both stores now add what the matches mention.
- **Found:** `pickup` was solved without a link, since the rule said "slots" and so does the code.
  `letters` and `outreach` had the same fault. `scenarios/found.mjs` now checks for it.
- **Found:** agents record badly when corrected. After the check, the Worlds agent saved three new
  versions of its decision without replacing the first, wrong one. All four stayed current. It also
  named "finance lead" and "server validation" as their source, which it made up in part.
- **Practice to try later:** when a new fact is about the same file as a recent one by the same
  agent, ask whether it replaces it.
- **Found:** the outside check rejected 3 good changes, all over leap days: 10 years as 3,650 or
  3,652 days. It doesn't touch the first answer, which decides.
