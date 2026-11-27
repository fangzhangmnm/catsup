// test/document-walk.test.ts —— 大刀第二十二刀测试第 3、4、5 条：公共的对拍底座（test/document-walk-kit.ts）和开发检查。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第二十二刀」第 3、5 节和「补」第 5 件。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十二刀第 3 段）。只经 document 的口；测试自己登记一张表（照账补），故意写错一处看抓不抓得到。
import { describe, it, eq, assert } from "./runner.mjs";
import type { Json } from "../lib/undo/index.ts";
import { Derived } from "../lib/derived/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_UNSTAMPED, type Document, type Registration, type DerivedSource } from "../lib/document/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";   // 大刀第四十七刀：显示那一层、吸附照名字拿的 ShapeDisplay / SnapShapes 由它的注册单登
import { walkDocument, ADJUST_SEEN } from "./document-walk-kit.ts";

const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 测试的表：文件里有哪些东西。照账补；buggy = 删东西时不减（施工单第 5 节第 3 条举的例子）。 */
function assetSet(name: string, buggy: boolean): Registration {
  return {
    name: `test-${name}`,
    derived: (src: DerivedSource) => {
      const cur = src.cursor({ json: true }), have = new Set<string>();
      const d = new Derived<ReadonlyMap<string, unknown>>(name, () => cur.take(), (t) => {
        for (const g of t.keys()) { if (src.reader.has(g)) have.add(g); else if (!buggy) have.delete(g); }
      }, () => { have.clear(); for (const g of src.reader.guids()) have.add(g); });
      d.rebuild();
      src.derived.add(name, Object.freeze({
        get fault() { return d.fault; }, loadBearing: false,
        rebuild: () => d.rebuild(),
        snapshot: (): Json => { d.fresh(); return [...have].sort(byStr); },
        scratch: (): Json => [...src.reader.guids()].sort(byStr),
      }));
      return {};
    },
  };
}
function maker(extra: readonly Registration[], devChecks = false): Document {
  let n = 0;
  return createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED, devChecks }, { conventions: {}, writtenBy: "document-walk.test" });
}
function threw(f: () => unknown): Error | null { try { f(); return null; } catch (e) { return e as Error; } }
/** 错和它里面的原因、听的人抛的，串成一句（开发检查的错是听的人的错，包在 ListenerError 里）。 */
function said(e: unknown): string {
  const out: string[] = [];
  const walk = (x: unknown, depth: number) => {
    if (depth > 4 || x == null) return;
    out.push(String((x as Error).message ?? x));
    walk((x as { cause?: unknown }).cause, depth + 1);
    for (const y of ((x as { errors?: unknown[] }).errors ?? [])) walk(y, depth + 1);
  };
  walk(e, 0);
  return out.join(" | ");
}

describe("第二十二刀测试第 3 条：对拍抓得到错，红的时候点得出表的名字", () => {
  it("测试登记的表删东西时不减 = 底座红，错里有 TestAssetSet；同一张表写对了 = 底座绿", () => {
    const e = threw(() => walkDocument({ make: (x) => maker([...x, assetSet("TestAssetSet", true)]), seeds: [1, 2, 3], steps: 150 }));
    assert(e !== null && /table TestAssetSet: its snapshot differs from a recount from scratch/.test(e.message), `写错的表：${e?.message}`);
    assert(e !== null && /^walk seed \d+ step \d+ \(/.test(e.message), `错里写着种子和第几下：${e?.message}`);
    const r = walkDocument({ make: (x) => maker([...x, assetSet("TestAssetSet", false)]), seeds: [1, 2, 3], steps: 150 });
    eq(r.steps, 450, "写对的表：三组 × 150 下都走完");
  });
});

describe("第二十二刀测试第 4 条：底座在自带的文档上，10 组 × 150 下全绿", () => {
  it("每一下照片都一样、规矩查出来是空的、撤到头重做到底都对；乱写的命令真的抛过", () => {
    const r = walkDocument({ make: (x) => maker(x), seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], steps: 150 });
    eq(r.steps, 1500, "10 × 150");
    // 第五十二刀：根那样东西被删、又回来（撤销 / 重做）真走到过——每一下的对账里根那一行的 id 一直不变
    assert((r.done.instanceRootGone ?? 0) > 0 && (r.done.instanceRootBack ?? 0) > 0, `根没了又回来走到过：${J(r.done)}`);
    assert(r.threw > 50, `乱写的有抛的：${r.threw}`);
    for (const k of ["beginGesture", "appendCommand", "modifyPreviousCommand", "insertMark", "rollbackToMark", "publishFrame", "commitGesture", "cancelGesture", "runGesture", "undo", "redo", "saveAndConfirm"])
      assert((r.done[k] ?? 0) > 0, `做过 ${k}：${J(r.done)}`);
    // 第五十刀：换参数重做上一步四条路都走过（一字不差 / 跑出来没变 / 中间抛了 / 顶替）
    for (const k of ["same", "nothing", "threw", "replaced", "redoEndBusy"] as const) assert(ADJUST_SEEN[k] > 0, `adjustLastGesture 走过 ${k}：${J(ADJUST_SEEN)}`);
  });
});

