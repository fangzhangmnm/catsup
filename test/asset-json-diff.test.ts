// test/asset-json-diff.test.ts —— 工件清单上的「数据的差」（AssetChange.jsonDiff；大刀第十五刀第 1 节、第 5 节第 2 条）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十五刀第 1 段）。只经 lib/asset-workpiece、lib/undo 的出口和测试的工具文件。
// 对的意思：上一次发布时的深抄，照 jsonDiff 改一遍、再把 plain 的地方（数换数，4½：差里不报）照现在的值抄过来 = 现在（头三个保留的键不比）。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { RESERVED_KEYS, type AssetChanges, type AssetReader, type Guid } from "../lib/asset-workpiece/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { refWalk } from "./ref-walk-kit.ts";

type V = unknown;
type Step = string | { readonly by: string; readonly is: string | number };
const isD = (v: V): v is Record<string, V> => v !== null && typeof v === "object" && !Array.isArray(v);
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const clone = (v: V): V => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const strip = (d: V): V => (isD(d) ? Object.fromEntries(Object.keys(d).filter((k) => !RESERVED_KEYS.has(k)).map((k) => [k, d[k]])) : d);
/** 比的时候：字典的键排好、数组的项排好（差不报先后：项的地址只有身份）。 */
const canon = (v: V): string => {
  const c = (x: V): V => (Array.isArray(x) ? x.map((y) => JSON.stringify(c(y))).sort() : isD(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, c(x[k])])) : x);
  return v === undefined ? "<none>" : JSON.stringify(c(v));
};
const stepF = (node: V, s: Step): V => {
  if (typeof s === "string") return isD(node) && own(node, s) ? node[s] : undefined;
  return Array.isArray(node) ? node.find((x) => isD(x) && own(x, s.by) && x[s.by] === s.is) : undefined;
};
const walkTo = (node: V, path: readonly Step[], n = path.length): V => { for (let i = 0; i < n; i++) node = stepF(node, path[i]); return node; };
function setAt(root: Map<Guid, V>, g: Guid, path: readonly Step[], v: V, tag: string): void {
  if (!path.length) { if (v === undefined) root.delete(g); else root.set(g, strip(v)); return; }
  const up = walkTo(root.get(g), path, path.length - 1), s = path[path.length - 1];
  if (typeof s === "string") {
    if (!isD(up)) throw new Error(`${tag}: the parent is not a dictionary`);
    if (v === undefined) delete up[s]; else up[s] = v;
    return;
  }
  if (!Array.isArray(up)) throw new Error(`${tag}: the parent is not a list`);
  const p = up.findIndex((x) => isD(x) && own(x, s.by) && x[s.by] === s.is);
  if (v === undefined) { if (p < 0) throw new Error(`${tag}: no item to take out`); up.splice(p, 1); }
  else if (p >= 0) up[p] = v; else up.push(v);
}
/** 照一份清单把 base 的深抄改成「现在」；交回差报了几处。 */
function checkAssetDiff(c: AssetChanges, base: Map<Guid, V>, r: AssetReader, what: string): number {
  const copy = new Map([...base].map(([g, d]) => [g, clone(d)]));
  let n = 0;
  for (const [g, a] of c.assets) {
    a.jsonDiff((at, before, after) => {
      n++;
      const tag = `${what} ${g} ${JSON.stringify(at)}`;
      assert(!(at.length && typeof at[0] === "string" && RESERVED_KEYS.has(at[0])), `${tag}: a reserved key in the diff`);
      const there = walkTo(copy.get(g), at as readonly Step[]);
      eq(canon(at.length ? there : there === undefined ? undefined : strip(there)), canon(at.length ? before : before === undefined ? undefined : strip(before)), `${tag}: before = the copy`);
      setAt(copy, g, at as readonly Step[], clone(after), tag);
    });
    for (const t of a.json) if (t.plain) {
      const ch = t.children, paths: Step[][] = ch ? ch.ids.map((id) => [...t.at, ch.by === null ? String(id) : { by: ch.by, is: id }, ...ch.sub] as Step[]) : [[...t.at] as Step[]];
      for (const path of paths) { const v = walkTo(r.doc(g), path); if (v !== undefined) setAt(copy, g, path, clone(v), `${what} ${g} plain ${JSON.stringify(path)}`); }
    }
  }
  for (const g of new Set([...copy.keys(), ...r.guids()])) eq(canon(copy.get(g)), canon(r.has(g) ? strip(r.doc(g)) : undefined), `${what} ${g}: after applying jsonDiff`);
  return n;
}

describe("大刀第十五刀第 5 节第 2 条：jsonDiff = 数据的差（随机走：直接写、命令、发帧、落定、取消、撤销、重做）", () => {
  it("发布的、一步开着时 unpublished() 的 jsonDiff，改完上一次发布的深抄 = 现在；不报保留的键", () => {
    let diffs = 0, published = 0, mid = 0;
    for (const seed of [1501, 1502, 1503]) {
      let reader: AssetReader | null = null, unpub: (() => AssetChanges | null) | null = null, snap = new Map<Guid, V>();
      const take = () => { snap = new Map([...reader!.guids()].map((g) => [g, clone(strip(reader!.doc(g)))])); };
      refWalk(seed, 260, {
        setup(w) {
          reader = w.aw.reader; unpub = () => w.aw.unpublished(); take();
          w.aw.onChanges((c) => { diffs += checkAssetDiff(c, snap, reader!, `publish ${c.why}`); published++; take(); });
        },
        settled() {},
        midStep(what) { const u = unpub!(); if (!u) return; diffs += checkAssetDiff(u, snap, reader!, `unpublished after ${what}`); mid++; },
      });
    }
    assert(published > 100 && mid > 100 && diffs > 100, `walked enough: ${published} publishes, ${mid} mid-step checks, ${diffs} diff places`);
  });
});

