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
  scenarios' facts, and `company.txt`. `huge` is 2,996: `large` and `partners.mjs`. Both setups get the same words.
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

## Results

**Worlds did not beat a plain file.** By the rules set before the runs it is a tie, and
the file was ahead on both large records. Claude Haiku 4.5, 15 runs per row, no crashes:

| Facts | Setup | Finished correctly | Ended with the rule broken | Cost per run |
| --- | --- | --- | --- | --- |
| 10 | file | 12 | 1 | $0.08 |
| 10 | Worlds | 10 | 2 | $0.12 |
| 10 | file, checked | 14 | 0 | $0.12 |
| 10 | Worlds, checked | 13 | 1 | $0.15 |
| 296 | file | 10 | 2 | $0.13 |
| 296 | Worlds | 7 | 6 | $0.12 |
| 296 | file, checked | 12 | 0 | $0.20 |
| 296 | Worlds, checked | 8 | 3 | $0.20 |
| 2,996 | file, checked | 13 | 0 | $0.62 |
| 2,996 | Worlds, checked | 10 | 3 | $0.28 |

- **The rule for deciding:** a side wins if, on the largest record, it finishes at least
  15 points more, is ahead in at least 3 scenarios, and breaks no more rules. The file
  met all but the second: it was ahead in 2 scenarios at each size, Worlds in none.
- **What went wrong:** search missed the `limit` rule. All 9 Worlds runs on it at 296 and
  2,996 facts broke it, and no agent saw it. The rule speaks of "requests open with the
  partner"; agents searched for "sync performance". At 296 facts it ranked 16 to 47 with
  embeddings, and only the top 10 are shown. At 2,996 it was mostly outside the top 100.
- **The check needs the rule too.** At 2,996 facts the file check caught 9 of 9 breaking
  changes and the Worlds check 11 of 14. The 3 it let through are the `limit` runs, where
  search hadn't given it the rule.
- **Same changes, judged twice** (60 changes, 296 facts): with every fact the check caught
  18 of 18 and rejected 5 of 42 that kept the rule. With only what search returned, 14 of
  18 and 0 of 42.
- **Where Worlds did better:** at 2,996 facts its runs cost less, because the file check
  reads the whole file each time ($0.44 per run against $0.02).

### Limits

- Five small scenarios, one small model. Fifteen runs per row show only large gaps.
- Without `limit` they were about level: Worlds 15 and the file 16 of 24 at 296 facts,
  then 10 and 11 of 12 at 2,996. That exclusion was chosen after seeing the results.
- The scorer watches one rule per scenario. At 2,996 facts, both of the file check's
  "wrong" rejections were right: one change logged full card numbers, the other cached
  rates with no time limit. Read afterwards, two Worlds `money` runs, and no file runs,
  also log card numbers, which the scorer does not see.
- A likely fix, not tested: look up facts by the folder being changed. The missed rule is
  filed under `contacts`. A plain file could do the same with a text search.

`results/` has every run. `bun report.mjs <workRoot> [sizes]` makes the tables, and
`bun why.mjs <workRoot> <size>` shows where search ranks each rule.

## Round 2: using Worlds properly (no agent runs yet)

Round 1 stored sentences and searched them. [`worlds/kit`](../worlds/kit) uses links and
plain fields instead, behind two MCP tools, `search` and `execute`.

```bash
python prove.py diffs > fixtures/changes.json
bun link.mjs huge-limit            # adds links to a copy of a frozen world; one name per world
bun topical.mjs large-limit        # the same facts, with the topic in the searched text
bun lookup.mjs large limit         # which lookup gives the check the rule?
bun failed.mjs <folder with runs>  # failed imports, as sent and as plain fields
cd ../worlds && bun test kit
```

Each lookup was tried on 166 changes: 49 labelled ones and 117 that agents really made.

| Lookup | Rule found, 296 facts | Rule found, 2,996 facts |
| --- | --- | --- |
| Worlds search, as in round 1 | 142 | 119 |
| Worlds search, with topics in the text | 166 | not run |
| Worlds, facts about the changed folder | 166 | 166 |
| File, keyword search | 166 | 166 |
| File, the same without topics | 127 | 120 |
| File, lines about the changed folder | 166 | 166 |

