// test/undo-check.test.ts —— 大刀第三刀第 5 段：命令的体检 checkCommand（施工单第三刀第 6 节，老的第 30 条）+ 随机三百步（第 7 节，老的第 31 条）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第三刀）。只经 lib/undo/index.ts、lib/gesture-policy/index.ts。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { GesturePolicies, HELD, HOVER, MICRO, PANEL } from "../lib/gesture-policy/index.ts";
import { examples, fresh, strokeDirect } from "./undo-gestures-kit.ts";

const make = () => { const K = fresh(); return { gestures: K.g, look: K.look }; };
/** 起点里已经有一条历史（加了 i:9）——第 4、5 条只看这一下多出来的那一条。 */
const makeWithItem = () => { const K = fresh(); K.g.do({ name: "addItem", args: { id: 9, name: "旧" } }); return { gestures: K.g, look: K.look }; };
const OTHER: U.Call = { name: "moveTo", args: { id: 1, to: [5, 5, 5] } };
/** 十二条例子命令各一个调法（老的 CASES；老的 stroke 换成直接写的手势，不是命令，不进体检）。 */
const CASES: [U.Call, typeof make][] = [
  [{ name: "place", args: { id: 2, x: 1 } }, make],
  [{ name: "moveTo", args: { id: 1, to: [1, 2, 3] } }, make],
  [{ name: "moveBy", args: { id: 1, d: [1, 0, 0] } }, make],
  [{ name: "brush", args: { ids: [3, 4, 5] } }, make],
  [{ name: "setProp", args: { name: "k", value: { a: [1, 2] } } }, make],
  [{ name: "addRows", args: { count: 10000 } }, make],
  [{ name: "moveRows", args: { rows: [0, 1, 2], x: 5 } }, make],
  [{ name: "addRemoveRows", args: { add: 3, remove: [1] } }, make],
  [{ name: "addItem", args: { id: 8, name: "新" } }, make],
  [{ name: "removeItem", args: { id: 9 } }, makeWithItem],
  [{ name: "removeItem", args: { id: 7 } }, make],   // 没有 i:7 = 抛 → 走第 6 条
  [{ name: "select", args: { rows: [1, 2] } }, make],
  [{ name: "throwHalf" }, make],
];
const red = async (mk: () => { readonly gestures: ReturnType<typeof make>["gestures"]; readonly look: () => unknown }, call: U.Call, other?: U.Call): Promise<string> => { try { await U.checkCommand(mk, call, other); return "green"; } catch (e) { return String((e as Error).message); } };
const withBad = (def: U.CommandDef<ReturnType<typeof fresh>["w"]>, opts: { leak?: boolean } = {}) => () => { const t = examples(); t.define("bad", def); const K = fresh({ ...opts, table: t }); return { gestures: K.g, look: K.look }; };