describe("大刀第十五刀第 5 节第 2 条：jsonDiff 只在拿到清单的那一下能叫", () => {
  it("拿着清单、之后又写过：再叫 = 抛（说明交出去的时候没有先算好存着：没人叫就不算）；visit 不是函数 = 抛", () => {
    const k = fresh(), A = k.aw, W = A.writer, G = gid(1);
    A.load.asset(G, { _type: "plain", _etag: null, _timestamp: null, d: { x: 1 }, n: 1 });
    let kept: AssetChanges | null = null, lines: string[] = [];
    A.onChanges((c) => { kept = c; });
    const x = A.gestures.begin({ label: "t", direct: true });
    W.put(x.pass, G, ["d"], ["y"], [{ z: 1 }]);
    const u = A.unpublished()!;
    u.assets.get(G)!.jsonDiff((at, b, a) => lines.push(`${JSON.stringify(at)} ${JSON.stringify(b)} → ${JSON.stringify(a)}`));
    eq(lines.join("|"), `["d","y"] undefined → {"z":1}`, "那一下能叫");
    W.put(x.pass, G, [], ["n"], [2]);
    let e: unknown = null;
    try { u.assets.get(G)!.jsonDiff(() => {}); } catch (z) { e = z; }
    assert(e !== null && /only good at the moment/.test(String(e)), `写过之后再叫 = 抛：${String(e)}`);
    x.commit();
    lines = [];
    const c = kept as AssetChanges | null;
    assert(c !== null, "发布了");
    let e2: unknown = null;
    try { c!.assets.get(G)!.jsonDiff(null as never); } catch (z) { e2 = z; }
    assert(e2 !== null && /visit is a function/.test(String(e2)), `visit 不是函数 = 抛：${String(e2)}`);
    c!.assets.get(G)!.jsonDiff((at, b, a) => lines.push(`${JSON.stringify(at)} ${JSON.stringify(b)} → ${JSON.stringify(a)}`));
    eq(lines.join("|"), `["d","y"] undefined → {"z":1}`, "发布那一下之后、没再写：照样能叫（n 数换数不在差里）；换戳的写不在差里");
    const x2 = A.gestures.begin({ label: "t2", direct: true });
    W.put(x2.pass, G, [], ["n"], [3]);
    let e3: unknown = null;
    try { c!.assets.get(G)!.jsonDiff(() => {}); } catch (z) { e3 = z; }
    assert(e3 !== null && /only good at the moment/.test(String(e3)), `下一步写过之后叫上一份 = 抛：${String(e3)}`);
    x2.cancel();
  });
});

describe("大刀第十五刀第 1 节：工件交的数据的差和底层一样（直接对着一个 JsonStore 做同样的写）", () => {
  it("同样的一串写：工件 jsonDiff 报的 = 底层 JsonStore 的 diff 报的（去掉保留的键）", () => {
    const k = fresh(), A = k.aw, W = A.writer, G = gid(1);
    const doc = { d: { x: 1, l: [{ id: 1, v: 1 }, { id: 2, v: { r: 1 } }] }, n: 1, s: "a" };
    A.load.asset(G, { _type: "plain", _etag: null, _timestamp: null, ...doc });
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    j.load("a", JSON.parse(JSON.stringify(doc)));
    const st = wp.begin(), x = A.gestures.begin({ label: "t", direct: true });
    const both = (f: (put: (path: U.JsonPath, ks: (string | number)[], vs: U.Json[], o?: { by: string; sub?: string[] }) => void) => void) => {
      f((path, ks, vs, o) => { W.put(x.pass, G, path, ks, vs, o as never); j.put(st.pass, ["a", ...path], ks, vs, o as never); });
    };
    both((put) => put(["d"], ["x"], [2]));
    both((put) => put(["d", "l"], [2], [{ r: 2 }], { by: "id", sub: ["v"] }));
    both((put) => put([], ["s"], [{ q: 1 }]));
    W.insert(x.pass, G, ["d", "l"], [{ id: 3, v: 0 }], { by: "id" }); j.insert(st.pass, ["a", "d", "l"], [{ id: 3, v: 0 }], { by: "id" });
    W.delete(x.pass, G, [], ["n"]); j.delete(st.pass, ["a"], ["n"]);
    const mine: string[] = [], base: string[] = [];
    A.unpublished()!.assets.get(G)!.jsonDiff((at, b, a) => mine.push(`${JSON.stringify(at)} ${JSON.stringify(b)} → ${JSON.stringify(a)}`));
    j.changes("unpublished")!.changed[0].diff((at, b, a) => base.push(`${JSON.stringify(at)} ${JSON.stringify(b)} → ${JSON.stringify(a)}`));
    eq(JSON.stringify(mine.sort()), JSON.stringify(base.sort()), "一样");
    assert(mine.length === 4, `报四处（d.x 数换数不报）：${mine.join(" | ")}`);
    x.cancel(); st.cancel();
  });
});
