// test/adaptive.test.ts —— 第五十九刀：自适应的规则（src/adaptive，user 说的「财政部」）+ 壳里照办的那一小段（src/tools/adaptive-step.ts）。
// created 2026-11-27 by Claude Opus 5.5（Catsup小弟）。场景 = 成文定义第八节 8.4 第 15 条；数调小来走到（约束 2）。
import { describe, it, eq, assert } from "./runner.mjs";
import type { Call } from "../lib/undo/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, type Document } from "../lib/document/index.ts";
import { ADAPTIVE_CONFIG, describeRules, ordersFor, type AdaptiveConfig } from "../src/adaptive/index.ts";
import { followAdaptive } from "../src/tools/adaptive-step.ts";

const fs = (await import("node:fs" as string)) as { readFileSync(p: string, enc: string): string; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } };
const { readFileSync, readdirSync, statSync } = fs;
const join = (a: string, b: string): string => `${a}/${b}`;
const J = (v: unknown) => JSON.stringify(v);
const A = "00000000-0000-4000-8000-000000000001";
const SMALL: AdaptiveConfig = { ...ADAPTIVE_CONFIG, packIdle: { on: true, minDead: 4, fraction: 0.5 } };
function make(n: number): Document {
  let k = 0;
  const d = createDocument({ sources: { mintEtag: () => `e${++k}`, now: () => `t${k}` }, registrations: STANDARD_REGISTRATIONS }, { conventions: {}, writtenBy: "adaptive.test" });
  d.runGesture([{ name: "asset.add", args: { guid: A, type: "definitions", properties: { name: "a" } } }, { name: "asset.addAttribute", args: { guid: A, domain: "pt", spec: { name: "x", type: "f64" } } }, { name: "asset.addElements", args: { guid: A, domain: "pt", count: n, values: { x: Array.from({ length: n }, (_, i) => i) } } }]);
  return d;
}
const del = (rows: number[]): Call => ({ name: "asset.deleteElements", args: { guid: A, domain: "pt", rows } });
const rows = (d: Document) => { const t = d.reader.table(A, "pt")!; return [t.end, t.dead]; };
function depth(d: Document): number { let u = 0; while (d.canUndo()) { d.undo(); u++; } for (let k = 0; k < u; k++) d.redo(); return u; }

describe("第五十九刀：自适应的规则（场景 15）", () => {
  it("离开物体编辑之后那样东西死行是 0；接在离开那一步后面，撤一次一起退", () => {
    const d = make(10); d.runGesture([del([1])]);
    const top = d.topHistoryStep(), u = depth(d);
    eq(J(ordersFor("afterCommit", d.reader, [A], SMALL)), "[]", "落定之后：1 / 10 没过线");
    const r = followAdaptive(d, "leaveObjectEdit", [A], { config: SMALL });
    eq(J(r.ran.map((o) => [o.rule, o.guid, o.dead, o.end])), J([["packOnLeave", A, 1, 10]]), "离开：有死行就填，说出规则、东西、数");
    eq(J(rows(d)), J([9, 0]), "死行 0"); eq(d.topHistoryStep(), top, "接在最上面那一条后面"); eq(depth(d), u, "历史不多一步");
    d.undo(); eq(J(rows(d)), J([10, 0]), "撤一次 = 删和填一起退");
  });
  it("死行过半触发一次、不连着触发（自己叫出来的那一步不再过线；下一步落定也不过）", () => {
    const d = make(10);
    d.runGesture([del([0, 1, 2, 3, 4, 5])]);
    const said: string[] = [];
    const r = followAdaptive(d, "afterCommit", [A], { config: SMALL, tell: (s) => said.push(s) });
    eq(J(r.ran.map((o) => [o.rule, o.dead, o.end])), J([["packIdle", 6, 10]]), "6 / 10、不少于 4：触发");
    eq(said.length, 1, "说了一句"); eq(J(rows(d)), J([4, 0]), "填了");
    eq(J(ordersFor("afterCommit", d.reader, [A], SMALL)), "[]", "填完再问 = 不过线");
    d.runGesture([del([0])]);
    eq(J(followAdaptive(d, "afterCommit", [A], { config: SMALL }).ran), "[]", "下一步只死 1 / 4 行：不过线（门槛只量浪费）");
  });
  it("没到门槛不填：死行过半但少于最少行数；死行够数但没过半", () => {
    const a = make(6); a.runGesture([del([0, 1, 2])]);
    eq(J(ordersFor("afterCommit", a.reader, [A], SMALL)), "[]", "3 / 6 过半但少于 4");
    const b = make(20); b.runGesture([del([0, 1, 2, 3, 4])]);
    eq(J(ordersFor("afterCommit", b.reader, [A], SMALL)), "[]", "5 / 20 够数但没过半");
    eq(J(ordersFor("afterCommit", b.reader, [A])), "[]", "出厂的数（4096）更不过");
  });
  it("站在历史中间时不动：被拒、一条命令没跑", () => {
    const d = make(10); d.runGesture([del([0, 1, 2, 3, 4, 5])]); d.runGesture([del([6])]); d.undo();
    const before = J(rows(d));
    const r = followAdaptive(d, "afterCommit", [A], { config: SMALL });
    eq(r.refused, "notAtHistoryTop", "被拒"); eq(J(rows(d)), before, "没动"); eq(d.canRedo(), true, "重做那一条还在");
  });
  it("作品锁着：先问锁没锁，不问规则、不跑，什么都没改（第六十刀起）", () => {
    const d = make(10); d.runGesture([del([0, 1, 2, 3, 4, 5])]);
    const top = d.topHistoryStep(), before = J(rows(d));
    d.setWriteLock(() => "作品锁着");
    eq(followAdaptive(d, "leaveObjectEdit", [A], { config: SMALL }).refused, "locked", "被拒");
    eq(J(rows(d)), before, "没动"); eq(d.topHistoryStep(), top, "号不变"); eq(d.gestureOpen, false, "没留着开着的手势");
  });
  it("总开关关掉 = 什么都不交；规则说得出来", () => {
    const d = make(10); d.runGesture([del([0, 1, 2, 3, 4, 5])]);
    eq(J(ordersFor("leaveObjectEdit", d.reader, [A], { ...SMALL, on: false })), "[]", "关了");
    assert(describeRules().length === 3 && describeRules().some((s) => s.includes("4096")), "出厂的数说得出来");
  });
});

