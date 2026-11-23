// test/dependency.test.ts —— 大刀第十二刀：引用这一组服务（lib/dependency）。施工单 ai-docs/20261121-big-knife-workorder.md「第十二刀」。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十二刀第 1 段：测试第 1、3、6 条）。
// 只经 lib/dependency/index.ts、lib/asset-workpiece/index.ts、lib/undo/index.ts 的公开面；样本全是这里手写的新的。
// 笨办法：测试自己把每样东西的 JSON 翻一遍，数引用（恰好一个键 ref、值是字符串的对象，任何深度；最上面头三个保留的键不算）、
//   数部件（parts 是清单、每项认得出才算，认不出整张不算），拿来和 Dependencies 的五个读法逐样对。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { AssetWorkpiece, type AssetReader, type AssetWriter, type Guid } from "../lib/asset-workpiece/index.ts";
import type { Json } from "../lib/undo/index.ts";
import { Dependencies, type Use } from "../lib/dependency/index.ts";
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
