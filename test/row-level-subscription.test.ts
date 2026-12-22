// test/row-level-subscription.test.ts —— 元婴的行级订阅（BRep 工单第 23 刀）。
// created 2026-12-22 by Claude Code。设计 = ai-docs/20261221-yuanying-row-level-subscription-design.md 第七节第 5 条。
// ① 随机对拍：抄本只凭报来的行号跟着走，和表逐行逐格比（容器一级、文档的公共随机乱走各一份；门槛调得很小再走一遍）。
// ② 一条规矩一条红线：取账立段的边界、退回记号、成批直接改的视图、开账时已经写过、开着的命令里取账、没人订行号时什么都不变。
import { covered, walkSeeds } from "./walk-share.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../src/document-model/undo/index.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, type Document, type Registration } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { DerivedAttributes, type Step } from "../src/derived-data/derived-attributes/index.ts";
import { unionRows } from "../src/derived-data/touched-rows.ts";
import { MESH_TRI_MESH } from "../src/derived-data/tri-mesh/from-mesh.ts";
import { openDerivedTriMeshes } from "../src/derived-data/tri-mesh/index.ts";
import { OPEN_COMMAND_ACTION, walkDocument } from "./document-walk-kit.ts";
import { COLUMN_SUMS_ACTIONS, columnSums, lowCall } from "./column-sums-kit.ts";
import { RowMirror, newSeen, rowMirrorRegistration, type RowMirrorBug, type RowMirrorSeen } from "./row-mirror-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const threw = (f: () => unknown): Error | null => { try { f(); return null; } catch (e) { return e as Error; } };
const rowsOf = (x: Int32Array | null | undefined): string => (x === null ? "null" : x === undefined ? "none" : [...x].join(" "));

const N = 8;
function mk(n = N) {
  const wp = new U.Workpiece(), a = new U.Arrays(wp, "a", { devChecks: true });
  a.loadTable("t", n, [
    { spec: { name: "p", type: "generic_float", tuple_size: 2 }, data: Array.from({ length: n * 2 }, (_, k) => k) },
    { spec: { name: "i", type: "index", of: "t" }, data: Array.from({ length: n }, (_, r) => (r + 1) % n) },
    { spec: { name: "k", type: "generic_int" }, data: Array.from({ length: n }, (_, r) => 10 + r) },
  ]);
  return { wp, a, t: () => a.table("t")! };
}
/** 一本行级的账取出来的 t 表：k 列、p 列、死活。 */
const said = (c: U.ArraysCursor): string => {
  const t = c.take()?.get("t");
  return t ? `k:${rowsOf(t.rowsTouched?.cells("k"))} p:${rowsOf(t.rowsTouched?.cells("p"))} alive:${rowsOf(t.rowsTouched?.alive)}` : "nothing";
};
const withLimit = <T>(least: number, part: number, f: () => T): T => { const back = U.Arrays._setTouchedRowsLimitForTest(least, part); try { return f(); } finally { back(); } };

