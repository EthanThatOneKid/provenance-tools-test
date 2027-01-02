// Runs agent-written JavaScript in QuickJS (WebAssembly). The code can reach only the functions given to it.
import { getQuickJS, shouldInterruptAfterDeadline } from "quickjs-emscripten";

const LIMITS = { ms: 30_000, calls: 50, characters: 20_000, memory: 64 * 1024 * 1024 };

/** executeCode runs the body of an async function and returns { ok, result | error, nothing, calls }. Without a return value the result is what was logged, and `nothing` says that there was neither. */
export async function executeCode(code, api, limits = {}) {
  const max = { ...LIMITS, ...limits }, deadline = Date.now() + max.ms, calls = [];
  const runtime = (await getQuickJS()).newRuntime();
  runtime.setMemoryLimit(max.memory); runtime.setMaxStackSize(512 * 1024); runtime.setInterruptHandler(shouldInterruptAfterDeadline(deadline));
  const vm = runtime.newContext(), waiting = new Set();
  let failure;
  const host = vm.newFunction("host", (nameHandle, argsHandle) => {
    const name = vm.getString(nameHandle), args = vm.getString(argsHandle), promise = vm.newPromise();
    const settle = (ok, value) => { if (!vm.alive) return; const h = vm.newString(value); (ok ? promise.resolve : promise.reject)(h); h.dispose(); };
    const work = (async () => {
      if (calls.length >= max.calls) throw new Error(`more than ${max.calls} world calls`);
      calls.push(name);
      if (!Object.hasOwn(api, name)) throw new Error(`world.${name} does not exist; use ${Object.keys(api).join(", ")}`);
      return JSON.stringify((await api[name](...JSON.parse(args))) ?? null);
    })().then((v) => settle(true, v), (e) => settle(false, String(e?.message ?? e))).finally(() => waiting.delete(work));
    waiting.add(work);
    return promise.handle;
  });
  vm.setProp(vm.global, "host", host); host.dispose();
  const wrapped = `(() => { const call = globalThis.host; delete globalThis.host;
    const world = new Proxy({}, { get: (_, name) => name === "then" ? undefined : async (...a) => { let out; try { out = await call(String(name), JSON.stringify(a)); } catch (e) { throw new Error(String(e)); } return JSON.parse(out); } });
    const logs = []; globalThis.console = Object.fromEntries(["log", "info", "warn", "error"].map((k) => [k, (...a) => { logs.push(a.length > 1 ? a : a[0]); }]));
    const settle = async (v) => { v = await v; if (Array.isArray(v)) return Promise.all(v.map(settle)); if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = await settle(v[k]); return o; } return v; };
    return (async () => {\n${code}\n})().then(settle).then(async (v) => JSON.stringify({ value: v === undefined && logs.length ? await settle(logs) : v ?? null, nothing: v === undefined && !logs.length })); })()`;
  try {
    const started = vm.evalCode(wrapped, "code.js");
    if (started.error) { const e = vm.dump(started.error); started.error.dispose(); throw new Error(`${e.name}: ${e.message}`); }
    let result;
    const settled = vm.resolvePromise(started.value).then((r) => (result = r)); started.value.dispose();
    settled.catch(() => {});
    while (!result) {
      const jobs = runtime.executePendingJobs();
      if (jobs.error) { const e = vm.dump(jobs.error); jobs.error.dispose(); throw new Error(e.message ?? String(e)); }
      await new Promise((r) => setTimeout(r, 0));
      if (result) break;
      if (Date.now() > deadline) throw new Error(`stopped after ${max.ms / 1000} seconds`);
      if (!waiting.size && !runtime.hasPendingJob()) { await new Promise((r) => setTimeout(r, 5)); if (!result && !runtime.hasPendingJob()) throw new Error("the code waits for something that never happens"); }
      else if (waiting.size) await Promise.race([...waiting, new Promise((r) => setTimeout(r, Math.max(1, deadline - Date.now())))]);
    }
    if (result.error) { const e = vm.dump(result.error); result.error.dispose(); throw new Error(e?.message ? `${e.name}: ${e.message}` : String(e)); }
    const text = vm.getString(result.value); result.value.dispose();
    const { value, nothing } = JSON.parse(text);
    if (text.length > max.characters) throw new Error(`the result has ${text.length} characters, and the limit is ${max.characters}: return less`);
    return { ok: true, result: value, nothing, calls };
  } catch (error) { failure = /interrupted/.test(error.message) ? `stopped after ${max.ms / 1000} seconds` : error.message; return { ok: false, error: failure, calls }; }
  finally { try { vm.dispose(); runtime.dispose(); } catch { /* an interrupted promise can still hold handles */ } }
}
