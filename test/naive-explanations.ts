// test/naive-explanations.ts —— 四样解释的笨办法（小刀「四样解释各挂一处对照」；施工单 ai-docs/20261121-big-knife-workorder.md 最后一节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 照契约页 ai-docs/20261124-yuanying-api-contract.md「各层的解释」和各自文件开头的话写，不调被测的那一份、也不调它底下的小函数：
//   什么算一个引用（src/document-model/dependency/refs.ts 开头）/ 什么算一个认得出的部件（src/document-model/expansion/parts-read.ts 开头）/
//   部件盖过之后的值（src/document-model/expansion/index.ts effectiveProperty 的说明）/ 物体怎么展开（src/document-model/expansion/index.ts 开头和 ExpandedObject 各栏）。
// 唯一借的：单个部件的摆放读成旋转、缩放、平移 = src/document-model/expansion/placement.ts 的 placementOf（施工单允许；它不在这四样里）。往下乘、往下传自己写。
// 公共乱走（test/document-walk-kit.ts）每一下之后挂一次 explainCheck；覆盖到哪些情况记在 NAIVE_SEEN（报「没碰到」用）。
import type { AssetReader } from "../src/document-model/asset-workpiece/index.ts";
import { eachRefIn } from "../src/document-model/dependency/index.ts";
import { partsOf, effectiveProperty, walk, type ExpandedObject } from "../src/document-model/expansion/index.ts";
import { placementOf } from "../src/document-model/expansion/placement.ts";

type V = unknown;
type Dict = { readonly [k: string]: V };
const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const dict = (v: V): v is Dict => v !== null && typeof v === "object" && !Array.isArray(v);
const J = (v: V): string => JSON.stringify(v) ?? "undefined";

/** 每一种情况碰到过几次（整个进程累计）。 */
export const NAIVE_SEEN: Record<string, number> = {};
const saw = (k: string): void => { NAIVE_SEEN[k] = (NAIVE_SEEN[k] ?? 0) + 1; };

// ---- 什么算一个引用：恰好只有一个键 ref、值是字符串的字典，任何深度；头三个保留的键不算 ----
const RESERVED = ["_type", "_etag", "_timestamp"];
export function naiveRefs(doc: V): string[] {
  const out: string[] = [];
  const go = (v: V): void => {
    if (Array.isArray(v)) { for (const x of v) go(x); return; }
    if (!dict(v)) return;
    const ks = Object.keys(v);
    if (ks.length === 1 && ks[0] === "ref" && typeof v.ref === "string") { out.push(v.ref); return; }
    for (const k of ks) go(v[k]);
  };
  if (Array.isArray(doc)) go(doc);
  else if (dict(doc)) for (const k of Object.keys(doc)) if (!RESERVED.includes(k)) go(doc[k]);
  return out;
}

// ---- 什么算一个认得出的部件：部件清单 = property parts 的 items（2026-12-04 夜：property 的值是字典）。
//   没有 parts、parts 里没有 items = 没有部件；parts 不是字典、items 不是数组、或者有一项认不出 = 整张认不出 ----
// 一项认得出：字典、guid 是非空字符串、asset 是一个引用（恰好一个键 ref、值是字符串）、override 没写或者是字典。
type Item = { guid: string; asset: { ref: string }; override?: Dict };
export function naiveParts(r: AssetReader, owner: string): Item[] | "unreadable" {
  const doc = r.find(owner, []);
  if (!dict(doc) || !own(doc, "parts")) return [];
  if (!dict(doc.parts)) return "unreadable";
  if (!own(doc.parts, "items")) return [];
  const L = doc.parts.items;
  if (!Array.isArray(L)) return "unreadable";
  for (const it of L) {
    if (!dict(it) || typeof it.guid !== "string" || it.guid === "") return "unreadable";
    const a = it.asset;
    if (!dict(a) || Object.keys(a).length !== 1 || typeof a.ref !== "string") return "unreadable";
    if (it.override !== undefined && !dict(it.override)) return "unreadable";
  }
  return L as Item[];
}