describe("第二十二刀第 3 节：checkRules() 和 tables.photos() 两个新口", () => {
  it("手势里摆出圈 = checkRules() 报 no-place-loop（规矩是落定前才查）；取消之后是空的；photos 照名单的先后、每张两份", () => {
    const d = maker([]);
    const A = gid(1), B = gid(2);
    d.runGesture([{ name: "asset.add", args: { guid: A, type: "definitions", properties: {} } }, { name: "asset.add", args: { guid: B, type: "definitions", properties: {} } }, { name: "part.add", args: { owner: A, part: { guid: `00000000-0000-4000-9000-000000000001`, asset: B } } }]);
    eq(J(d.checkRules()), "[]", "落定的样子合规矩");
    d.beginGesture("loop");
    d.appendCommand("part.add", { owner: B, part: { guid: `00000000-0000-4000-9000-000000000002`, asset: A } });
    const ps = d.checkRules();
    assert(ps.length > 0 && ps.every((p) => p.rule === "no-place-loop"), `手势里的圈：${J(ps)}`);
    d.cancelGesture();
    eq(J(d.checkRules()), "[]", "取消之后");
    const ph = d.derived.photos();
    eq(J(ph.map((p) => [p.name, p.loadBearing, p.error])), J([["DependencyGraph", false, null], ["MeshCut", false, null], ["PartGraph", true, null], ["PlaceChanges", false, null], ["SnapShape", false, null], ["UnsavedAssets", true, null]]), "名单上六张（大刀第四十七刀：自由建模的注册单在建文档那一下登 MeshCut / SnapShape）");
    for (const p of ph) eq(J(p.snapshot), J(p.scratch), `${p.name} 两张一样`);
  });
});

describe("第二十二刀测试第 5 条：devChecks 开着，写错的表在发布的那一下就被报出来；关着不报", () => {
  const X = gid(0x10);
  const add = { name: "asset.add", args: { guid: X, type: "definitions", properties: { name: "x" } } };
  const del = { name: "asset.delete", args: { guids: [X] } };
  it("开着：删的那一下落定就抛，错里有表的名字，落定本身做完了；撤销那一下也抛", () => {
    const d = maker([assetSet("TestAssetSet", true)], true);
    eq(threw(() => d.runGesture([add])), null, "加的时候两张照片一样");
    const e = threw(() => d.runGesture([del]));
    assert(e !== null && /devChecks after commit: TestAssetSet: its snapshot differs from a recount from scratch/.test(said(e)), `删的那一下：${said(e)}`);
    eq(d.reader.has(X), false, "落定本身做完了（听的人抛不回头）");
    const d2 = maker([assetSet("TestAssetSet", true)], true);
    d2.runGesture([add]);
    const e2 = threw(() => d2.undo());
    assert(e2 !== null && /devChecks after undo: TestAssetSet/.test(said(e2)), `撤销那一下：${said(e2)}`);
  });
  it("关着：同样的几下都不抛；开着但表写对了：也不抛", () => {
    const off = maker([assetSet("TestAssetSet", true)], false);
    eq(threw(() => { off.runGesture([add]); off.runGesture([del]); off.undo(); off.redo(); }), null, "关着不报");
    const ok = maker([assetSet("TestAssetSet", false)], true);
    eq(threw(() => { ok.runGesture([add]); ok.runGesture([del]); ok.undo(); ok.redo(); ok.beginGesture("g"); ok.appendCommand("asset.add", { guid: gid(0x11), type: "definitions", properties: {} }); ok.publishFrame(); ok.cancelGesture(); }), null, "写对的表开着也不报");
  });
});
const J = (v: unknown) => JSON.stringify(v);