describe("第三刀第 5 段：体检（老 C30 第 30 条）", () => {
  for (const [c, mk] of CASES) it(`${c.name}${mk === makeWithItem ? "（起点有历史）" : ""} 过体检`, async () => { await U.checkCommand(mk, c, OTHER); });
  it("老 C30b：体检抓得到——读命令外面的计数（写内容 / 只写看法 / 只在交回的值里）= 第 1 条红；只第一次抛 = 第 6 条红；越权 = 第 6 条红；不认识的名字", async () => {
    let n = 0;
    eq(/check 1 \(two runs differ/.test(await red(withBad({ run: (w, p) => { w.doc.put(p, ["mat"], ["n"], [++n]); } }), { name: "bad" })), true, "读外面的计数 = 第 1 条红");
    eq(/check 1 \(two runs differ/.test(await red(withBad({ run: (w, p) => { w.view.put(p, [], ["n"], [++n]); } }), { name: "bad" })), true, "只写看法的也比 = 第 1 条红");
    eq(/check 1 \(return values differ/.test(await red(withBad({ run: (w, p) => { w.doc.put(p, ["mat"], ["m"], [1]); return ++n; } }), { name: "bad" })), true, "交回的值不一样 = 第 1 条红");
    let first = true;
    eq(/check 6 \(it threw under do but not under run/.test(await red(withBad({ run: (w, p) => { w.doc.put(p, ["mat"], ["f"], [1]); if (first) { first = false; throw new Error("only once"); } } }), { name: "bad" })), true, "只第一次抛 = 第 6 条红");
    eq(/check 6 \(the gesture closed/.test(await red(() => { const K = fresh({ leak: true }); return { gestures: K.g, look: K.look }; }, { name: "abuse-mark" })), true, "越权（经 w 立记号）= 第 6 条红");
    eq(/unknown command nope/.test(await red(make, { name: "nope" })), true);
    eq(/make\(\) handed back something with a gesture/.test(await red(() => { const m = make(); m.gestures.begin({ label: "开着" }); return m; }, { name: "place", args: { id: 2, x: 0 } })), true, "起点有手势开着 = 抛");
  });
  // 第五刀之二第 2 段（第 7 节第 24 条）：look() 交什么都行，逐样比，报第一处的路
  it("第 24 条：look() 交对象、带类型的数组、字符串都行；不一样时报的是第一处的路", async () => {
    const mk = (f: (K: ReturnType<typeof fresh>) => unknown) => () => { const K = fresh(); return { gestures: K.g, look: () => f(K) }; };
    await U.checkCommand(mk((K) => ({ s: K.look(), n: [1, { b: 2 }], t: new Float64Array([1, 2]) })), { name: "place", args: { id: 2, x: 1 } }, OTHER);
    await U.checkCommand(mk((K) => new Float32Array([K.look().length, 0])), { name: "place", args: { id: 2, x: 1 } });
    await U.checkCommand(mk((K) => K.look()), { name: "place", args: { id: 2, x: 1 } });
    let n = 0;
    const r1 = await red(mk((K) => ({ s: K.look(), a: [1, { b: ++n }] })), { name: "place", args: { id: 2, x: 1 } });
    assert(/check 1 \(two runs differ: at \.a\[1\]\.b: \d+ vs \d+/.test(r1), r1);
    const r2 = await red(mk(() => new Float64Array([0, 0, ++n])), { name: "place", args: { id: 2, x: 1 } });
    assert(/at \[2\]: \d+ vs \d+/.test(r2), r2);
    const r3 = await red(mk(() => (++n % 2 ? { x: 1, y: 2 } : { y: 2, x: 1 })), { name: "place", args: { id: 2, x: 1 } });
    assert(/key #0 is "x" vs "y"|key #0 is "y" vs "x"/.test(r3), `键的先后也算：${r3}`);
    const r4 = await red(mk(() => (++n % 2 ? new Float32Array(2) : new Float64Array(2))), { name: "place", args: { id: 2, x: 1 } });
    assert(/Float32Array vs Float64Array|Float64Array vs Float32Array/.test(r4), r4);
    const big = "y".repeat(500);
    const r5 = await red(mk(() => big + (++n)), { name: "place", args: { id: 2, x: 1 } });
    assert(r5.length < 300 && r5.includes("…"), `长字符串只显示开头：${r5}`);
  });
});

// —— 随机三百步（老 C31 第 31 条）——

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
type Write = { readonly n: number; readonly at: number };   // 直接写的一下：写了几、写的时候 marks 是几

/** 走 steps 步；每一步之后：这一份的 look = 另起一份、把游标之前每一条照 calls 重放（直接写的照走的人记下的再写一遍）、再把开着的手势跑一遍之后的 look。 */
function walk(seed: number, steps: number): { checks: number; kinds: Record<string, number> } {
  const r = rng(seed), pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const A = fresh(), p = new GesturePolicies(A.g), h = A.wp.history;
  const directOf = new Map<number, readonly number[]>();   // 历史里直接写的那一条 id → 它写了哪几下
  let cur: { x: U.Gesture; writes: Write[] } | null = null;
  let c = 0; const placed = [1], items: number[] = [];
  const randCall = (): U.Call => {
    const k = pick(["place", "moveTo", "moveBy", "brush", "setProp", "addRows", "moveRows", "addRemoveRows", "addItem", "removeItem", "select", "throwHalf"]);
    const x = Math.floor(r() * 9) - 4;
    switch (k) {
      case "place": { const id = 100 + ++c; placed.push(id); return { name: k, args: { id, x } }; }
      case "moveTo": return { name: k, args: { id: pick(placed), to: [x, x * 2, 1] } };
      case "moveBy": return { name: k, args: { id: pick(placed), d: [1, x, 0] } };
      case "brush": { const id = 200 + ++c; placed.push(id); return { name: k, args: { ids: [pick(placed), id] } }; }
      case "setProp": return { name: k, args: { name: pick(["a", "b"]), value: x } };
      case "addRows": return { name: k, args: { count: 2 } };
      case "moveRows": return { name: k, args: { rows: [0, 1], x } };
      case "addRemoveRows": return { name: k, args: { add: 2, remove: [pick([1, 2, 3])] } };   // 第 0 行留给直接写的
      case "addItem": { const id = 300 + ++c; items.push(id); return { name: k, args: { id, name: `m${c}` } }; }
      case "removeItem": return { name: k, args: { id: items.length ? pick(items) : 299 } };
      case "select": return { name: k, args: { rows: [Math.abs(x)] } };
      default: return { name: "throwHalf" };
    }
  };
  const BACK = { ...PANEL, undo: { close: "back" as const, thenUndo: false } };   // 四张预设里没有「退一级」：补一张，好走到小表替手势 backTo 的那条路
  const POLS = [HELD, HOVER, PANEL, MICRO, BACK];
  const kinds: Record<string, number> = {};
  let checks = 0;
  for (let i = 0; i < steps; i++) {
    const g = A.g.open;
    if (cur && cur.x !== g) cur = null;
    const act = !g ? pick(["do", "do", "begin", "begin", "beginDirect", "beginDirect", "reopen", "reopenP", "undo", "redo", "pUndo", "pRedo", "pInterrupt", "pSave"])
      : g.direct ? pick(["write", "write", "write", "mark", "mark", "backTo", "commit", "cancel", "pUndo", "pUndo", "pRedo", "pInterrupt", "pSave"])   // 直接写的手势开得少、关得快：写和记号、撤销键多给几次，好走到「记号之后写过、小表退一级」
      : pick(["run", "run", "preview", "preview", "mark", "backTo", "commit", "cancel", "pUndo", "pRedo", "pInterrupt", "pSave"]);
    kinds[act] = (kinds[act] ?? 0) + 1;
    const ids0 = new Set(h.entries().map((e) => e.id)), marks0 = g ? g.marks : 0, was = cur;
    try {
      switch (act) {
        case "do": A.g.do(randCall(), r() < 0.3 ? { session: pick(["s1", "s2"]) } : undefined); break;
        case "begin": cur = { x: p.begin({ label: "随机", policy: pick(POLS), ...(r() < 0.3 ? { session: pick(["s1", "s2"]) } : {}) }), writes: [] }; break;
        case "beginDirect": cur = { x: p.begin({ label: "直接", direct: true, policy: pick(POLS) }), writes: [] }; break;
        case "reopen": { const y = A.g.reopen(); if (y) cur = { x: y, writes: [] }; break; }
        case "reopenP": { const y = p.reopen(pick([HELD, PANEL])); if (y) cur = { x: y, writes: [] }; break; }
        case "undo": h.undo(); break;
        case "redo": h.redo(); break;
        case "run": g!.run(randCall()); break;
        case "preview": g!.preview(randCall()); break;
        case "write": { const n = Math.floor(r() * 100); strokeDirect(g!, A.w, n); cur!.writes.push({ n, at: g!.marks }); break; }
        case "mark": g!.mark(); break;
        case "backTo": { const k = Math.floor(r() * (g!.marks + 1)); g!.backTo(k); if (cur) cur.writes = cur.writes.filter((w) => w.at < k); break; }
        case "commit": g!.commit(); break;
        case "cancel": g!.cancel(); break;
        case "pUndo": p.undo(); break;
        case "pRedo": p.redo(); break;
        case "pInterrupt": p.interrupt(); break;
        case "pSave": p.beforeSave(pick(["idle", "explicit", "leaving"] as const)); break;
      }
    } catch (e) { if (e instanceof U.CommandMisuseError) throw new Error(`seed ${seed} step ${i} ${act}: ${e.message}`); }
    // 小表的「退一级」= backTo(marks − 1)：走的人照样丢掉那一级写的
    if (was && !was.x.closed && was.x.marks < marks0) { const k = was.x.marks; was.writes = was.writes.filter((w) => w.at < k); }
    // 直接写的手势这一步落定了（自己落定、或小表替它落定）：新出来的那一条记下它写了哪几下
    for (const e of h.entries()) if (!ids0.has(e.id) && U.gestureMeta(e)?.direct) {
      if (!was || !was.x.direct) throw new Error(`seed ${seed} step ${i} ${act}: a direct entry appeared from nowhere`);
      directOf.set(e.id, was.writes.map((w) => w.n));
    }
    // 对拍
    const B = fresh();
    for (const e of h.entries().slice(0, h.position)) {
      const m = U.gestureMeta(e);
      if (!m) throw new Error(`seed ${seed} step ${i}: entry ${e.id} is not a gesture's`);
      if (m.direct) {
        const ns = directOf.get(e.id); if (!ns) throw new Error(`seed ${seed} step ${i}: direct entry ${e.id} not recorded`);
        const y = B.g.begin({ label: m.label, direct: true }); for (const n of ns) strokeDirect(y, B.w, n); y.commit();
      } else B.g.replay([m.calls]);
    }
    const o: U.Gesture | null = A.g.open;
    if (o) {
      if (cur?.x !== o) throw new Error(`seed ${seed} step ${i}: lost track of the open gesture`);
      const y = B.g.begin({ label: "开着的", direct: o.direct });
      if (o.direct) for (const w of cur!.writes) strokeDirect(y, B.w, w.n); else for (const call of o.calls) y.run(call);
    }
    const [a, b] = [A.look(), B.look()];
    if (a !== b) throw new Error(`seed ${seed} step ${i} (${act}): replaying differs\n  walked:   ${a}\n  replayed: ${b}`);
    checks++;
  }
  return { checks, kinds };
}

describe("第三刀第 5 段：随机三百步（老 C31 第 31 条）", () => {
  const SEEDS = [7, 2026, 1121, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584];
  const all: Record<string, number> = {};
  for (const seed of SEEDS) it(`种子 ${seed}`, () => {
    const { checks, kinds } = walk(seed, 300);
    eq(checks, 300, "每一步都比了");
    for (const [k, v] of Object.entries(kinds)) all[k] = (all[k] ?? 0) + v;
  });
  it(`${SEEDS.length} 个种子合起来每种动作都走到过`, () => {
    for (const k of ["do", "begin", "beginDirect", "reopen", "reopenP", "undo", "redo", "run", "preview", "write", "mark", "backTo", "commit", "cancel", "pUndo", "pRedo", "pInterrupt", "pSave"]) assert((all[k] ?? 0) > 0, `${k} 一次都没走到`);
  });
});
