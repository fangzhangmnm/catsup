// test/dependency.test.ts —— 大刀第十二刀：引用这一组服务（lib/dependency）。施工单 ai-docs/20261121-big-knife-workorder.md「第十二刀」。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十二刀第 1 段：测试第 1、3、6 条；第 2 段：测试第 4、5 条）。
// 只经 lib/dependency/index.ts、lib/asset-workpiece/index.ts、lib/undo/index.ts 的公开面；样本全是这里手写的新的。
// 笨办法：测试自己把每样东西的 JSON 翻一遍，数引用（恰好一个键 ref、值是字符串的对象，任何深度；最上面头三个保留的键不算）、
//   数部件（parts 是清单、每项认得出才算，认不出整张不算），拿来和 Dependencies 的五个读法逐样对。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { AssetWorkpiece, type AssetReader, type AssetWriter, type Guid } from "../lib/asset-workpiece/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { Dependencies, registerDependencyCommands, type Use } from "../lib/dependency/index.ts";
const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, e: "utf8"): string };
const path = (await import("node:path" as string)) as { join(...p: string[]): string; dirname(p: string): string; normalize(p: string): string };

const J = (v: unknown) => JSON.stringify(v);
const g = (n: number): Guid => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;
type Doc = { [k: string]: Json };
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ---- 笨办法 ----
const RES = new Set(["_type", "_etag", "_timestamp"]);
const isObj = (v: unknown): v is Doc => !!v && typeof v === "object" && !Array.isArray(v);
function bruteRefs(d: Doc | undefined): Map<Guid, number> {
  const m = new Map<Guid, number>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!isObj(v)) return;
    const ks = Object.keys(v);
    if (ks.length === 1 && ks[0] === "ref" && typeof v.ref === "string") { m.set(v.ref, (m.get(v.ref) ?? 0) + 1); return; }
    for (const k of ks) walk(v[k]);
  };
  if (d) for (const k of Object.keys(d)) if (!RES.has(k)) walk(d[k]);
  return m;
}
function bruteParts(d: Doc | undefined): Doc[] {
  if (!d || !Object.prototype.hasOwnProperty.call(d, "parts")) return [];
  const L = d.parts;
  if (!Array.isArray(L)) return [];
  for (const it of L) {
    if (!isObj(it) || typeof it.guid !== "string" || !isObj(it.of) || J(Object.keys(it.of)) !== '["ref"]' || typeof it.of.ref !== "string") return [];
    if (Object.prototype.hasOwnProperty.call(it, "override") && !isObj(it.override)) return [];
  }
  return L as Doc[];
}
function brutePlace(d: Doc | undefined): Map<Guid, number> {
  const m = new Map<Guid, number>();
  for (const it of bruteParts(d)) { const t = (it.of as Doc).ref as Guid; m.set(t, (m.get(t) ?? 0) + 1); }
  return m;
}
const doc = (r: AssetReader, x: Guid) => r.doc(x) as Doc | undefined;
function pairUses(total: number, place: number, guid: Guid): Use[] {
  const out: Use[] = [];
  if (place) out.push({ guid, kind: "place", count: place });
  if (total - place) out.push({ guid, kind: "mention", count: total - place });
  return out;
}
function bruteUses(r: AssetReader, a: Guid): Use[] {
  const refs = bruteRefs(doc(r, a)), pl = brutePlace(doc(r, a));
  return [...refs.keys()].sort(byStr).flatMap((t) => pairUses(refs.get(t)!, pl.get(t) ?? 0, t));
}
function bruteUsedBy(r: AssetReader, t: Guid): Use[] {
  return [...r.guids()].sort(byStr).flatMap((a) => { const n = bruteRefs(doc(r, a)).get(t) ?? 0; return n ? pairUses(n, brutePlace(doc(r, a)).get(t) ?? 0, a) : []; });
}
function bruteClosure(r: AssetReader, a: Guid): Guid[] {
  const seen = new Set<Guid>([a]), st = [a];
  while (st.length) for (const t of bruteRefs(doc(r, st.pop()!)).keys()) if (!seen.has(t)) { seen.add(t); st.push(t); }
  seen.delete(a);
  return [...seen].sort(byStr);
}
function bruteInventory(r: AssetReader): { guid: Guid; type: string; users: number }[] {
  const all = [...r.guids()].sort(byStr);
  return all.map((x) => ({ guid: x, type: doc(r, x)!._type as string, users: all.filter((a) => a !== x && bruteRefs(doc(r, a)).has(x)).length }));
}
function bruteOrphans(r: AssetReader, roots: Guid[]): Guid[] {
  const seen = new Set<Guid>(), st = roots.filter((x) => r.has(x));
  st.forEach((x) => seen.add(x));
  while (st.length) for (const t of bruteRefs(doc(r, st.pop()!)).keys()) if (r.has(t) && !seen.has(t)) { seen.add(t); st.push(t); }
  return [...r.guids()].filter((x) => !seen.has(x)).sort(byStr);
}
/** 另一条路：家当里从根走不到的（根自己 + 各自的 closure，只留在的）。 */
function orphansViaInventory(d: Dependencies, r: AssetReader, roots: Guid[]): Guid[] {
  const reach = new Set<Guid>();
  for (const x of roots) if (r.has(x)) { reach.add(x); for (const y of d.closure(x)) reach.add(y); }
  return d.inventory().map((row) => row.guid).filter((x) => !reach.has(x));
}
/** 五个读法在这些 guid 上（在的、被指着的、额外给的）逐样对笨办法。 */
function compareAll(r: AssetReader, d: Dependencies, extra: readonly Guid[], what: string): number {
  const gs = new Set<Guid>([...r.guids(), ...extra]);
  for (const x of r.guids()) for (const t of bruteRefs(doc(r, x)).keys()) gs.add(t);
  let n = 0;
  for (const x of [...gs].sort(byStr)) {
    const u = d.uses(x), b = d.usedBy(x);
    eq(J(u), J(bruteUses(r, x)), `${what}：uses(${x})`);
    eq(J(b), J(bruteUsedBy(r, x)), `${what}：usedBy(${x})`);
    for (const k of [...u, ...b]) assert(k.count > 0, `${what}：次数不是正数 ${J(k)}`);
    eq(J(d.closure(x)), J(bruteClosure(r, x)), `${what}：closure(${x})`);
    n++;
  }
  eq(J(d.inventory()), J(bruteInventory(r)), `${what}：inventory`);
  return n;
}

