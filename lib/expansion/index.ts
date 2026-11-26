// lib/expansion/index.ts —— 走法：从一样东西往下读场景（大刀第十刀第 1 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第三段）；大刀第十刀（2026-11-23，Claude Opus 5.5，Catsup小弟）搬到新的线上：
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十九刀）：部件里那一格 of 改叫 asset（user 1.568）——字段、参数名、注释跟着改。
//   只经 AssetReader 读；部件 = 一样东西的 JSON 最上面的 parts 那张对着 guid 的清单的一项；walk 多一个 into；读摆放只经 placement.ts 那一处。
//   上一代那一版原样留在 src/workpiece-view/previous-walk.ts，只给显示用；大刀第十一刀（显示接到新的线上）删了。
// 它认识：asset（只读）、部件、物体、摆的是谁、盖掉的 property、transform / display / edit 的意思。不认识：一步、通行证、历史、发布、戳、门。
// 物体 = 根；或者（上一级的物体，上一级摆的那个 asset 的一个部件）。深度优先，孩子照部件的先后；每到一个物体问一次来的人。
// 一步开着时照样能走，走到的是那一刻的样子；走的路上不许有人写。walk 自己不留读出来的任何对象（走完就放手）。
// 代价跟着走到的物体数走：矩阵按层放在一条数组里（只在长深时变长），交给来的人的 matrix 和那个物体都是复用的同一份；
//   每到一样东西先查一遍它的 parts 认不认得出（随那张清单的长度）；被 into 挡掉的孩子只花「读它那一项的 asset」和一次问。
import type { AssetDoc, AssetReader, Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { TRANSFORM, composeChild, placementOf, placementValue } from "./placement.ts";
import { isObj, partsIn, type PartItem } from "./parts-read.ts";
export type { PartItem } from "./parts-read.ts";
export { PartGraph, type PartReads, type PartSource, type PlaceEdge } from "./part-graph.ts";
export { PlaceChanges, type PlaceSource, type Settled } from "./place-changes.ts";   // 大刀第二十二刀第 4 节：显示那一段，从部件图搬出来
export { usesAt, type Use, type UseKind, type UseReads } from "./uses.ts";
export { partRules, PART_GUID_UNIQUE, NO_PLACE_LOOP } from "./part-rules.ts";
export { registerPartCommands } from "./part-commands.ts";

/** 一样东西的部件，照先后。这样东西不在 = 空的。读出来的是活的：不许留、不许改。 */
export function partsOf(r: AssetReader, guid: Guid): readonly PartItem[] | "unreadable" { return partsIn((r.find(guid, []) as AssetDoc | undefined)); }

export interface ExpandedObject {
  readonly depth: number;            // 根 = 0
  readonly owner: Guid | null;       // 这个部件住在谁的 parts 里；根 = null
  readonly part: Guid | null;        // 这个部件的 guid；根 = null
  readonly asset: Guid;              // 它摆的是谁；根 = 根自己
  readonly matrix: Float64Array;     // 世界矩阵，12 个双精度，3×4 行优先，最后一列是平移。只在这一次回调里有效
  readonly hidden: boolean;          // 一路传下来：上一级藏着，或者自己藏着
  readonly locked: boolean;          // 一路传下来：上一级锁着，或者自己锁着
  readonly layer: Guid | null;       // 自己有就是自己的，没有跟上一级；都没有 = null
  readonly missing: boolean;         // asset 指着的东西不在
  readonly looped: boolean;          // asset 在它上面这条路上已经出现过
  /** 从根下来的部件 guid；根 = 空的。要的时候才拼。 */
  path(): Guid[];
}
export type Answer = "descend" | "skip" | "stop";   // 往下 / 这一枝不走了 / 全停

/** 一个物体的一个 property：部件盖了用盖的，没盖用它摆的那个 asset 自己的（整个 property 为单位，不往里补）。根：owner、part 给 null。
 *  owner 的 parts 认不出、或者里面没有这个部件 = 当没盖。transform 经 placement.ts 那一处。 */
export function effectiveProperty(r: AssetReader, owner: Guid | null, part: Guid | null, asset: Guid, name: string): Json | undefined {
  let ov: { readonly [name: string]: Json } | undefined;
  if (owner !== null && part !== null) {
    const ps = partsOf(r, owner);
    if (ps !== "unreadable") for (const it of ps) if (it.guid === part) { ov = it.override; break; }
  }
  const own = (r.find(asset, []) as AssetDoc | undefined);
  if (name === TRANSFORM) return placementValue(ov, own?.[TRANSFORM]);
  return ov && Object.prototype.hasOwnProperty.call(ov, name) ? ov[name] : own?.[name];
}
const overridden = (ov: { readonly [name: string]: Json } | undefined, own: { readonly [k: string]: Json } | undefined, name: string): Json | undefined =>
  ov && Object.prototype.hasOwnProperty.call(ov, name) ? ov[name] : own?.[name];

const I34 = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
const hiddenOf = (d: Json | undefined): boolean => isObj(d) && d.hidden === true;
const layerOf = (d: Json | undefined): Guid | null => {
  if (!isObj(d) || !isObj(d.layer)) return null;
  const ks = Object.keys(d.layer);
  return ks.length === 1 && typeof d.layer.ref === "string" ? d.layer.ref : null;
};
const lockedOf = (e: Json | undefined): boolean => isObj(e) && e.locked === true;

class Obj implements ExpandedObject {
  depth = 0; owner: Guid | null = null; part: Guid | null = null; asset = ""; hidden = false; locked = false; layer: Guid | null = null; missing = false; looped = false;
  readonly matrix = new Float64Array(12);
  private readonly _path: () => Guid[];
  constructor(path: () => Guid[]) { this._path = path; }
  path(): Guid[] { return this._path(); }
}

/** 从 root 往下走：深度优先，孩子照部件的先后，每到一个物体问一次 onObject。
 *  into 给了：到一个孩子之前先拿它摆的是谁问 into；答 false = 这个孩子连同它下面都不走，不为它算任何东西，不问 onObject。
 *  没有孩子的三种（答往下也没有）：找不到的；那个 asset 的 parts 认不出的；没有部件的。绕回来的照样问、照样能往下：停不停是来的人的事。 */
export function walk(r: AssetReader, root: Guid, onObject: (o: ExpandedObject) => Answer, opts?: { readonly into?: (asset: Guid) => boolean }): void {
  const into = opts?.into;
  let M = new Float64Array(12 * 8);                     // 第 d 层的世界矩阵在 M[12d..12d+12)
  const R = new Float64Array(9), S = new Float64Array(3), T = new Float64Array(3);
  // 每一层：孩子（那个 asset 的 parts）、走到第几个、这一层物体的旗子
  const kids: (readonly PartItem[] | null)[] = [], at: number[] = [], partAt: Guid[] = [], assetAt: Guid[] = [];
  const hid: boolean[] = [], lock: boolean[] = [], lay: (Guid | null)[] = [];
  const onPath = new Map<Guid, number>();             // 这条路上（祖先）每个 asset 出现几次
  const o = new Obj(() => { const out: Guid[] = []; for (let i = 1; i <= o.depth; i++) out.push(partAt[i]); return out; });

  /** 到一个物体：算好它的量、问来的人；记下它的孩子（往下时）。 */
  const visit = (d: number, item: PartItem | null, asset: Guid): Answer => {
    const a = (r.find(asset, []) as AssetDoc | undefined), ov = item?.override;
    placementOf(ov, a?.[TRANSFORM], R, S, T);
    if (M.length < 12 * (d + 1)) { const n = new Float64Array(M.length * 2); n.set(M); M = n; }
    if (d === 0) composeChild(I34, 0, M, 0, R, 0, S, T, 0);
    else composeChild(M, 12 * (d - 1), M, 12 * d, R, 0, S, T, 0);
    const disp = overridden(ov, a, "display"), edit = overridden(ov, a, "edit");
    const h = (d > 0 && hid[d - 1]) || hiddenOf(disp), l = (d > 0 && lock[d - 1]) || lockedOf(edit);
    const ly = layerOf(disp) ?? (d > 0 ? lay[d - 1] : null);
    hid[d] = h; lock[d] = l; lay[d] = ly; partAt[d] = item ? item.guid : ""; assetAt[d] = asset;
    o.depth = d; o.owner = d > 0 ? assetAt[d - 1] : null; o.part = item ? item.guid : null; o.asset = asset; o.hidden = h; o.locked = l; o.layer = ly;
    o.missing = !a; o.looped = (onPath.get(asset) ?? 0) > 0;
    for (let i = 0; i < 12; i++) o.matrix[i] = M[12 * d + i];
    const ans = onObject(o);
    let ks: readonly PartItem[] | null = null;
    if (ans === "descend" && a) { const p = partsIn(a); if (p !== "unreadable" && p.length) ks = p; }
    kids[d] = ks; at[d] = 0;
    return ans;
  };

  if (visit(0, null, root) === "stop") return;
  if (!kids[0]) return;
  onPath.set(root, 1);
  let d = 0;
  while (d >= 0) {
    const ks = kids[d];
    if (!ks || at[d] >= ks.length) {
      // 这一层走完：退回上一层，这一层的 asset 离开这条路
      const g = assetAt[d], n = onPath.get(g)! - 1; if (n) onPath.set(g, n); else onPath.delete(g);
      d--; continue;
    }
    const item = ks[at[d]++], asset = item.asset.ref;
    if (into && !into(asset)) continue;
    const ans = visit(d + 1, item, asset);
    if (ans === "stop") return;
    if (kids[d + 1]) { onPath.set(asset, (onPath.get(asset) ?? 0) + 1); d++; }
  }
}

/** 直白写法：全往下，绕回来的不往下。对数用，只对有限的树。 */
export function walkAll(r: AssetReader, root: Guid): { path: Guid[]; owner: Guid | null; part: Guid | null; asset: Guid; matrix: number[]; hidden: boolean; locked: boolean; layer: Guid | null; missing: boolean; looped: boolean }[] {
  const out: ReturnType<typeof walkAll> = [];
  walk(r, root, (o) => {
    out.push({ path: o.path(), owner: o.owner, part: o.part, asset: o.asset, matrix: Array.from(o.matrix), hidden: o.hidden, locked: o.locked, layer: o.layer, missing: o.missing, looped: o.looped });
    return o.looped ? "skip" : "descend";
  });
  return out;
}
