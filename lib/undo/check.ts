// lib/undo/check.ts —— 命令的体检（大刀第三刀第 6 节）。created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第三刀）。
// 六条照老的 lib/commands 的 checkCommand（老的不 import，只照着读），换三处：
//   「一样」= look() 交回的串相等（样子里算上什么归造的人）；第 3 条「改没改过」换成「历史的条数和游标没变」；
//   第 6 条不用哨兵命令，手势开着时直接 look。第 5 条没有例外（命令都能重放）。
// 起点里本来就有历史也行：第 4、5 条只看这一下多出来的那一条；这一下什么都没留下 = 样子也没变，不撤不重放。
import { commandTableOf, gestureMeta, type Call, type Gestures } from "./gestures.ts";

type Made<W> = { readonly gestures: Gestures<W>; readonly look: () => string | Promise<string> };
const canon = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (ArrayBuffer.isView(x) ? Array.from(x as unknown as ArrayLike<number>) : x === undefined ? null : x)) ?? "null";
const firstDiff = (a: string, b: string): string => {
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const at = (s: string) => JSON.stringify(s.slice(Math.max(0, i - 40), i + 80));
  return `at char ${i}: ${at(a)} vs ${at(b)}`;
};

export async function checkCommand<W>(make: () => Made<W>, call: Call, other?: Call): Promise<void> {
  const name = call?.name;
  const fail = (k: number, what: string): never => { throw new Error(`checkCommand ${name}: check ${k} (${what})`); };
  const fresh = (): Made<W> => {
    const m = make();
    if (!m || typeof m !== "object" || typeof m.look !== "function" || !m.gestures) throw new Error("checkCommand: make() returns { gestures, look }");
    if (m.gestures.open || m.gestures.workpiece.open) throw new Error("checkCommand: make() handed back something with a gesture or a step open");
    return m;
  };
  const look = async (m: Made<W>): Promise<string> => {
    const s = await m.look();
    if (typeof s !== "string") throw new Error("checkCommand: look() returns a string");
    return s;
  };
  const same = async (k: number, what: string, a: string, b: string): Promise<void> => { if (a !== b) fail(k, `${what}: ${firstDiff(a, b)}`); };
  const cursor = (m: Made<W>) => { const h = m.gestures.workpiece.history; return `${h.entries().length}/${h.position}`; };
  const top = (m: Made<W>) => m.gestures.workpiece.history.peek("undo");

  { const m = fresh(), t = commandTableOf(m.gestures);
    if (typeof name !== "string" || !t || !t.get(name)) throw new Error(`checkCommand: unknown command ${String(name)}`); }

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
    if (canon(ra) !== canon(rb)) fail(1, `return values differ: ${canon(ra).slice(0, 200)} vs ${canon(rb).slice(0, 200)}`); }
  // 2. 先预演别的再预演它 = 直接做它（样子、历史那一条的 calls）
  if (other !== undefined) {
    const A = fresh(), B = fresh();
    const x = A.gestures.begin({ label: "check 2" }); x.preview(other); x.preview(call); x.commit();
    B.gestures.do(call);
    await same(2, "preview(other) then preview(call) differs from do(call)", await look(A), await look(B));
    const ha = canon(gestureMeta(top(A))?.calls ?? null), hb = canon(gestureMeta(top(B))?.calls ?? null);
    if (ha !== hb) fail(2, `history entry differs: ${ha} vs ${hb}`);
  }
  // 3. 取消无痕（样子、历史的条数和游标）
  { const A = fresh(), l0 = await look(A), c0 = cursor(A);
    const x = A.gestures.begin({ label: "check 3" }); x.run(call); x.cancel();
    await same(3, "cancel left a trace", l0, await look(A));
    if (cursor(A) !== c0) fail(3, `history changed: ${c0} -> ${cursor(A)}`); }
  // 4. 撤销重做；5. 照历史那一条重放一样
  { const A = fresh(), l0 = await look(A), t0 = top(A); A.gestures.do(call); const l1 = await look(A), t1 = top(A);
    if (t1 === t0) { await same(4, "nothing was recorded but it changed something", l0, l1); return; }
    A.gestures.workpiece.history.undo(); await same(4, "undo differs from before", l0, await look(A));
    A.gestures.workpiece.history.redo(); await same(4, "redo differs from after", l1, await look(A));
    const meta = gestureMeta(t1); if (!meta) fail(5, "the history entry is not a gesture's");
    const B = fresh(); B.gestures.replay([meta!.calls]);
    await same(5, "replay of the history entry differs", l1, await look(B)); }
}