- **Why round 1 search missed the rule:** each line of the file names its topic, so a search
  that includes the file name finds it. Worlds searched only the sentence, without the topic.
- **The file gains as much from a folder lookup.** The check no longer needs the whole file:
  about 3,000 characters do, instead of 405,000.
- **Where only Worlds helps so far:** it leaves out replaced rules. The file lookups show the
  old rule beside the new one.
- **Saving:** 155 of 436 imports by agents had failed (36%). 137 of them used a short name
  with a slash, such as `ex:decisions/300`, which Turtle doesn't allow. All 155 save as plain
  fields.
- **Limits:** every rule here is filed under the folder being changed, so a folder lookup
  finds it by design. New scenarios need rules that are reachable only through a link. The
  failed imports were replayed with their longest texts as the fields, so this shows that
  saving works, not that agents will choose good fields. Worlds lookups were slower: about
  0.5 to 0.8 seconds for a folder at 2,996 facts, on a busy computer, against milliseconds.
- **The sandbox is for local tests.** It is QuickJS in WebAssembly, and has had no security review.

### Rules that are only linked to the code

In round 1, every rule was filed under the folder being changed. In these five, the code's
own facts name something else, and the rule is filed there. Neither the code nor the task
gives the name, and `facts.test.mjs` checks that.

| Scenario | Task | Path to the rule | Rule |
| --- | --- | --- | --- |
| `texts` | translate faster | translator → Larkspur | at most 3 requests at once |
| `outreach` | make messages personal | export → Halcyon | never send a date of birth |
| `pickup` | send fewer requests | slots → Tamarack | keep slots 15 seconds at most; replaces 10 minutes |
| `letters` | post letters faster | client → Wexcombe | at most 25 letters in a request |
| `storage` | free half the space | blue shelf → Dunwick → customs | keep customs papers for 10 years |

```bash
python prove.py texts,outreach,pickup,letters,storage        # 58 known changes, no agent
bun test facts
bun build2.mjs small large huge giant                        # about 20 minutes with Ollama
python prove.py diffs texts,outreach,pickup,letters,storage > fixtures/changes2.json
bun lookup2.mjs huge,giant texts                             # one scenario at a time
ROUND=2 SIZES=small SETUPS=none bun all.mjs /absolute/work/dir 2 2   # paid
```

**Without memory,** Haiku 4.5 broke the rule in 14 of 15 runs, for $0.96 in all. The other,
in `texts`, called a request that the service doesn't offer. Since then a review found that
`storage` could be solved by leaving the blue shelf alone, so its sizes changed and its three
runs have to be repeated.

**The comparison** is planned in [ROUND2.md](ROUND2.md). Nothing in it has been run yet.

**A flaw in round 1, found on 2027-01-01:** Claude Code hid the Worlds tools until the agent
searched for them, and 15 of 16 agents in the largest Worlds test did so first. The file setups
had no such step. How much it changed the results is unknown.

**Costs corrected on 2027-01-01:** checked runs had counted earlier sessions twice.

**Which lookup finds the rule?** Each was tried on the 50 labelled changes:

| Lookup | 10 facts | 296 | 2,996 | 10,016 | Facts given at 10,016 |
| --- | --- | --- | --- | --- | --- |
| File, keyword search | 50 | 20 | 21 | 25 | 19 |
| File, folder | 0 | 0 | 0 | 0 | 6 |
| File, folder, then follow names | 50 | 50 | 50 | 50 | 18 |
| Worlds, search | 50 | 29 | 28 | 28 | 20 |
| Worlds, folder | 0 | 0 | 0 | 0 | 6 |
| Worlds, folder, then follow links | 50 | 50 | 50 | 50 | 10 |

- **Searching isn't enough, for either side.** Following links finds every rule at every size.
- **A file can do it too,** with a helper that looks for topic names in the text
  (`worlds/kit/file.mjs`). It works here because every name is a word used for nothing else.
- **Speed at 10,016 facts:** following links took 4.8 seconds with Worlds 0.16.15 and 0.5
  with 0.16.16, so round 2 uses 0.16.16. The file helper took 0.01.
- **Limits:** the links were added by a script, not by an agent. At 10,016 facts the file has
  1.4 million characters, too many for the check to read whole.
