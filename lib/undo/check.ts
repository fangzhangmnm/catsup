// lib/undo/check.ts —— 命令的体检（大刀第三刀第 6 节）。created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第三刀）。
// 六条照老的 lib/commands 的 checkCommand（老的不 import，只照着读），换三处：
//   「一样」= look() 交回的值逐样比都一样（样子里算上什么归造的人；第五刀之二第 6 节起不转字符串，交回什么都行，照旧可以是字符串）；
//   第 3 条「改没改过」换成「历史的条数和游标没变」；
//   第 6 条不用哨兵命令，手势开着时直接 look。第 5 条没有例外（命令都能重放）。
// 起点里本来就有历史也行：第 4、5 条只看这一下多出来的那一条；这一下什么都没留下 = 样子也没变，不撤不重放。
import { gestureMeta, type Call, type Gestures } from "./gestures.ts";
import { show } from "./show.ts";

type Made<W> = { readonly gestures: Gestures<W>; readonly look: () => unknown };
const isPlainObj = (v: object) => { const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null; };
/** 两份一样不一样，逐样走：原始值按 Object.is；清单逐项；字典逐键（键的先后也算）；带类型的数组逐个数；别的按是不是同一个对象。
 *  一样 = null；不一样 = 第一处在哪（一路的键和下标）和两边各是什么。 */
function diffAt(a: unknown, b: unknown, at = ""): string | null {
  if (Object.is(a, b)) return null;
  const here = () => `at ${at || "(top)"}: ${show(a)} vs ${show(b)}`;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return here();
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b) || Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return here();
    const x = a as unknown as ArrayLike<number>, y = b as unknown as ArrayLike<number>;
    if (x.length !== y.length) return `at ${at || "(top)"}: length ${x.length} vs ${y.length}`;
    for (let i = 0; i < x.length; i++) if (!Object.is(x[i], y[i])) return `at ${at}[${i}]: ${show(x[i])} vs ${show(y[i])}`;
    return null;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return here();
    if (a.length !== b.length) return `at ${at || "(top)"}: length ${a.length} vs ${b.length}`;
    for (let i = 0; i < a.length; i++) { const d = diffAt(a[i], b[i], `${at}[${i}]`); if (d) return d; }
    return null;
  }
  if (!isPlainObj(a) || !isPlainObj(b)) return here();
  const ka = Object.keys(a), kb = Object.keys(b);
  for (let i = 0; i < Math.max(ka.length, kb.length); i++) {
    if (ka[i] !== kb[i]) return `at ${at || "(top)"}: key #${i} is ${show(ka[i])} vs ${show(kb[i])}`;
    const d = diffAt((a as Record<string, unknown>)[ka[i]], (b as Record<string, unknown>)[kb[i]], `${at}.${ka[i]}`);
    if (d) return d;
  }
  return null;
}

export async function checkCommand<W>(make: () => Made<W>, call: Call, other?: Call): Promise<void> {
  const name = call?.name;
  const fail = (k: number, what: string): never => { throw new Error(`checkCommand ${name}: check ${k} (${what})`); };
  const fresh = (): Made<W> => {
    const m = make();
    if (!m || typeof m !== "object" || typeof m.look !== "function" || !m.gestures) throw new Error("checkCommand: make() returns { gestures, look }");
    if (m.gestures.busy) throw new Error("checkCommand: make() handed back something with a gesture or a step open");
    return m;
  };
  const look = async (m: Made<W>): Promise<unknown> => await m.look();
  const same = async (k: number, what: string, a: unknown, b: unknown): Promise<void> => { const d = diffAt(a, b); if (d) fail(k, `${what}: ${d}`); };
  const cursor = (m: Made<W>) => { const h = m.gestures.history; return `${h.entries().length}/${h.position}`; };
  const top = (m: Made<W>) => m.gestures.history.peek("undo");

  { const m = fresh(), t = m.gestures.table;
    if (typeof name !== "string" || !t.get(name)) throw new Error(`checkCommand: unknown command ${String(name)}`); }

  // 先看它跑起来抛不抛
  let throws = false;
  { const A = fresh(); try { A.gestures.do(call); } catch { throws = true; } }
  if (throws) {
    // 6. 抛了不留半截：手势里 run(call) 抛了之后和调之前一样、手势还开着、calls 里没有它
    const A = fresh(), l0 = await look(A), c0 = cursor(A);
    const x = A.gestures.begin({ label: "check 6" });
    let threw = false; try { x.run(call); } catch { threw = true; }
    if (!threw) fail(6, "it threw under do but not under run");
    if (x.closed || A.gestures.open !== x) fail(6, "the gesture closed after the command threw");
    if (x.calls.length !== 0) fail(6, "the call that threw was kept in calls");
    await same(6, "it left something behind after throwing", l0, await look(A));
    x.cancel();
    if (cursor(A) !== c0) fail(6, "history changed");
    return;
  }
  // 1. 跑两遍一样（样子、交回的值）
  { const A = fresh(), B = fresh(); const ra = A.gestures.do(call), rb = B.gestures.do(call);
    await same(1, "two runs differ", await look(A), await look(B));
    const d = diffAt(ra, rb); if (d) fail(1, `return values differ: ${d}`); }
  // 2. 先预演别的再预演它 = 直接做它（样子、历史那一条的 calls）
  if (other !== undefined) {
    const A = fresh(), B = fresh();
    const x = A.gestures.begin({ label: "check 2" }); x.preview(other); x.preview(call); x.commit();
    B.gestures.do(call);
    await same(2, "preview(other) then preview(call) differs from do(call)", await look(A), await look(B));
    const d = diffAt(gestureMeta(top(A))?.calls ?? null, gestureMeta(top(B))?.calls ?? null);
    if (d) fail(2, `history entry differs: ${d}`);
  }
  // 3. 取消无痕（样子、历史的条数和游标）
  { const A = fresh(), l0 = await look(A), c0 = cursor(A);
    const x = A.gestures.begin({ label: "check 3" }); x.run(call); x.cancel();
    await same(3, "cancel left a trace", l0, await look(A));
    if (cursor(A) !== c0) fail(3, `history changed: ${c0} -> ${cursor(A)}`); }
  // 4. 撤销重做；5. 照历史那一条重放一样
  { const A = fresh(), l0 = await look(A), t0 = top(A); A.gestures.do(call); const l1 = await look(A), t1 = top(A);
    if (t1 === t0) { await same(4, "nothing was recorded but it changed something", l0, l1); return; }
    A.gestures.history.undo(); await same(4, "undo differs from before", l0, await look(A));
    A.gestures.history.redo(); await same(4, "redo differs from after", l1, await look(A));
    const meta = gestureMeta(t1); if (!meta) fail(5, "the history entry is not a gesture's");
    const B = fresh(); B.gestures.replay([meta!.calls]);
    await same(5, "replay of the history entry differs", l1, await look(B)); }
}