describe("第五十九刀：守卫（规则只住 src/adaptive）", () => {
  const walk = function* (dir: string): Generator<string> { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) yield* walk(p); else if (/\.(ts|mjs|js)$/.test(f)) yield p; } };
  it("lib/ 里搜不到它", () => {
    const hits = [...walk("lib")].filter((p) => /adaptive/.test(readFileSync(p, "utf8")));
    eq(J(hits), "[]", "lib/ 不认识自适应的规则");
  });
  it("它不 import 壳和页面的代码（只 import lib 的类型）", () => {
    for (const p of walk("src/adaptive")) {
      const imps = [...readFileSync(p, "utf8").matchAll(/^import[^\n]*from\s+"([^"]+)"/gm)].map((m) => m[1]);
      for (const i of imps) assert(i.startsWith("../../lib/") || i.startsWith("./"), `${p} import 了 ${i}`);
    }
  });
  it("填洞那条命令只在 src/adaptive 里点名（别处不判该不该填）", () => {
    const hits = [...walk("src")].filter((p) => !p.startsWith(join("src", "adaptive")) && readFileSync(p, "utf8").includes("asset.packRows"));
    eq(J(hits), "[]", "src/ 别处不叫填洞");
  });
});

// 第六十刀（edited 2026-11-27 by Claude Opus 5.5）：照戳留着的数据不许因为填洞变旧。两层（第二层照第一层算，像能吸的样子叠在切好的网格上）。
describe("第六十刀：填洞之后照戳留着的不旧", () => {
  type One = number[][]; type Two = { n: number; firstRow: number };
  const oneOf = (r: { table(g: string, d: string): any }, g: string): One => { const t = r.table(g, "pt"); const x = t.column("x"); const out: number[][] = []; for (let i = 0; i < t.end; i++) if (t.alive(i)) out.push([i, x[i]]); return out; };
  const twoOf = (o: One): Two => ({ n: o.length, firstRow: o.length ? o[0][0] : -1 });
  function makeKept(n: number) {
    let k = 0, one: { get(g: string): One } | null = null, two: { get(g: string): Two } | null = null;
    const reg = { name: "kept-two-layers", derived: (src: any) => {
      one = src.addPerAsset("KeptOne", { compute: (r: any, g: string) => oneOf(r, g), photo: (v: One) => v, loadBearing: false });
      two = src.addPerAsset("KeptTwo", { compute: (_r: any, g: string) => twoOf(one!.get(g)), photo: (v: Two) => v, loadBearing: false });
      return { KeptOne: one, KeptTwo: two };
    } };
    const d = createDocument({ sources: { mintEtag: () => `e${++k}`, now: () => `t${k}` }, registrations: [...STANDARD_REGISTRATIONS, reg as never] }, { conventions: {}, writtenBy: "adaptive.test" });
    d.runGesture([{ name: "asset.add", args: { guid: A, type: "definitions", properties: { name: "a" } } }, { name: "asset.addAttribute", args: { guid: A, domain: "pt", spec: { name: "x", type: "f64" } } }, { name: "asset.addElements", args: { guid: A, domain: "pt", count: n, values: { x: Array.from({ length: n }, (_, i) => i * 10) } } }]);
    return { d, one: one!, two: two! };
  }
  const same = (k: ReturnType<typeof makeKept>, at: string) => {
    const fresh = oneOf(k.d.reader as never, A);
    eq(JSON.stringify(k.one.get(A)), JSON.stringify(fresh), `${at}：第一层和从头算的一样`);
    eq(JSON.stringify(k.two.get(A)), JSON.stringify(twoOf(fresh)), `${at}：第二层（照第一层算的）也一样`);
  };
  it("删行 → 留着 → 接在后面填洞 → 两层都和从头算的一样；撤销、重做也一样", () => {
    const k = makeKept(10);
    k.d.runGesture([del([0, 1, 2, 3, 4, 5])]);
    same(k, "删行之后");                       // 这一下两层都按删行之后的戳留下
    const r = k.d.runGesture([{ name: "asset.packRows", args: { guid: A } }], { label: "填洞", joinTopHistoryStep: true });
    assert(Array.isArray(r), "接得上");
    eq(rows(k.d)[0], 4, "排紧了");
    same(k, "填洞之后");
    k.d.undo(); same(k, "撤销之后");
    k.d.redo(); same(k, "重做之后");
  });
  it("填洞那一步还开着的时候（读的面上这一步号变过 = 写过）：两层现算，不交按旧号留的", () => {
    const k = makeKept(10);
    k.d.runGesture([del([0, 1, 2, 3, 4, 5])]);
    same(k, "删行之后");
    k.d.beginGesture("填洞", { joinTopHistoryStep: true });
    k.d.appendCommand("asset.packRows", { guid: A });
    assert(k.d.reader.modifiedInStep(A), "号变过 = 这一步里写过");
    same(k, "开着的填洞里");
    k.d.commitGesture(); same(k, "落定之后");
  });
  it("没号变的写照旧：只是 modifiedInStep 不会因为别的东西填洞而答 true", () => {
    const k = makeKept(10);
    k.d.beginGesture("加行");
    k.d.appendCommand("asset.addElements", { guid: A, domain: "pt", count: 1, values: { x: [99] } });
    assert(k.d.reader.modifiedInStep(A), "加行 = 写过（原来就这样）");
    k.d.commitGesture(); same(k, "加行之后");
  });
});