// ---- 样本 ----
const TYPES = ["def", "mat", "layer", "tex"];
function world(devChecks = true, table = new U.CommandTable<AssetWriter>()) {
  let e = 0;
  registerDependencyCommands(table);
  return new AssetWorkpiece({ sources: { mintEtag: () => `e${++e}`, now: () => `t${e}` }, types: TYPES, commands: table, ...(devChecks ? { devChecks: true } : {}) } as ConstructorParameters<typeof AssetWorkpiece>[0]);
}
const H = (type: string, rest: Doc = {}) => ({ _type: type, _etag: null, _timestamp: null, ...rest }) as never;
/** 手写的一份：
 *  1 房间：摆 2 两次（一份盖了材质 4）、摆不在的 99；自己提到材质 4、层 5
 *  2 椅子：摆 3；提到材质 4
 *  3 椅子腿：自己指自己
 *  4 材质：提到贴图 6；6 贴图：提到材质 4（互相指着）
 *  5 层
 *  7 便签：提到 2（只提到）
 *  8 部件认不出（有一项是 5）：里面的引用都算提到
 *  10 又摆又提到 3；还有深处的清单、不算引用的样子（多一个键、ref 不是字符串）
 *  11 什么都不指、谁也不指它 */
function sample(devChecks = true) {
  const aw = world(devChecks), L = aw.load;
  L.asset(g(1), H("def", { parts: [{ guid: P(1), of: { ref: g(2) } }, { guid: P(2), of: { ref: g(2) }, override: { material: { ref: g(4) } } }, { guid: P(3), of: { ref: g(99) } }], material: { ref: g(4) }, layer: { ref: g(5) } }));
  L.asset(g(2), H("def", { parts: [{ guid: P(4), of: { ref: g(3) } }], material: { ref: g(4) } }));
  L.asset(g(3), H("def", { note: { ref: g(3) } }));
  L.asset(g(4), H("mat", { texture: { ref: g(6) } }));
  L.asset(g(5), H("layer"));
  L.asset(g(6), H("tex", { back: { ref: g(4) } }));
  L.asset(g(7), H("def", { about: { ref: g(2) } }));
  L.asset(g(8), H("def", { parts: [{ guid: P(5), of: { ref: g(2) } }, 5] }));
  L.asset(g(10), H("def", { parts: [{ guid: P(6), of: { ref: g(3) } }], extra: { ref: g(3) }, L: [[{ ref: g(5) }], { deep: { ref: g(98) } }], notRef: { ref: g(4), x: 1 }, notRef2: { ref: 5 } }));
  L.asset(g(11), H("def"));
  return aw;
}
const use = (guid: Guid, kind: "place" | "mention", count: number) => ({ guid, kind, count });

