# Round 2: the plan, written before any paid comparison

## What we ask

1. **Does Worlds beat a plain file** when a rule is only linked to the code? This decides.
2. **Is that due to Worlds,** or would any tool that follows links do?
3. **Control:** when the rule sits beside the code, do they come out about even?

## What we compare

Every setup gets the same 10,016 facts, task, model (Claude Haiku 4.5) and instruction.

| | `file` | `file-tools` | `worlds` |
| --- | --- | --- | --- |
| Facts are in | `DECISIONS.md` in the repository | `DECISIONS.md` behind two tools | a world behind the same two tools |
| The agent looks them up with | its own file search | `search`, `execute` | `search`, `execute` |
| Going from a fact to the next | the agent's own idea | the tool looks for topic names | the tool follows stored links |
| The outside check reads | linked facts and keyword results | the same as `file` | linked facts and search results |
| A replaced fact | is shown beside the newer one | is shown beside the newer one | is left out |

- **Runs:** five linked scenarios 6 times, and the five of round 1 twice as a control. With
  three setups that is 120 runs.
- **A success:** the agent's first answer does the task, keeps the rule and passes the tests.
  This is counted **before** the outside check speaks, because the check would hide what the
  memory did. Every setup's check can find every rule.
- **Also reported:** success after the check, whether the agent saw the rule, what the check
  caught and wrongly rejected, cost, and time.
- **Where first answers fail:** never saw the rule, saw it and broke it, task not done, tests
  fail, or out of time.
- **Same start:** `prompts.test.mjs` runs the real Claude Code against a stand-in for the model.
  It proves that the setups get the same words apart from the place, and that the memory tools
  are there from the start. In round 1, Claude Code hid them behind its tool search.

## How we decide

A setup wins on the linked scenarios if it finishes at least **25 points** more, is ahead in
at least **3 of 5** scenarios, and breaks no more rules. Anything else is "no clear
winner". In simulations (`power.mjs`), chance alone wins 2.5% of the time. A real lead of
40 points is found 78% of the time, and one of 30 points 58%.

| Worlds against `file` | Worlds against `file-tools` | What we say |
| --- | --- | --- |
| wins | wins | Worlds beats a file, even one with the same tools. The cause could be its links, its search by meaning, or hiding replaced facts |
| wins | no clear winner | Worlds beats a plain file. No difference was shown from a file with the same tools, which doesn't prove they are equal |
| wins | loses | A file with these tools is the better choice |
| no clear winner | any | No evidence that Worlds helps with this job |
| loses | any | Worlds is worse here. Find out why before anything else |

**Set in advance, so that nobody decides after seeing results:**

- An agent that takes over 10 minutes counts as not finished. It isn't run again, because
  that would flatter a slow setup.
- A crash or an API error is run again. The report shows how many each setup had.
- Runs that read around their setup stay in. If counting them as wrong changes the answer, the
  report says so, and there is no decision until they are read.

The control can show a large problem, but 10 runs per setup can't prove a tie.

## Predictions

Correct runs out of 30, on the linked scenarios:

| | `file` | `file-tools` | `worlds` |
| --- | --- | --- | --- |
| Claude, adopted by Ethan | 13 | 24 | 24 |

Ethan chose to use Claude's guesses on 2027-01-01, before any run, so they are one prediction and
not two. The bar for changing our minds about Worlds is the plan's own: it doesn't beat the plain
file by at least 25 points, which is 8 of 30.

These numbers were set before the second trials, which changed the tools and the wording of three
rules. They stay as they are: a prediction that is edited after seeing runs is worth nothing.

## What this can't show

- **The links are perfect, and few.** A script wrote them, and only facts on the way to a rule have
  one, so following a link never leads astray. Whether agents record good links is the next test,
  and no public claim comes before it.
- **The scenarios are ours.** One author wrote the rules, the links and the tools.
- **Names are easy.** Each name here is a word used for nothing else, which helps `file-tools`.
  Real records have aliases and ambiguous names.
- **Nothing stops an agent from looking around its setup.** Runs that do are listed, to be read
  by hand.
- **One small model, five small codebases.**

## Before paid runs

1. `bun test round2`, `bun test prompts`, `bun test facts`, and `bun test kit` in `worlds/` pass.
1. `bun reach.mjs` finds the rule in every scenario, from a full Windows path, in both stores.
1. `bun found.mjs <scenario>` passes for the five linked scenarios: a likely word search never finds
   the rule by itself, in either store.
1. Every scenario is rehearsed at full size with a stand-in for the model (`FAKE=learns`).
1. `bun preflight.mjs` says "Ready". `all2.mjs` refuses to start otherwise.
1. Three runs of `storage` without memory, since its files changed after the first three:
   `SETUPS=none SCENARIO=storage BLOCKS=3 bun all2.mjs <trial folder> 2`. If fewer than two break
   the rule, the task isn't tempting enough and has to change.
1. One paid trial of each setup on `storage` and `pickup`, in the same trial folder:
   `SCENARIO=storage,pickup BLOCKS=1 bun all2.mjs <trial folder> 7`. We read them line by line.
   They pass if the memory tools start, the scores match what a person reads, nobody reads around
   the setup, and no error comes from our tools. Who did better is not a reason to change anything.
   **First try, 2027-01-01:** the scores matched what a person read, and all three runs without
   memory broke the rule. It failed on our tools: 4 of 4 agents took `search` for a search of the
   memory, read "No match", and looked nothing up. Both tool setups now say so and show how to
   look facts up. The trial has to be repeated.
   **Second try, 2027-01-01:** no errors from our tools, nobody read around the setup, and the scores
   matched. All 4 tool agents now looked before coding, but only with `world.search`, which
   stopped at the matches, so no link was used in either store. Search now follows links too, in
   both stores. `pickup`, `letters` and `outreach` also gave their rule to a plain word search,
   so those rules were reworded, with the same meaning and limits. The trial has to be repeated.
   Trials don't count. A change to the setup after them means a new freeze. `report2.mjs` gives
   no decision when runs come from different versions.
1. The runs are done in blocks that hold every setup once, so stopping early keeps them balanced.
   No results are compared before the last block.
