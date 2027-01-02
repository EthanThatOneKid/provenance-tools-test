// What agent-written code gets as `world`, over either store. It accepts the spellings agents really use,
// and adds a note when a call came back empty for a reason the agent can't see. An empty list looks like "no rules".
import { cleanPath } from "./memory.mjs";

/** inRepo turns a full path inside the repository into a relative one: C:\x\repo\a\b.py and /c/x/repo/a/b.py become a/b.py. */
export function inRepo(path, root) {
  const plain = (p) => cleanPath(p).replace(/^\/([a-z])\//i, "$1:/"), full = plain(path), base = root && plain(root);
  if (base && full.toLowerCase() === base.toLowerCase()) return "";
  return base && full.toLowerCase().startsWith(`${base.toLowerCase()}/`) ? full.slice(base.length + 1) : cleanPath(path);
}
/** agentApi wraps a store for one execute call, and returns it with the notes that the call collected and the ids that it saved. */
export function agentApi(store, root) {
  const notes = [], saved = [], text = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
  const api = {
    factsFor: async (...given) => {
      const asked = given.flatMap((g) => (text(g) ? Object.values(g) : g)).flat(Infinity).filter((p) => typeof p === "string"), paths = asked.map((p) => inRepo(p, root)).filter(Boolean);
      const found = paths.length ? await store.factsFor(paths) : [];
      if (!found.length) notes.push(`factsFor(${JSON.stringify(asked)}) found nothing. That may be the spelling: give files as paths from the repository root, such as "garden/water.py", or a folder. world.search finds facts by words.`);
      return found;
    },
    search: async (given, limit) => {
      const o = text(given), words = o ? (o.query ?? o.text ?? o.q) : given, most = Number(limit?.limit ?? limit ?? o?.limit ?? 10) || 10;
      if (typeof words !== "string" || !words.trim()) throw new Error('search needs words, such as world.search("watering in winter", 5)');
      // In the second trials, 4 of 4 agents only searched, and a search that stops at the matches never uses a link.
      const hits = await store.search(words, most), all = await store.follow(hits);
      if (all.length > hits.length) notes.push(`The first ${hits.length} match your words. The other ${all.length - hits.length} are about things that those mention.`);
      return all;
    },
    remember: async (input) => {
      const local = (f) => (text(f) && Array.isArray(f.appliesTo) ? { ...f, appliesTo: f.appliesTo.map((p) => (typeof p === "string" ? inRepo(p, root) : p)) } : f);
      const ids = await store.remember(Array.isArray(input) ? input.map(local) : local(input));
      saved.push(...ids);
      return ids;
    },
    ...(store.query ? { query: store.query } : {}),
  };
  return { api, notes, saved };
}