describe("第十二刀测试第 1 条：五个读法对笨办法（手写的一份）", () => {
  for (const devChecks of [true, false]) it(`devChecks ${devChecks}：uses、usedBy、closure、inventory 逐样一样`, () => {
    const aw = sample(devChecks), d = new Dependencies(aw.reader);
    const n = compareAll(aw.reader, d, [g(97)], "手写");
    assert(n >= 12, `对过的 guid 太少：${n}`);
  });
  it("手写的几个答案（不靠笨办法）", () => {
    const aw = sample(), d = new Dependencies(aw.reader);
    eq(J(d.uses(g(1))), J([use(g(2), "place", 2), use(g(4), "mention", 2), use(g(5), "mention", 1), use(g(99), "place", 1)]), "房间：摆椅子两次、材质被提到两次（自己的 + 部件盖的）、层、摆不在的");
    eq(J(d.usedBy(g(2))), J([use(g(1), "place", 2), use(g(7), "mention", 1), use(g(8), "mention", 1)]), "椅子：房间摆它两次、便签提到、部件认不出的那份算提到");
    eq(J(d.uses(g(10))), J([use(g(3), "place", 1), use(g(3), "mention", 1), use(g(5), "mention", 1), use(g(98), "mention", 1)]), "又摆又提到：同一个 guid 两行，摆在前；不算引用的两个样子不算");
    eq(J(d.uses(g(3))), J([use(g(3), "mention", 1)]), "自己指自己");
    eq(J(d.usedBy(g(3))), J([use(g(2), "place", 1), use(g(3), "mention", 1), use(g(10), "place", 1), use(g(10), "mention", 1)]), "腿被谁用");
    eq(J(d.closure(g(1))), J([g(2), g(3), g(4), g(5), g(6), g(99)]), "房间用到的全部：不在的 99 列着，互相指着的 4、6 不死循环，不含自己");
    eq(J(d.closure(g(4))), J([g(6)]), "材质 ↔ 贴图：不含自己");
    eq(J(d.closure(g(3))), J([]), "只指自己 = 空的");
    eq(J(d.uses(g(99))), J([]), "不在的东西：用到的 = 空");
    eq(J(d.usedBy(g(99))), J([use(g(1), "place", 1)]), "不在的东西：谁在用它照样答");
    const inv = d.inventory();
    eq(J(inv.map((x) => x.guid)), J([1, 2, 3, 4, 5, 6, 7, 8, 10, 11].map(g)), "家当只列在的");
    eq(inv.find((x) => x.guid === g(3))!.users, 2, "腿：2 和 10 在用，自己不算");
    eq(inv.find((x) => x.guid === g(4))!.users, 3, "材质：1、2、6");
    eq(inv.find((x) => x.guid === g(4))!.type, "mat", "家当带类型");
    eq(inv.find((x) => x.guid === g(11))!.users, 0, "11 没人用");
    assert(Object.isFrozen(inv) && Object.isFrozen(d.uses(g(1))) && Object.isFrozen(d.uses(g(1))[0]), "交出去的是冻住的");
  });
  it("自己不留东西：写了之后马上问就是新的样子（一步开着也是）", () => {
    const aw = sample(), d = new Dependencies(aw.reader);
    const s = aw.gestures.begin({ label: "x", direct: true });
    aw.writer.put(s.pass, g(11), [], ["m"], [{ ref: g(4) }]);
    aw.writer.put(s.pass, g(11), [], ["parts"], [[{ guid: P(9), of: { ref: g(4) } }]]);
    eq(J(d.uses(g(11))), J([use(g(4), "place", 1), use(g(4), "mention", 1)]), "开着的一步里写的马上看得见");
    compareAll(aw.reader, d, [], "一步开着");
    s.cancel();
    eq(J(d.uses(g(11))), J([]), "取消之后又没了");
    compareAll(aw.reader, d, [], "取消之后");
  });
  it("参数不对 = 抛", () => {
    const aw = sample(), d = new Dependencies(aw.reader);
    let threw = 0;
    for (const bad of [null, "x", 5, [g(1)][0]]) try { d.orphans(bad as never); } catch { threw++; }
    eq(threw, 4, "roots 不是清单（字符串也不算）");
    try { d.orphans([5 as never]); assert(false, "根不是字符串没抛"); } catch (e) { assert(/not a GUID string/.test(String(e)), String(e)); }
    try { new Dependencies({} as never); assert(false, "没给 reader 没抛"); } catch (e) { assert(/AssetReader/.test(String(e)), String(e)); }
  });
});