/** 容器一级的随机对拍。A 只有订到列的账；B 另有两本订到行的账（取得勤的、取得懒的）。两份走同一串写。 */
function arraysWalk(seeds: readonly number[], steps: number, seen: RowMirrorSeen, bug?: RowMirrorBug): void {
  for (const seed of seeds) {
    const rnd = seededRandom(seed), A = mk(), B = mk(), both = [A, B];
    const colA = A.a.openCursor(), colB = B.a.openCursor();
    const subs = [0.6, 0.15].map((often) => { const m = new RowMirror(seen, bug); m.copy("t", B.t()); return { often, m, c: B.a.openCursor({ rows: true }) }; });
    const catchUp = (s: (typeof subs)[number], at: string) => {
      const got = s.c.take();
      if (got) for (const [k, x] of got) s.m.apply(k, B.a.table(k), x);
      const now = new RowMirror(); for (const k of B.a.names()) now.copy(k, B.a.table(k)!);
      eq(J(s.m.look()), J(now.look()), `${at}：抄本和表`);
    };
    let open: U.Step[] | null = null, marks = 0, column = false;
    let views: U.TouchView[] = [];
    for (let i = 0; i < steps; i++) {
      const at = `种子 ${seed} 第 ${i} 下`, x = rnd();
      if (!open) {
        if (x < 0.25 && A.wp.history.canUndo()) for (const s of both) s.wp.history.undo();
        else if (x < 0.4 && A.wp.history.canRedo()) for (const s of both) s.wp.history.redo();
        else { open = both.map((s) => s.wp.begin()); marks = 0; views = []; column = A.t().columns().some((c) => c.name === "q"); }
      } else {
        const t = A.t(), live: number[] = [];
        for (let r = 0; r < t.end; r++) if (t.alive(r)) live.push(r);
        const some = (): number[] => [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => live[Math.floor(rnd() * live.length)]))];
        const each = (f: (t: U.ArrayTable, pass: U.WritePass) => void) => both.forEach((s, j) => f(s.t(), open![j].pass));
        if (x < 0.3) { const rs = some(), v = rs.map(() => Math.floor(rnd() * 50)); each((u, p) => u.set(p, "k", rs, v)); }
        else if (x < 0.36) { const rs = some(), v = rs.map(() => live[Math.floor(rnd() * live.length)]); each((u, p) => u.set(p, "i", rs, v)); }
        else if (x < 0.46) { const rs = some(); views = []; each((u, p) => views.push(u.touch(p, "p", rs))); }
        else if (x < 0.56 && views.length) { const k = Math.floor(rnd() * views[0].rows.length), v = rnd(); if (views[0].valid) for (const w of views) w.data[w.rows[k] * w.width] = v; }
        else if (x < 0.64) { const n = 1 + Math.floor(rnd() * 3); views = []; each((u, p) => u.addRows(p, n, { k: new Array<number>(n).fill(7) })); }
        else if (x < 0.7 && live.length > 5) {
          const r = live[Math.floor(rnd() * live.length)]; views = [];
          each((u, p) => { for (let q = 0; q < u.end; q++) if (u.alive(q) && u.column("i")[q] === r) u.set(p, "i", [q], [-1]); u.removeRows(p, [r]); });
        } else if (x < 0.72) { views = []; each((u, p) => (column ? u.removeColumn(p, "q") : u.addColumn(p, { name: "q", type: "generic_float" }))); column = !column; }
        else if (x < 0.8) { views = []; for (const s of open) s.mark(); marks++; }
        else if (x < 0.87) { const k = Math.floor(rnd() * (marks + 1)); views = []; for (const s of open) s.rewindTo(k); marks = k; column = A.t().columns().some((c) => c.name === "q"); }
        else if (x < 0.91) { views = []; for (const s of open) s.flush(); }
        else if (x < 0.97) { for (const s of open) s.commit(); open = null; }
        else { for (const s of open) s.cancel(); open = null; }
      }
      for (const s of subs) if (rnd() < s.often) catchUp(s, at);
      if (rnd() < 0.4) eq(J([...(colB.take() ?? [])]), J([...(colA.take() ?? [])]), `${at}：有没有人订行号，订到列的账逐字一样`);
      eq(B.wp.history.usageBytes(), A.wp.history.usageBytes(), `${at}：历史的字节`);
    }
    if (open) for (const s of open) s.cancel();
    for (const s of subs) catchUp(s, `种子 ${seed} 最后`);
  }
}

describe("行级的账：容器一级的随机对拍", () => {
  it("只凭行号跟着走的抄本和表逐格一样；有人订行号不改动订到列的账和历史", () => {
    const seen = newSeen();
    arraysWalk(walkSeeds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 4), 400, seen);
    assert(seen.rows > 50 && seen.aliveRows > 20, `真的只抄过几行：${J(seen)}`);
  });
  it("门槛调到 2：退成 null 的地方整列、整张重看，照样对得上", () => {
    const seen = newSeen();
    withLimit(2, 1000, () => arraysWalk(walkSeeds([21, 22, 23, 24, 25, 26], 3), 400, seen));
    assert(seen.nullCells > 10 && seen.nullAlive > 5 && seen.rows > 20, `两种都走到过：${J(seen)}`);
  });
  for (const bug of ["cells", "alive"] as const) it(`对照：抄本自己漏看（${bug}）= 红`, () => {
    assert(/抄本和表/.test(threw(() => arraysWalk([1, 2, 3], 400, newSeen(), bug))?.message ?? ""), "对拍抓得住");
  });
});

