// How often would a plan mislead us? bun power.mjs   Simulated runs only.
// Each scenario has its own difficulty, because repeats of one scenario resemble each other.
let seed = 42; const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const runs = (p, n) => { let k = 0; for (let i = 0; i < n; i += 1) k += random() < p; return k; };
const clip = (p) => Math.min(0.97, Math.max(0.03, p)), TRIES = 20_000;
/** wins says how often A is called the winner: a lead of `lead` points, and ahead in most scenarios that differ, at least `least`. */
function wins({ scenarios, repeats, lead, least, gain }) {
  let won = 0;
  for (let t = 0; t < TRIES; t += 1) {
    let a = 0, b = 0, up = 0, down = 0;
    for (let s = 0; s < scenarios; s += 1) {
      // Without a gain both setups still differ a little per scenario, in a random direction.
      const base = 0.15 + 0.7 * random(), noise = 0.2 * (random() - 0.5), x = runs(clip(base + gain + noise), repeats), y = runs(clip(base - noise), repeats);
      a += x; b += y; up += x > y; down += y > x;
    }
    won += (100 * (a - b)) / (scenarios * repeats) >= lead && up >= least && up > down;
  }
  return `${((100 * won) / TRIES).toFixed(1)}%`;
}
console.log("| Scenarios | Runs each | Lead needed | Scenarios ahead | Wins with no real gain | with +20 points | +30 | +40 |\n|---|---|---|---|---|---|---|---|");
for (const [scenarios, repeats] of [[5, 3], [5, 4], [5, 6], [5, 8], [10, 3]]) for (const lead of [15, 20, 25, 33])
  console.log(`| ${scenarios} | ${repeats} | ${lead} | ${Math.ceil(scenarios * 0.6)} | ${[0, 0.2, 0.3, 0.4].map((gain) => wins({ scenarios, repeats, lead, least: Math.ceil(scenarios * 0.6), gain })).join(" | ")} |`);