describe("第十二刀测试第 3 条：孤儿两条路一样", () => {
  const cases: [string, Guid[], Guid[]][] = [
    ["根 = 房间", [g(1)], [7, 8, 10, 11].map(g)],
    ["根 = 房间、便签", [g(1), g(7)], [8, 10, 11].map(g)],
    ["没有根 = 全是孤儿", [], [1, 2, 3, 4, 5, 6, 7, 8, 10, 11].map(g)],
    ["根是不在的东西 = 不管它（谁指着它也不算走得到）", [g(99)], [1, 2, 3, 4, 5, 6, 7, 8, 10, 11].map(g)],
    ["根里有不在的、有重复的", [g(98), g(10), g(10)], [1, 2, 4, 6, 7, 8, 11].map(g)],
    ["只有往回看得见的引用：便签指着椅子，从椅子走不到便签", [g(2)], [1, 5, 7, 8, 10, 11].map(g)],
  ];
  for (const [what, roots, want] of cases) it(what, () => {
    const aw = sample(), d = new Dependencies(aw.reader), r = aw.reader;
    const o = d.orphans(roots);
    eq(J(o), J(want), "手写的答案");
    eq(J(o), J(bruteOrphans(r, roots)), "笨办法");
    eq(J(o), J(orphansViaInventory(d, r, roots)), "家当 + closure 那条路");
  });
  it("根从 Set、生成器给也行；一步开着也是那一刻的样子", () => {
    const aw = sample(), d = new Dependencies(aw.reader);
    eq(J(d.orphans(new Set([g(1)]))), J([7, 8, 10, 11].map(g)), "Set");
    eq(J(d.orphans((function* () { yield g(1); })())), J([7, 8, 10, 11].map(g)), "生成器");
    const s = aw.gestures.begin({ label: "x", direct: true });
    aw.writer.put(s.pass, g(5), [], ["link"], [{ ref: g(11) }]);
    eq(J(d.orphans([g(1)])), J([7, 8, 10].map(g)), "层指着 11 之后 11 走得到");
    eq(J(d.orphans([g(1)])), J(orphansViaInventory(d, aw.reader, [g(1)])), "两条路一样");
    s.commit();
    eq(J(d.orphans([g(1)])), J([7, 8, 10].map(g)), "落定之后一样");
  });
});