describe("行级的账：一条规矩一条", () => {
  it("一步当中取了账再写同一行，还报它；两步之间也一样", () => {
    const { wp, a, t } = mk(), c = a.openCursor({ rows: true });
    const s = wp.begin();
    t().set(s.pass, "k", [3, 1], [1, 2]);
    eq(said(c), "k:1 3 p: alive:");
    eq(said(c), "nothing", "取完就空了");
    t().set(s.pass, "k", [3], [5]);
    eq(said(c), "k:3 p: alive:", "同一行再写");
    t().set(s.pass, "k", [3], [6]);
    s.commit();
    eq(said(c), "k:3 p: alive:");
    const s2 = wp.begin(); t().set(s2.pass, "k", [3], [7]); s2.commit();
    eq(said(c), "k:3 p: alive:", "下一步再写");
    wp.history.undo(); eq(said(c), "k:3 p: alive:", "撤销");
    wp.history.redo(); eq(said(c), "k:3 p: alive:", "重做");
  });
  it("两本账各取各的：一本取账立了边界，另一本攒着的不丢", () => {
    const { wp, a, t } = mk(), x = a.openCursor({ rows: true }), y = a.openCursor({ rows: true });
    const s = wp.begin();
    t().set(s.pass, "k", [1], [0]); eq(said(x), "k:1 p: alive:");
    t().set(s.pass, "k", [2], [0]); eq(said(x), "k:2 p: alive:");
    eq(said(y), "k:1 2 p: alive:");
    x.close(); t().set(s.pass, "k", [4], [0]);
    eq(x.take(), null, "关了不再交"); eq(said(y), "k:4 p: alive:");
    s.cancel(); eq(said(y), "k:1 2 4 p: alive:", "取消放回去的几行都报");
  });
  it("退回记号放回去的格和死活都报；一整段取消也报", () => {
    const { wp, a, t } = mk(), c = a.openCursor({ rows: true });
    const s = wp.begin();
    t().set(s.pass, "k", [0], [1]); const m = s.mark();
    t().set(s.pass, "k", [5], [1]); t().addRows(s.pass, 1);
    said(c);
    s.rewindTo(m);
    eq(said(c), `k:5 ${N} p:${N} alive:${N}`, "只有退回去的那几处（撤掉的新行，它的格也报：可以多报）");
    s.cancel(); eq(said(c), "k:0 p: alive:");
  });
  it("成批直接改的视图：活着时每次取账都报它声明的行，失效之后再报一次", () => {
    const { wp, a, t } = mk(), c = a.openCursor({ rows: true });
    const s = wp.begin(), v = t().touch(s.pass, "p", [6, 2]);
    eq(said(c), "k: p:2 6 alive:");
    v.data[4] = 99; eq(said(c), "k: p:2 6 alive:");
    v.data[4] = 98; s.mark(); eq(said(c), "k: p:2 6 alive:", "失效之后");
    eq(said(c), "nothing");
    s.commit();
  });
  it("落定填洞：搬走的、填上的、指着它们的行都报到", () => {
    const { wp, a, t } = mk(), c = a.openCursor({ rows: true });
    const s = wp.begin();
    t().set(s.pass, "i", [1], [-1]); t().removeRows(s.pass, [2]); s.commit();
    const x = c.take()!.get("t")!.rowsTouched!;
    for (const r of [2, N - 1]) assert([...x.alive!].includes(r), `死活有 ${r}：${rowsOf(x.alive)}`);
    assert([...x.cells("i")!].includes(6), `指着末尾那一行的格：${rowsOf(x.cells("i"))}`);
  });
  it("开账时这一段已经写过东西：第一次取账说不出行号，之后就说得出", () => {
    const { wp, a, t } = mk(), s = wp.begin();
    t().set(s.pass, "k", [1], [0]);
    const c = a.openCursor({ rows: true });
    eq(c.take(), null, "开账之前写的不算");
    t().set(s.pass, "k", [1], [2]); eq(said(c), "k:1 p: alive:");
    t().set(s.pass, "k", [1], [5]); const d = a.openCursor({ rows: true });   // 这一刻当前这一段不空
    t().set(s.pass, "k", [1], [3]);
    eq(said(d), "k:null p: alive:", "同一行进不了「头一次」，所以交 null");
    t().set(s.pass, "k", [1], [4]); eq(said(d), "k:1 p: alive:");
    s.cancel();
  });
  it("整张换了、列有加删 = 没有行号；没订行号的账没有这个键", () => {
    const { wp, a, t } = mk(), c = a.openCursor({ rows: true }), plain = a.openCursor(), s = wp.begin();
    t().set(s.pass, "k", [1], [0]); t().addColumn(s.pass, { name: "q", type: "generic_float" });
    assert(!("rowsTouched" in c.take()!.get("t")!), "列加了");
    t().set(s.pass, "k", [1], [2]); assert(!("rowsTouched" in plain.take()!.get("t")!), "没订");
    s.cancel();
  });
  it("门槛：超过 max(64, 行数 ÷ 4) 退成 null，别的列不受牵连", () => {
    const { wp, a, t } = mk(400), c = a.openCursor({ rows: true }), s = wp.begin(), first = (n: number) => Array.from({ length: n }, (_, r) => r);
    t().set(s.pass, "k", first(100), new Array<number>(100).fill(0)); t().set(s.pass, "p", [9], [1, 1]);
    let x = c.take()!.get("t")!.rowsTouched!;
    eq(x.cells("k")?.length, 100); eq(rowsOf(x.cells("p")), "9");
    t().set(s.pass, "k", first(101), new Array<number>(101).fill(1)); t().set(s.pass, "p", [9], [2, 2]);
    x = c.take()!.get("t")!.rowsTouched!;
    eq(x.cells("k"), null); eq(rowsOf(x.cells("p")), "9");
    s.cancel();
  });
  it("一段开着的命令里取行级的账 = 抛，关了之后照常", () => {
    const { wp, a } = mk(), c = a.openCursor({ rows: true }), s = wp.begin(), o = a.open(s.pass);
    o.table("t")!.column("k").set(3, 1);
    assert(/open stretch/.test(threw(() => c.take())?.message ?? ""), "抛");
    o.table("t")!.column("k").set(3, 2); o.close(true);
    eq(said(c), "k:3 p: alive:"); s.cancel();
  });
  it("没有人订行号：订到列的账取多少次都不多立段，也不多记格；订了的关掉之后也一样", () => {
    const run = (takes: boolean) => {
      const { wp, a, t } = mk(), c = a.openCursor(), was = a.openCursor({ rows: true }); was.close(); was.close();
      const s = wp.begin();
      for (let i = 0; i < 6; i++) { t().set(s.pass, "k", [i % 2], [i]); if (takes) c.take(); }
      const out = [a._segmentsForTest(), a._bookedRowsForTest()]; s.cancel(); return J(out);
    };
    eq(run(true), run(false));
  });
  it("unionRows：升序不重，有一份说不出 = 说不出", () => {
    eq(rowsOf(unionRows(Int32Array.of(1, 4, 9), Int32Array.of(0, 4, 10))), "0 1 4 9 10");
    eq(unionRows(null, Int32Array.of(1)), null); eq(unionRows(Int32Array.of(1), null), null);
  });
});