/** 照片 [[主人, [[被摆的, 次数], …]], …] → 「主人 被摆的」→ 次数。 */
function pairCounts(p: Json): Map<string, number> {
  const m = new Map<string, number>();
  for (const [o, row] of p as [string, [string, number][]][]) for (const [a, n] of row) m.set(`${o} ${a}`, n);
  return m;
}
/** 名单上 PlaceChanges 那一张从头数出来的。 */
function placeScratch(d: Document): Map<string, number> {
  const p = d.derived.photos().find((x) => x.name === "PlaceChanges");
  if (!p || p.scratch === undefined) throw new Error(`PlaceChanges: no recount from scratch (${String(p?.error)})`);
  return pairCounts(p.scratch);
}
/** 每次发布：开着的那本摆放的账取一次，前后两次从头数的差（次数变了的那几对）都得在交的边里；交 null = 从头来过，只换底。drop = 故意扔掉每次交的第一条边（看得红不红）。
 *  小刀「脏归算出来的表」起 PlaceChanges 不推了，改成开账：这里在每次发布时取账，意思和原来的 onSettled 一样。 */
function watchEdges(d: Document, drop = false) {
  const miss: string[] = [];
  const cur = d.placeChanges.cursor();
  cur.take();
  let before = placeScratch(d), told = 0, edges = 0;
  d.onChanges((c) => {
    const es = cur.take();
    const now = placeScratch(d);
    if (es === null) { before = now; return; }
    told++;
    const got = new Set((drop ? es.slice(1) : es).map((e) => `${e.owner} ${e.asset}`));
    edges += es.length;
    for (const k of new Set([...before.keys(), ...now.keys()])) if (before.get(k) !== now.get(k) && !got.has(k)) miss.push(`${c.why}: ${k} ${before.get(k) ?? 0} → ${now.get(k) ?? 0}`);
    before = now;
  });
  return { miss, get told() { return told; }, get edges() { return edges; } };
}

describe("第二十二刀测试第 6 条：PlaceChanges 每次发布交的边，盖得住发布前后两次从头数出来的差", () => {
  it("底座 10 组 × 150 下，每一次发布都盖得住；真的交过边", () => {
    const ws: ReturnType<typeof watchEdges>[] = [];
    walkDocument({ make: (x) => { const d = maker(x); ws.push(watchEdges(d)); return d; }, seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], steps: 150 });
    const miss = ws.flatMap((w) => w.miss), told = ws.reduce((k, w) => k + w.told, 0), edges = ws.reduce((k, w) => k + w.edges, 0);
    eq(miss.slice(0, 5).join("\n"), "", `漏掉的边（共 ${miss.length} 处）`);
    assert(told > 300 && edges > 100, `发布了 ${told} 次、交了 ${edges} 条边：走得够`);
  });
  it("对照：每次扔掉一条边 = 点得出来", () => {
    const ws: ReturnType<typeof watchEdges>[] = [];
    walkDocument({ make: (x) => { const d = maker(x); ws.push(watchEdges(d, true)); return d; }, seeds: [1, 2], steps: 150 });
    assert(ws.flatMap((w) => w.miss).length > 0, "扔掉一条边就有漏的");
  });
});