// ---- 测试第 4、5 条：三条命令 ----
const lookDocs = (r: AssetReader) => J([...r.guids()].sort(byStr).map((x) => [x, r.doc(x)]));
const cursorOf = (aw: AssetWorkpiece) => `${aw.history.entries().length}/${aw.history.position}`;
/** 抛、什么都没写、历史没变。 */
function refused(aw: AssetWorkpiece, call: U.Call, re: RegExp, what: string): void {
  const l0 = lookDocs(aw.reader), c0 = cursorOf(aw);
  let msg = "";
  try { aw.gestures.do(call); } catch (e) { msg = String((e as Error).message); }
  assert(re.test(msg), `${what}：该抛 ${re}，实得 ${JSON.stringify(msg)}`);
  eq(lookDocs(aw.reader), l0, `${what}：什么都没写`);
  eq(cursorOf(aw), c0, `${what}：历史没变`);
}
/** 做、撤、重做：撤回来和做之前一样，重做和做完一样；每一下五个读法都对笨办法。 */
function doUndoRedo(aw: AssetWorkpiece, call: U.Call, what: string): unknown {
  const d = new Dependencies(aw.reader), before = lookDocs(aw.reader);
  const out = aw.gestures.do(call);
  const after = lookDocs(aw.reader);
  assert(after !== before, `${what}：变了`);
  compareAll(aw.reader, d, [], `${what} 之后`);
  aw.history.undo(); eq(lookDocs(aw.reader), before, `${what}：撤销回到之前`); compareAll(aw.reader, d, [], `${what} 撤销`);
  aw.history.redo(); eq(lookDocs(aw.reader), after, `${what}：重做回到之后`); compareAll(aw.reader, d, [], `${what} 重做`);
  return out;
}
const RM = (...gs: Guid[]): U.Call => ({ name: "asset.remove", args: { guids: gs } });
const RO = (...gs: Guid[]): U.Call => ({ name: "asset.removeOrphans", args: { guids: gs } });
const RP = (map: Record<string, Json>, within?: Json): U.Call => ({ name: "asset.repoint", args: { map, ...(within !== undefined ? { within } : {}) } });