// ---- 部件盖过之后的值：盖了用部件的，没盖用它摆的那个东西自己的（整个 property 为单位） ----
export function naiveEffective(r: AssetReader, owner: string | null, part: string | null, asset: string, name: string): V {
  let ov: Dict | undefined;
  if (owner !== null && part !== null) {
    const ps = naiveParts(r, owner);
    if (ps !== "unreadable") { const it = ps.find((p) => p.guid === part); if (it) ov = it.override; }
  }
  if (ov && own(ov, name)) return ov[name];
  const d = r.find(asset, []);
  return dict(d) ? d[name] : undefined;
}

// ---- 物体怎么展开：根；或者（上一级的物体，上一级摆的那个东西的一个部件）。深度优先，孩子照部件的先后 ----
export interface NaiveObject { depth: number; owner: string | null; part: string | null; asset: string; matrix: number[]; hidden: boolean; locked: boolean; selectLocked: boolean; layer: string | null; missing: boolean; looped: boolean; path: string[] }
/** answer 和真的走法收同一个（来的人决定往不往下）。 */
export function naiveWalk(r: AssetReader, root: string, answer: (o: NaiveObject) => "descend" | "skip" | "stop"): NaiveObject[] {
  const out: NaiveObject[] = [];
  const R = new Float64Array(9), S = new Float64Array(3), T = new Float64Array(3);
  let stopped = false;
  const visit = (depth: number, owner: string | null, item: Item | null, asset: string, parent: number[] | null, up: NaiveObject | null, above: string[], path: string[]): void => {
    if (stopped) return;
    const d = r.find(asset, []), a = dict(d) ? d : undefined, ov = item?.override;
    const prop = (name: string): V => (ov && own(ov, name) ? ov[name] : a?.[name]);
    // 这一格的摆放（placement.ts 那一处）→ 局部 3×4：旋转乘缩放，最后一列平移；世界 = 上一级 × 局部
    placementOf(ov as never, a?.transform as never, R, S, T);
    const L = [R[0] * S[0], R[1] * S[1], R[2] * S[2], T[0], R[3] * S[0], R[4] * S[1], R[5] * S[2], T[1], R[6] * S[0], R[7] * S[1], R[8] * S[2], T[2]];
    const P = parent ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    const M: number[] = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
      let s = 0; for (let k = 0; k < 3; k++) s += P[4 * i + k] * L[4 * k + j];
      M.push(j === 3 ? s + P[4 * i + 3] : s);
    }
    // 藏、锁、锁定选择、在哪一层各是一个 property（2026-12-02）；每个都是只有一个值的 property = { value: … }（2026-12-04 夜）
    const one = (name: string): V => { const x = prop(name); return dict(x) ? x.value : undefined; };
    const layer = one("layer");
    const selfHidden = one("hidden") === true, selfLocked = one("locked") === true, selfSelectLocked = one("select_locked") === true;
    const lay = dict(layer) && Object.keys(layer).length === 1 && typeof layer.ref === "string" ? layer.ref : null;
    if (a && own(a, "transform") || (ov && own(ov, "transform"))) saw("walk: a transform");
    if (selfHidden) saw("walk: hidden"); if (selfLocked) saw("walk: locked"); if (lay) saw("walk: layer");
    const o: NaiveObject = {
      depth, owner, part: item ? item.guid : null, asset, matrix: M,
      hidden: (up?.hidden ?? false) || selfHidden, locked: (up?.locked ?? false) || selfLocked, selectLocked: (up?.selectLocked ?? false) || selfSelectLocked, layer: lay ?? up?.layer ?? null,
      missing: !a, looped: above.includes(asset), path,
    };
    if (o.missing) saw("walk: missing"); if (o.looped) saw("walk: looped"); if (depth > 0) saw("walk: a part");
    out.push(o);
    const ans = answer(o);
    if (ans === "stop") { stopped = true; return; }
    if (ans !== "descend" || !a) return;
    const kids = naiveParts(r, asset);
    if (kids === "unreadable") return;
    for (const it of kids) { visit(depth + 1, asset, it, it.asset.ref, M, o, [...above, asset], [...path, it.guid]); if (stopped) return; }
  };
  visit(0, null, null, root, null, null, [], []);
  return out;
}