// 第六十刀（edited 2026-11-27 by Claude Opus 5.5）：锁归元婴，几层各自拦（瑞士奶酪）。每条绕过一层，看别的层还拦不拦得住。
describe("第六十刀：锁着时几层各自拦", () => {
  const thrown = (f: () => unknown): Error | null => { try { f(); return null; } catch (e) { return e as Error; } };
  const topId = (d: Document) => d.topHistoryStep();
  it("文档答得出锁没锁：交了门 = true，交 null = false", () => {
    const d = make(10);
    eq(d.writeLocked, false, "没锁");
    d.setWriteLock(() => "作品锁着"); eq(d.writeLocked, true, "锁着");
    d.setWriteLock(null); eq(d.writeLocked, false, "解了");
  });
  it("第一层：锁着时照办的那一小段不问规则、不跑（读的面一下都不碰）", () => {
    const touched: string[] = [];
    const reader = new Proxy({}, { get: (_t, k) => { touched.push(String(k)); throw new Error("asked the reader while locked"); } });
    const fake = { writeLocked: true, reader: reader as never, runGesture: () => { throw new Error("ran while locked"); } };
    const r = followAdaptive(fake, "leaveObjectEdit", [A], { config: SMALL });
    eq(r.refused, "locked", "被拒 = locked"); eq(r.ran.length, 0, "没跑"); eq(touched.length, 0, "读的面没碰");
  });
  it("绕过第一层（问的口说谎、说没锁）：写入的门照样拒，抛出来、样子和历史都没变", () => {
    const d = make(10);
    d.runGesture([del([0, 1, 2, 3, 4, 5])]);
    const before = JSON.stringify(rows(d)), top = topId(d), dep = depth(d);
    d.setWriteLock(() => "作品锁着");
    const liar = { writeLocked: false, reader: d.reader, runGesture: d.runGesture.bind(d) as never };
    const e = thrown(() => followAdaptive(liar, "leaveObjectEdit", [A], { config: SMALL }));
    assert(e !== null && e.name === "RefusedError", `门拒了、照原样抛（${e?.message}）`);
    eq(JSON.stringify(rows(d)), before, "表没动"); eq(topId(d), top, "最上面那一条没换"); eq(d.gestureOpen, false, "手势没开着");
    d.setWriteLock(null); eq(depth(d), dep, "历史深度没变");
  });
  it("绕过写入的门（门只在落定时说不让）：会换戳的那一步落定被拒，样子没变", () => {
    const d = make(10);
    const before = JSON.stringify(rows(d)), top = topId(d);
    d.setWriteLock((what) => (what === "seal" ? "作品锁着" : null));
    const e = thrown(() => d.runGesture([del([0, 1])]));
    assert(e !== null && e.name === "RefusedError", `落定的门拒了（${e?.message}）`);
    if (d.gestureOpen) d.cancelGesture();
    eq(JSON.stringify(rows(d)), before, "表没动"); eq(topId(d), top, "历史没多一条");
  });
  it("绕过落定的门（门只在写时说不让）：写入的门拒，样子没变", () => {
    const d = make(10);
    const before = JSON.stringify(rows(d)), top = topId(d);
    d.setWriteLock((what) => (what === "seal" ? null : "作品锁着"));
    const e = thrown(() => d.runGesture([del([0, 1])]));
    assert(e !== null && e.name === "RefusedError", `写入的门拒了（${e?.message}）`);
    eq(JSON.stringify(rows(d)), before, "表没动"); eq(topId(d), top, "历史没多一条"); eq(d.gestureOpen, false, "手势没开着");
  });
});