describe("第十二刀测试第 4 条：三条命令各自做什么、撤销重做、体检、参数不对什么都不写", () => {
  it("asset.remove：删掉列着的几样（表、说明一起），别的不动；撤销重做", () => {
    const aw = sample(), r = aw.reader;
    const n = doUndoRedo(aw, RM(g(11), g(5)), "删 11、5");
    eq(n, 2, "交回删了几样");
    assert(!r.has(g(11)) && !r.has(g(5)) && r.has(g(1)), "删的没了、别的在");
  });
  it("删掉还被用着的东西：不连删，用它的那些照旧指着它；uses 里还列着它，reader.has 是 false", () => {
    const aw = sample(), r = aw.reader, d = new Dependencies(r);
    const before1 = J(r.doc(g(1))), before7 = J(r.doc(g(7)));
    doUndoRedo(aw, RM(g(2)), "删椅子");
    eq(r.has(g(2)), false, "椅子不在了");
    eq(J(r.doc(g(1))), before1, "房间一个字没动（不在这一步里改）");
    eq(J(r.doc(g(7))), before7, "便签一个字没动");
    eq(J(d.uses(g(1)).filter((u) => u.guid === g(2))), J([use(g(2), "place", 2)]), "房间照旧摆着它两次");
    eq(J(d.usedBy(g(2))), J([use(g(1), "place", 2), use(g(7), "mention", 1), use(g(8), "mention", 1)]), "谁在用它照样答");
    eq(J(d.uses(g(2))), J([]), "它自己不在了 = 用到的空");
    assert(d.closure(g(1)).includes(g(2)) && !d.closure(g(1)).includes(g(3)), "用到的全部列着它、走到它为止（腿只经它才走得到）");
    assert(!d.inventory().some((x) => x.guid === g(2)), "家当里没有它");
  });
  it("asset.removeOrphans：删哪几样照参数，不现算；和 remove 一样，撤销栏里是另一个名字", () => {
    const aw = sample(), r = aw.reader, d = new Dependencies(r);
    const o = d.orphans([g(1)]);
    eq(J(o), J([7, 8, 10, 11].map(g)), "先问孤儿");
    eq(doUndoRedo(aw, RO(...o), "清孤儿"), 4, "交回删了几样");
    eq(J(d.orphans([g(1)])), "[]", "清完没有孤儿了");
    eq(U.gestureMeta(aw.history.entries().at(-1))?.calls[0].name, "asset.removeOrphans", "历史那一条记的是这个名字");
    const aw2 = sample();
    aw2.gestures.do(RO(g(1)));   // 不是孤儿也照删：命令不现算
    eq(aw2.reader.has(g(1)), false, "参数说删谁就删谁");
  });
  it("参数不对 = 抛、什么都没写（三条命令各一组）", () => {
    const aw = sample();
    for (const name of ["asset.remove", "asset.removeOrphans"]) {
      refused(aw, { name, args: { guids: [g(2), g(97)] } }, /not in this file/, `${name} 有一个不在`);
      refused(aw, { name, args: { guids: [] } }, /non-empty list/, `${name} 空的`);
      refused(aw, { name, args: { guids: [g(2), g(2)] } }, /twice/, `${name} 重复`);
      refused(aw, { name, args: { guids: ["X"] } }, /GUID/, `${name} 样子不对`);
      refused(aw, { name, args: { guids: [g(2)], x: 1 } }, /unknown arg/, `${name} 多一个参数`);
      refused(aw, { name, args: {} }, /missing arg guids/, `${name} 少参数`);
      refused(aw, { name, args: null }, /dictionary/, `${name} 参数不是字典`);
    }
    refused(aw, RP({ [g(2)]: g(97) }), /not in this file/, "repoint 新的不在");
    refused(aw, RP({}), /empty/, "repoint map 空的");
    refused(aw, RP({ [g(2)]: g(2) }), /itself/, "repoint 旧的和新的同一个");
    refused(aw, RP({ X: g(3) }), /GUID/, "repoint 旧的样子不对");
    refused(aw, RP({ [g(2)]: 5 }), /GUID/, "repoint 新的不是字符串");
    refused(aw, RP({ [g(2)]: g(3) }, [g(97)]), /not in this file/, "repoint within 有不在的");
    refused(aw, RP({ [g(2)]: g(3) }, [g(7), g(7)]), /twice/, "repoint within 重复");
    refused(aw, RP({ [g(2)]: g(3) }, []), /non-empty list/, "repoint within 空的");
    refused(aw, { name: "asset.repoint", args: { map: [[g(2), g(3)]] } }, /dictionary/, "repoint map 不是字典");
    eq(aw.history.entries().length, 0, "一条都没进历史");
  });
  const make = () => { const aw = sample(); return { gestures: aw.gestures, look: () => lookDocs(aw.reader) }; };
  const OTHER: U.Call = RM(g(11));
  const CASES: [string, U.Call][] = [
    ["remove", RM(g(5), g(11))], ["remove 还被用着的", RM(g(2))], ["remove 有不在的（抛）", RM(g(97))],
    ["removeOrphans", RO(g(7), g(8))], ["removeOrphans 有不在的（抛）", RO(g(7), g(97))],
    ["repoint", RP({ [g(2)]: g(3) })], ["repoint within", RP({ [g(2)]: g(3) }, [g(7)])], ["repoint 旧的不在", RP({ [g(99)]: g(11) })],
    ["repoint 谁都没指着旧的（什么都不写）", RP({ [g(11)]: g(5) })], ["repoint 新的不在（抛）", RP({ [g(2)]: g(97) })],
  ];
  for (const [what, c] of CASES) it(`体检：${what}`, async () => { await U.checkCommand(make, c, OTHER); });
});