const G = "00000000-0000-4000-8000-0000000000a1";
function maker(extra: readonly Registration[] = []): Document {
  let n = 0;
  return withGeometryReadings(createBareDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra], devChecks: true }));
}

describe("行级的账进文档的公共随机乱走", () => {
  const run = (seeds: number[], seen: RowMirrorSeen, bug?: RowMirrorBug) => walkDocument({
    make: (x) => { const m = rowMirrorRegistration(seen, bug); return maker([...x, columnSums({ alsoFresh: () => m.freshNow() }), m.registration]); },
    seeds, steps: 150, actions: [...COLUMN_SUMS_ACTIONS, ...new Array(4).fill(OPEN_COMMAND_ACTION)], calls: lowCall,
  });
  it("退回子步、取消、撤销、重做、填洞、经视图写：抄本和从头数一样", () => {
    const seen = newSeen();
    run(walkSeeds([1, 2, 3, 4, 5, 6, 7, 8], 3), seen);
    assert(seen.rows > 0 && seen.aliveRows > 0, J(seen));
    covered(seen.rows > 200 && seen.aliveRows > 100, J(seen));
  });
  it("门槛调到 1 再走一遍", () => {
    const seen = newSeen();
    withLimit(1, 1000, () => run(walkSeeds([11, 12, 13, 14], 2), seen));
    assert(seen.nullCells + seen.nullAlive > 0, J(seen));
  });
  it("对照：抄本漏看一行 = 底座红，点得出 TestRowMirror", () => {
    const e = threw(() => run([1, 2, 3], newSeen(), "cells"));
    assert(/table TestRowMirror: its snapshot differs from a recount from scratch/.test(e?.message ?? ""), String(e?.message).slice(0, 300));
  });
  it("要行号没要表 = 抛；类型不对 = 抛", () => {
    const d = maker();
    assert(/want\.rows goes with want\.tables/.test(threw(() => d.subscribeChanges({ json: true, rows: true }))?.message ?? ""), "单独要");
    assert(/want\.rows is true or false/.test(threw(() => d.subscribeChanges({ tables: true, rows: 1 as unknown as boolean }))?.message ?? ""), "类型");
  });
});

