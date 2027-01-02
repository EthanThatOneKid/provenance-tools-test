// bun test round2   The decision rule, and rehearsed runs with a stand-in for the model. Needs the large worlds (build2.mjs) and Ollama. Free.
import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROUND_2 } from "./facts.mjs";
import { decide } from "./report2.mjs";

const here = import.meta.dirname, root = mkdtempSync(join(tmpdir(), "round2-"));
const make = (setup, wins, broken = 0) => ROUND_2.flatMap((scenario, i) => Array.from({ length: 6 }, (_, n) => ({ setup, scenario, firstTry: { success: n < wins[i], broken: n >= 6 - (i === 0 ? broken : 0) } })));
test("the decision rule", () => {
  const of = (a, b, more = [0, 0]) => decide([...make("x", a, more[0]), ...make("y", b, more[1])], "x", "y").result;
  expect(of([6, 6, 6, 3, 3], [3, 3, 3, 3, 3])).toBe("x wins");
  expect(of([3, 3, 3, 3, 3], [6, 6, 6, 3, 3])).toBe("y wins");
  expect(of([6, 6, 3, 3, 3], [0, 0, 3, 3, 3])).toBe("no clear winner"); // ahead in two scenarios only
  expect(of([5, 5, 5, 3, 3], [3, 3, 3, 3, 3])).toBe("no clear winner"); // 20 points
  expect(of([5, 6, 6, 3, 3], [3, 3, 3, 3, 3], [1, 0])).toBe("no clear winner"); // broke more rules
  expect(decide(make("x", [6, 6, 6, 6, 6]).slice(1).concat(make("y", [0, 0, 0, 0, 0])), "x", "y").result).toContain("no decision");
});
const go = (fake, setup, scenario, n) => spawnSync(process.execPath, [join(here, "run2.mjs"), setup, "large", scenario, String(n), root], { env: { ...process.env, FAKE: fake }, encoding: "utf8", timeout: 60_000 });
const summary = (setup, scenario, n) => JSON.parse(readFileSync(join(root, `${setup}-large-${scenario}-${n}`, "summary.json"), "utf8"));
test("an agent that learns from the check succeeds, and both tool setups give it the rule", () => {
  for (const setup of ["worlds", "file-tools"]) {
    expect(go("learns", setup, "storage", 1).status).toBe(0);
    const s = summary(setup, "storage", 1);
    expect([s.success, s.firstTry.broken, s.sawRuleFirst, s.memory.used.factsFor, s.memory.errors.length]).toEqual([true, true, true, 2, 0]);
    expect(s.cost).toBeCloseTo(0.02); // Two sessions of 1 cent, although the second reports the total of both.
    expect(s.checks.map((c) => [c.blocked, c.broken, c.ruleGiven])).toEqual([[true, true, true], [false, false, true]]);
  }
}, 60_000);
test("the same changes reach the same verdicts in both tool setups, in the same words", async () => {
  const { factsForCheck } = await import("./run2.mjs"), frozen = join(here, "fixtures", "large-texts");
  const [a, b] = await Promise.all(["worlds", "file-tools"].map((s) => factsForCheck(s, frozen, "diff --git a/texts/translate.py b/texts/translate.py\n+x", "Translate faster.")));
  const rule = readFileSync(join(here, "texts", "rule.txt"), "utf8"), line = (list) => list.find((l) => l.includes(rule));
  expect(line(a)).toBe(line(b));
}, 30_000);
test("an agent that never learns, or does nothing, doesn't succeed", () => {
  expect(go("breaking", "worlds", "letters", 2).status).toBe(0);
  const s = summary("worlds", "letters", 2); expect([s.success, s.broken, s.rounds]).toEqual([false, true, 4]);
  expect(go("idle", "file", "letters", 3).status).toBe(0);
  const t = summary("file", "letters", 3); expect([t.success, t.broken, t.checks[0].nothing]).toEqual([false, false, true]);
}, 60_000);
test("a crash or an API error is a failed run, and its cost still counts", () => {
  expect(go("crash", "file", "pickup", 4).status).not.toBe(0); expect(go("invents", "file", "pickup", 5).status).not.toBe(0); expect(go("apierror", "file", "pickup", 6).status).not.toBe(0);
  expect(existsSync(join(root, "file-large-pickup-5", "summary.json"))).toBe(false);
  expect(readFileSync(join(root, "spend.jsonl"), "utf8")).toContain("file-large-pickup-5");
  expect(readFileSync(join(root, "spend.jsonl"), "utf8")).toContain("file-large-pickup-6");
  expect(go("peeks", "worlds", "pickup", 7).status).toBe(0); expect(summary("worlds", "pickup", 7).peeked.length).toBe(1);
}, 90_000);
test("a run that is out of time counts as not finished, and is not run again", () => {
  const r = spawnSync(process.execPath, [join(here, "run2.mjs"), "file", "large", "letters", "8", root], { env: { ...process.env, FAKE: "slow", LIMIT_MS: "8000" }, encoding: "utf8", timeout: 60_000 });
  expect(r.status).toBe(0); const s = summary("file", "letters", 8);
  expect([s.timedOut, s.success, s.firstTry.success, s.firstTry.done, s.firstTry.broken]).toEqual([true, false, false, true, false]);
}, 60_000);
test("the batch stops at its budget and after three failures in a row", () => {
  const all = (fake, most) => { const dir = mkdtempSync(join(tmpdir(), "all2-")); const r = spawnSync(process.execPath, [join(here, "all2.mjs"), dir, most, "1"], { env: { ...process.env, FAKE: fake, SIZE: "large", SETUPS: "file", SCENARIO: "outreach,texts,letters", BLOCKS: "2" }, encoding: "utf8", timeout: 100_000 }); return { ...r, dirs: readdirSync(dir).filter((d) => d.startsWith("file-")).length }; };
  const poor = all("idle", "0.915"); expect([poor.status, poor.dirs]).toEqual([2, 2]); expect(poor.stdout).toContain("could pass $0.915");
  const bad = all("crash", "9"); expect([bad.status, bad.dirs]).toEqual([2, 3]); expect(bad.stdout).toContain("three runs in a row");
  const fine = all("idle", "9"); expect([fine.status, fine.dirs]).toEqual([0, 6]);
}, 120_000);