describe("第十二刀测试第 5 条：改指之后摆和提到各自对；within 只改那几样", () => {
  it("椅子 → 腿：摆的还是摆、提到的还是提到，次数照旧；椅子没人用了", () => {
    const aw = sample(), r = aw.reader, d = new Dependencies(r);
    eq(doUndoRedo(aw, RP({ [g(2)]: g(3) }), "椅子改指成腿"), 3, "改了三样（房间、便签、部件认不出的那份）");
    eq(J(d.uses(g(1))), J([use(g(3), "place", 2), use(g(4), "mention", 2), use(g(5), "mention", 1), use(g(99), "place", 1)]), "房间：摆腿两次");
    eq(J(d.uses(g(7))), J([use(g(3), "mention", 1)]), "便签：提到腿");
    eq(J(d.uses(g(8))), J([use(g(3), "mention", 1)]), "部件认不出的那份：照旧算提到");
    eq(J(d.usedBy(g(2))), "[]", "椅子没人用了");
    eq(J(d.usedBy(g(3))), J([use(g(1), "place", 2), use(g(2), "place", 1), use(g(3), "mention", 1), use(g(7), "mention", 1), use(g(8), "mention", 1), use(g(10), "place", 1), use(g(10), "mention", 1)]), "腿被谁用");
    eq(J(d.orphans([g(1)])), J([2, 7, 8, 10, 11].map(g)), "椅子成了孤儿");
  });
  it("within：只改便签，房间和那份照旧指着椅子", () => {
    const aw = sample(), r = aw.reader, d = new Dependencies(r);
    eq(doUndoRedo(aw, RP({ [g(2)]: g(3) }, [g(7)]), "只改便签"), 1, "改了一样");
    eq(J(d.uses(g(7))), J([use(g(3), "mention", 1)]), "便签改了");
    eq(J(d.usedBy(g(2))), J([use(g(1), "place", 2), use(g(8), "mention", 1)]), "别的照旧");
    eq(aw.gestures.do(RP({ [g(2)]: g(3) }, [g(11)])), 0, "within 里的那样根本不指着旧的 = 改了 0 样");
  });
  it("几对一起改：一个摆的、一个提到的", () => {
    const aw = sample(), d = new Dependencies(aw.reader);
    doUndoRedo(aw, RP({ [g(3)]: g(11), [g(4)]: g(6) }), "腿 → 11、材质 → 贴图");
    eq(J(d.uses(g(10))), J([use(g(5), "mention", 1), use(g(11), "place", 1), use(g(11), "mention", 1), use(g(98), "mention", 1)]), "又摆又提到的那份");
    eq(J(d.uses(g(6))), J([use(g(6), "mention", 1)]), "贴图本来提到材质，现在提到自己");
    eq(J(d.usedBy(g(4))), "[]", "材质没人用了");
  });
  it("旧的不在、别处还指着它：改指之后那些地方指着新的，uses 里不再列旧的（统筹 11-23 加的一组）", () => {
    const aw = sample(), r = aw.reader, d = new Dependencies(r);
    eq(r.has(g(99)) || r.has(g(98)), false, "99、98 本来就不在");
    eq(doUndoRedo(aw, RP({ [g(99)]: g(11), [g(98)]: g(5) }), "不在的改指到在的"), 2, "房间、10 两样改了");
    assert(!d.uses(g(1)).some((u) => u.guid === g(99)) && d.uses(g(1)).some((u) => u.guid === g(11) && u.kind === "place" && u.count === 1), "房间：不再列 99，摆 11 一次");
    eq(J(d.uses(g(10)).filter((u) => u.guid === g(5))), J([use(g(5), "mention", 2)]), "10：98 那一处改成层，和原来那一处一起算两次");
    eq(J(d.usedBy(g(99))), "[]", "99 没人指着了");
    assert(!d.closure(g(1)).includes(g(99)), "用到的全部里也没有 99 了");
  });
  it("新的不在 = 抛、什么都没写（统筹 11-23 加的一组；旧的在不在都一样）", () => {
    const aw = sample();
    refused(aw, RP({ [g(2)]: g(97) }), /not in this file/, "旧的在、新的不在");
    refused(aw, RP({ [g(99)]: g(97) }), /not in this file/, "旧的不在、新的也不在");
    refused(aw, RP({ [g(3)]: g(11), [g(2)]: g(97) }), /not in this file/, "一对好的、一对新的不在：好的那对也没写");
  });
});