/** 四样各比一次（照 r 挑）。对不上 = 交回说明（哪一样、哪个输入、两边各是什么）；都对 = null。 */
export function explainCheck(rd: AssetReader, roots: readonly string[], r: () => number): string | null {
  const all = [...rd.guids()];
  if (!all.length) return null;
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  // ① 引用
  { const g = pick(all), doc = rd.find(g, []), got: string[] = []; eachRefIn(doc as never, (t) => got.push(t));
    const want = naiveRefs(doc);
    if (J([...got].sort()) !== J([...want].sort())) return `eachRefIn(${g}) = ${J(got)}, the naive count = ${J(want)}`;
    if (want.length) saw("refs: some"); }
  // ② 部件（东西不在的也挑：交回空的）
  { const g = r() < 0.9 ? pick(all) : "00000000-0000-4000-8000-0000000000ff", a = partsOf(rd, g), b = naiveParts(rd, g);
    if (J(a) !== J(b)) return `partsOf(${g}) = ${J(a)}, the naive read = ${J(b)}`;
    saw(b === "unreadable" ? "parts: unreadable" : b.length ? "parts: some" : "parts: none"); }
  // ③ 盖过之后的值：挑一个主人、它的一个部件（认不出的主人照它 JSON 里写的 guid 挑）、一个名字（盖了的、东西自己有的、都没有的）
  { const ownr = pick(all), doc = rd.find(ownr, []), raw = dict(doc) && Array.isArray(doc.parts) ? doc.parts.filter(dict) : [];
    if (raw.length) {
      const it = pick(raw), part = typeof it.guid === "string" ? it.guid : "", asset = dict(it.asset) && typeof it.asset.ref === "string" ? it.asset.ref : pick(all);
      const names = new Set<string>(["name", "parts", "nothing-here"]);
      if (dict(it.override)) for (const k of Object.keys(it.override)) names.add(k);
      const ad = rd.find(asset, []); if (dict(ad)) for (const k of Object.keys(ad)) names.add(k);
      const name = pick([...names]);
      const a = effectiveProperty(rd, ownr, part, asset, name), b = naiveEffective(rd, ownr, part, asset, name);
      if (J(a) !== J(b)) return `effectiveProperty(${ownr}, ${part}, ${asset}, ${name}) = ${J(a)}, the naive value = ${J(b)}`;
      const ps = naiveParts(rd, ownr);
      if (ps === "unreadable") saw("effective: owner unreadable");
      else { const f = ps.find((p) => p.guid === part); saw(f?.override && own(f.override, name) ? "effective: overridden" : "effective: not overridden"); }
    }
    const a = effectiveProperty(rd, null, null, ownr, "name"), b = naiveEffective(rd, null, null, ownr, "name");
    if (J(a) !== J(b)) return `effectiveProperty(root ${ownr}, name) = ${J(a)}, the naive value = ${J(b)}`; }
  // ④ 展开：挑一个根；转圈的不往下（不然走不完），多过 2000 个物体全停
  { const root = r() < 0.5 ? pick(roots) : pick(all);
    const policy = (o: { looped: boolean }, n: number): "descend" | "skip" | "stop" => (n > 2000 ? "stop" : o.looped ? "skip" : "descend");
    const got: NaiveObject[] = [];
    walk(rd, root, (o: ExpandedObject) => {
      got.push({ depth: o.depth, owner: o.owner, part: o.part, asset: o.asset, matrix: [...o.matrix], hidden: o.hidden, locked: o.locked, selectLocked: o.selectLocked, layer: o.layer, missing: o.missing, looped: o.looped, path: o.path() });
      return policy(o, got.length);
    });
    let n = 0;
    const want = naiveWalk(rd, root, (o) => policy(o, ++n));
    if (got.length !== want.length) return `walk(${root}) gave ${got.length} objects, the naive walk ${want.length}`;
    for (let i = 0; i < got.length; i++) {
      const x = got[i], y = want[i];
      for (const k of ["depth", "owner", "part", "asset", "hidden", "locked", "selectLocked", "layer", "missing", "looped", "path"] as const)
        if (J(x[k]) !== J(y[k])) return `walk(${root}) object ${i}: ${k} = ${J(x[k])}, the naive walk ${J(y[k])}`;
      for (let j = 0; j < 12; j++) if (Math.abs(x.matrix[j] - y.matrix[j]) > 1e-12 * (1 + Math.abs(y.matrix[j]))) return `walk(${root}) object ${i}: matrix ${J(x.matrix)}, the naive walk ${J(y.matrix)}`;
    } }
  return null;
}