describe("derived attributes 往下传行号；三角形缓存只看报来的点", () => {
  /** 一样空的 mesh。 */
  const emptyMesh = (): Document => {
    const d = maker();
    d.runGesture([{ name: "document.asset.add", args: { asset: G, type: "definitions", properties: { geometry_type: { value: "mesh" } } } }]);
    return d;
  };
  const write = (d: Document, domain: string, attribute: string, indices: number[], values: number[]) =>
    d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: G, domain, attribute, indices, values } }]);
  const addRows = (d: Document, domain: string, count: number) => d.runGesture([{ name: "document.asset.add_elements", args: { asset: G, domain, count } }]);
  const doubled = (elementwise: boolean): Step => ({
    origin: "rows-unchanged", columnDependencies: [{ output: ["point", "position"], inputs: [["point", "position"]] }], ...(elementwise ? { elementwise: true as const } : {}),
    evaluate: (input) => ({ tables: input, origin: () => null }),
  });
  const sourceOf = (s: Step) => ({ keys: new Set<string>(["test_steps"]), stepsOf: () => [s] });

  it("没有步骤 = 元婴报的原样；逐行算的步骤照列依赖传、行有加删也报到行；没声明的交 null、行有加删报整张", () => {
    // 一份文档的名单上同名的只许一个，所以三种来源各开一份文档，做同样的事
    const of = (sources: ConstructorParameters<typeof DerivedAttributes>[1]) => {
      const d = emptyMesh(); addRows(d, "point", 4);
      const da = new DerivedAttributes(d, sources), sub = da.tablesTouched.subscribe({ rows: true }), plain = da.tablesTouched.subscribe();
      const got = () => { const t = sub.take()!.get(G)!.tables.get("point")!; return t.whole ? "whole" : `${rowsOf(t.rowsTouched!.cells("position"))}/${rowsOf(t.rowsTouched!.alive)}`; };
      write(d, "point", "position", [2], [1, 2, 3]);
      const wrote = got();
      if (!sources?.length) assert(!("rowsTouched" in plain.take()!.get(G)!.tables.get("point")!), "没要行号的下游拿不到");
      addRows(d, "point", 1);
      return [wrote, got()];
    };
    const same = of([]), each = of([sourceOf(doubled(true))]), other = of([sourceOf(doubled(false))]);
    eq(same[0], "2/"); eq(each[0], "2/"); eq(other[0], "null/");
    assert(same[1].endsWith("/4") && each[1].endsWith("/4"), J([same, each])); eq(other[1], "whole");
  });

  it("补的时候收到的就是挪过的点；中间取过几次账也不丢；太多 = null", () => {
    const d = emptyMesh();
    addRows(d, "point", 200);
    const seen: string[] = [];
    const kind: typeof MESH_TRI_MESH = { ...MESH_TRI_MESH, patch: (t, m, s, points) => { seen.push(rowsOf(points)); return MESH_TRI_MESH.patch(t, m, s, points); } };
    const cache = openDerivedTriMeshes(d, new DerivedAttributes(d, []), "test-tri", kind);
    const first = cache.get(G);
    assert(first !== null && typeof first !== "string", String(first));
    write(d, "point", "position", [5], [1000, 0, 0]);
    d.derived.photos();                                  // 照相 = 又取了一次账
    write(d, "point", "position", [2], [2000, 0, 0]);
    const m = cache.get(G);
    if (m === null || typeof m === "string") throw new Error(String(m));
    assert(seen.every((x) => x !== "null"), J(seen));
    eq([...new Set(seen.flatMap((x) => x.split(" ").filter(Boolean)))].sort().join(" "), "2 5");
    eq(m.position[15], 0.001); eq(m.position[6], 0.002);
    seen.length = 0;
    const all = Array.from({ length: 200 }, (_, r) => r);
    write(d, "point", "position", all, all.flatMap((r) => [r, 0, 0]));
    const after = cache.get(G);
    if (after === null || typeof after === "string") throw new Error(String(after));
    eq(seen.join(), "null"); eq(after.position[3 * 199], 199e-6);
    for (const p of d.derived.photos()) eq(p.error, null);
  });
});