// ---- 测试第 6 条：守卫 ----
const DEP = "lib/dependency";
const EXITS: Record<string, "type" | "partsOf"> = { "lib/asset-workpiece/index.ts": "type", "lib/undo/index.ts": "type", "lib/expansion/index.ts": "partsOf" };
function importsOf(f: string, src: string): { to: string; typeOnly: boolean; names: string[] | null }[] {
  const out: { to: string; typeOnly: boolean; names: string[] | null }[] = [];
  const at = (spec: string) => (spec.startsWith(".") ? path.normalize(path.join(path.dirname(f), spec)) : spec);
  for (const m of src.matchAll(/\b(?:import|export)\s+(type\s+)?([^;]*?)\s*from\s*["']([^"']+)["']/g)) {
    const br = /\{([^}]*)\}/.exec(m[2]);
    const rest = m[2].replace(/\{[^}]*\}/, "").replace(/,/g, "").trim();
    const names = br && !rest ? br[1].split(",").map((x) => x.trim()).filter(Boolean) : null;   // null = 带默认的、整个拿的（* as）
    const allType = !!names && names.every((x) => /^type\s/.test(x));
    out.push({ to: at(m[3]), typeOnly: !!m[1] || allType, names });
  }
  for (const m of src.matchAll(/import\(\s*["']([^"']+)["']/g)) out.push({ to: at(m[1]), typeOnly: false, names: null });
  for (const m of src.matchAll(/(?:^|[;\s])import\s*["']([^"']+)["']/g)) out.push({ to: at(m[1]), typeOnly: false, names: null });
  return out;
}
/** 出自己文件夹的 import 里不合规矩的。 */
function depOutBad(f: string, src: string): string[] {
  return importsOf(f, src).flatMap(({ to, typeOnly, names }) => {
    if (to.startsWith(DEP + "/")) return [];
    const rule = EXITS[to];
    if (!rule) return [`${f} → ${to}：不是三个出口之一`];
    if (rule === "type" && !typeOnly) return [`${f} → ${to}：只许 import type`];
    if (rule === "partsOf" && (names === null || names.length !== 1 || names[0].replace(/^type\s+/, "") !== "partsOf")) return [`${f} → ${to}：从走法的出口只许拿 partsOf`];
    return [];
  });
}
/** 读的那个文件里不许出现的（注释也算）。 */
function readerWords(src: string): string[] {
  const out: string[] = [];
  for (const [re, what] of [[/\bWritePass\b/, "WritePass"], [/\bPlaceIndex\b/, "PlaceIndex"], [/["'`]parts["'`]/, "\"parts\" 这个字面量"]] as const) if (re.test(src)) out.push(what);
  return out;
}
const depFiles = () => fs.readdirSync(DEP).filter((f: string) => f.endsWith(".ts") && !f.endsWith(".test.ts")).map((f: string) => `${DEP}/${f}`);

describe("第十二刀测试第 6 条：引用这一组服务的守卫", () => {
  it("出自己文件夹只许：import type asset 那一层、撤销库的出口；从走法的出口只许拿 partsOf（带对照）", () => {
    const fsList = depFiles();
    assert(fsList.includes(`${DEP}/index.ts`), "读的那个文件在");
    for (const f of fsList) eq(J(depOutBad(f, fs.readFileSync(f, "utf8"))), "[]", f);
    const F = `${DEP}/index.ts`;
    eq(depOutBad(F, 'import { AssetWorkpiece } from "../asset-workpiece/index.ts";').length, 1, "对照：asset 那一层带值");
    eq(depOutBad(F, 'import { CommandTable } from "../undo/index.ts";').length, 1, "对照：撤销库带值");
    eq(depOutBad(F, 'import { partsOf, walk } from "../expansion/index.ts";').length, 1, "对照：从走法多拿一样");
    eq(depOutBad(F, 'import { PlaceIndex } from "../expansion/index.ts";').length, 1, "对照：拿摆放索引");
    eq(depOutBad(F, 'import * as E from "../expansion/index.ts";').length, 1, "对照：整个拿");
    eq(depOutBad(F, 'import { partsIn } from "../expansion/parts-read.ts";').length, 1, "对照：绕过出口进走法的文件");
    eq(depOutBad(F, 'import { RefGraph } from "../asset-workpiece/refs.ts";').length, 1, "对照：绕过出口进 asset 那一层的文件");
    eq(depOutBad(F, 'import { partsOf } from "../expansion/index.ts";\nimport type { Guid } from "../asset-workpiece/index.ts";').length, 0, "对照：合规矩的不红");
  });
  it("读的那个文件里没有 WritePass、PlaceIndex、\"parts\" 这个字面量（注释也算；带对照）", () => {
    eq(J(readerWords(fs.readFileSync(`${DEP}/index.ts`, "utf8"))), "[]", "index.ts");
    eq(readerWords("// 每帧问 PlaceIndex").length, 1, "对照：注释里写摆放索引");
    eq(readerWords("const k = 'parts';").length, 1, "对照：单引号");
    eq(readerWords('doc["parts"]').length, 1, "对照：双引号");
    eq(readerWords("let p: WritePass;").length, 1, "对照：写的通行证");
    eq(readerWords("// 部件 parts 归走法").length, 0, "对照：不带引号的字不算");
  });
});
