// lib/expansion/index.ts —— 展开交出去的是走法，不是整棵树（第四刀施工单第四节）。它自己不存东西。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第三段）
// 物体 = 根；或者（上一级的物体，上一级摆的那个 asset 的一个部件）。深度优先，孩子照部件的先后；每到一个物体问一次来的人。
// 只用工件公开的面（wp.parts、wp.asset），不 import lib/workpiece 里面的文件，不 import src/。一步开着时照样能走，走到的是那一刻的样子。
// 走一遍的代价跟着走到的物体数走：矩阵按层放在一条数组里（只在长深时变长），交给来的人的 matrix 和那个物体都是复用的同一份。
import type { Guid, Json, ReadonlyNumbers, Workpiece } from "../workpiece/index.ts";
import { composeChild, rotation3 } from "./placement.ts";

export interface ExpandedObject {
  readonly depth: number;            // 根 = 0
  readonly part: number;             // 这个物体是部件表的哪一行；根 = -1
  readonly of: Guid;                 // 它摆的是谁；根 = 根自己
  readonly matrix: Float64Array;     // 世界矩阵，12 个数，3×4 行优先，最后一列是平移。只在这一次回调里有效
  readonly hidden: boolean;          // 一路传下来：上一级藏着，或者自己藏着
  readonly locked: boolean;          // 一路传下来：上一级锁着，或者自己锁着
  readonly layer: Guid | null;       // 自己有就是自己的，没有跟上一级；都没有 = null
  readonly missing: boolean;         // of 指着的 GUID 不在工件里
  readonly looped: boolean;          // of 在它上面这条路上已经出现过
  /** 从根下来的部件 GUID；根 = 空的。要的时候才拼。 */
  path(): Guid[];
}
export type Answer = "descend" | "skip" | "stop";   // 往下 / 这一枝不走了 / 全停

const isObj = (v: Json | undefined): v is { [k: string]: Json } => !!v && typeof v === "object" && !Array.isArray(v);
const vec3 = (v: Json | undefined): v is [number, number, number] => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && Number.isFinite(x));

/** 一个物体的一个 property：部件盖了用盖的，没盖用它摆的那个 asset 自己的。part = 部件表的行号，根 = -1；of = 它摆的是谁。
 *  覆盖以整个 property 为单位，不往里面补；认不出不认得出由读的人判断（这里原样交回）。transform：部件的三样在数组里，写了任何一样就是部件盖了，交回 { position?, rotation?, scale? }。 */
export function effectiveProperty(wp: Workpiece, part: number, of: Guid, name: string): Json | undefined {
  if (part >= 0) {
    const P = wp.parts;
    if (name === "transform") {
      const t = partCells(P, part);
      if (t) return t;
    }
    const v = P.override(part, name);
    if (v !== undefined) return v;
  }
  return wp.asset(of)?.property(name);
}

function partCells(P: Workpiece["parts"], r: number): Json | null {
  const hp = P.has("position")[r], hr = P.has("rotation")[r], hs = P.has("scale")[r];
  if (!hp && !hr && !hs) return null;
  const o: { [k: string]: Json } = {};
  const v3 = (c: ReadonlyNumbers): number[] => [c[3 * r], c[3 * r + 1], c[3 * r + 2]];
  if (hp) o.position = v3(P.column("position"));
  if (hr) o.rotation = { axis: v3(P.column("rotation_axis")), angle: P.column("rotation_angle")[r] };
  if (hs) o.scale = v3(P.column("scale"));
  return o;
}

/** 认得出的 transform（定义第 29 条：只有 position / rotation / scale 三个键，各自的样子对）；认不出 = null（当没写：不动）。
 *  lib/workpiece 里有一份同样的读法（parts.ts 的 parseTransform），没有从出口交出来，这里照定义另写一份（施工记录里记着）。 */
function readTransform(v: Json | undefined, R: Float64Array, S: Float64Array, T: Float64Array): void {
  R.fill(0); R[0] = R[4] = R[8] = 1; S.fill(1); T.fill(0);
  if (!isObj(v)) return;
  let ok = true;
  for (const [k, x] of Object.entries(v)) {
    if (k === "position" || k === "scale") { if (!vec3(x)) ok = false; }
    else if (k === "rotation") { if (!isObj(x) || Object.keys(x).length !== 2 || !vec3(x.axis) || typeof x.angle !== "number" || !Number.isFinite(x.angle)) ok = false; }
    else ok = false;
  }
  if (!ok) return;
  const p = v.position as number[] | undefined, s = v.scale as number[] | undefined, ro = v.rotation as { axis: number[]; angle: number } | undefined;
  if (p) { T[0] = p[0]; T[1] = p[1]; T[2] = p[2]; }
  if (s) { S[0] = s[0]; S[1] = s[1]; S[2] = s[2]; }
  if (ro) rotation3(ro.axis[0], ro.axis[1], ro.axis[2], ro.angle, R, 0);
}

/** 部件的 transform 直接读数组（规则和 effectiveProperty 同一条，不经 JSON）。部件没盖：用它摆的那个 asset 自己的。 */
function partTransform(wp: Workpiece, r: number, own: Json | undefined, R: Float64Array, S: Float64Array, T: Float64Array): void {
  const P = wp.parts;
  const hp = P.has("position")[r], hr = P.has("rotation")[r], hs = P.has("scale")[r];
  if (hp || hr || hs) {
    R.fill(0); R[0] = R[4] = R[8] = 1; S.fill(1); T.fill(0);
    if (hp) { const c = P.column("position"); T[0] = c[3 * r]; T[1] = c[3 * r + 1]; T[2] = c[3 * r + 2]; }
    if (hs) { const c = P.column("scale"); S[0] = c[3 * r]; S[1] = c[3 * r + 1]; S[2] = c[3 * r + 2]; }
    if (hr) { const a = P.column("rotation_axis"); rotation3(a[3 * r], a[3 * r + 1], a[3 * r + 2], P.column("rotation_angle")[r], R, 0); }
    return;
  }
  const ov = P.override(r, "transform");
  readTransform(ov !== undefined ? ov : own, R, S, T);
}

const I34 = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
const hiddenOf = (d: Json | undefined): boolean => isObj(d) && d.hidden === true;
const layerOf = (d: Json | undefined): Guid | null => {
  if (!isObj(d) || !isObj(d.layer)) return null;
  const ks = Object.keys(d.layer);
  return ks.length === 1 && typeof d.layer.ref === "string" ? d.layer.ref : null;
};
const lockedOf = (e: Json | undefined): boolean => isObj(e) && e.locked === true;

class Obj implements ExpandedObject {
  depth = 0; part = -1; of = ""; hidden = false; locked = false; layer: Guid | null = null; missing = false; looped = false;
  readonly matrix = new Float64Array(12);
  private readonly _path: () => Guid[];
  constructor(path: () => Guid[]) { this._path = path; }
  path(): Guid[] { return this._path(); }
}

/** 从 root 往下走：深度优先，孩子照部件的先后。每到一个物体问一次来的人。
 *  没有孩子的三种（答往下也没有）：找不到的；那个 asset 的 parts 认不出的；没有部件的。绕回来的照样问、照样能往下：停不停是来的人的事。 */
export function walk(wp: Workpiece, root: Guid, onObject: (o: ExpandedObject) => Answer): void {
  const P = wp.parts;
  let M = new Float64Array(12 * 8);                     // 第 d 层的世界矩阵在 M[12d..12d+12)
  const R = new Float64Array(9), S = new Float64Array(3), T = new Float64Array(3);
  // 每一层：孩子的行、走到第几个、这一层物体的旗子
  const kids: (ReadonlyNumbers | null)[] = [], at: number[] = [], partAt: number[] = [], ofAt: Guid[] = [];
  const hid: boolean[] = [], lock: boolean[] = [], lay: (Guid | null)[] = [];
  const onPath = new Map<Guid, number>();             // 这条路上（祖先）每个 of 出现几次
  const o = new Obj(() => { const out: Guid[] = []; for (let i = 1; i <= o.depth; i++) out.push(P.guid(partAt[i])); return out; });

  /** 到一个物体：算好它的量、问来的人；返回来的人的回答，和它的孩子（往下时）。 */
  const visit = (d: number, part: number, of: Guid): Answer => {
    const a = wp.asset(of);
    const own = a?.property("transform");
    if (d === 0) readTransform(own, R, S, T); else partTransform(wp, part, own, R, S, T);
    if (M.length < 12 * (d + 1)) { const n = new Float64Array(M.length * 2); n.set(M); M = n; }
    if (d === 0) composeChild(I34, 0, M, 0, R, 0, S, T, 0);
    else composeChild(M, 12 * (d - 1), M, 12 * d, R, 0, S, T, 0);
    const disp = effectiveProperty(wp, part, of, "display"), edit = effectiveProperty(wp, part, of, "edit");
    const h = (d > 0 && hid[d - 1]) || hiddenOf(disp), l = (d > 0 && lock[d - 1]) || lockedOf(edit);
    const ly = layerOf(disp) ?? (d > 0 ? lay[d - 1] : null);
    hid[d] = h; lock[d] = l; lay[d] = ly; partAt[d] = part; ofAt[d] = of;
    o.depth = d; o.part = part; o.of = of; o.hidden = h; o.locked = l; o.layer = ly;
    o.missing = !a; o.looped = (onPath.get(of) ?? 0) > 0;
    for (let i = 0; i < 12; i++) o.matrix[i] = M[12 * d + i];
    const ans = onObject(o);
    kids[d] = ans === "descend" && a && a.parts !== "unreadable" && a.parts.length ? a.parts : null;
    at[d] = 0;
    return ans;
  };

  if (visit(0, -1, root) === "stop") return;
  if (!kids[0]) return;
  onPath.set(root, 1);
  let d = 0;
  while (d >= 0) {
    const ks = kids[d];
    if (!ks || at[d] >= ks.length) {
      // 这一层走完：退回上一层，这一层的 of 离开这条路
      const g = ofAt[d], n = onPath.get(g)! - 1; if (n) onPath.set(g, n); else onPath.delete(g);
      d--; continue;
    }
    const r = ks[at[d]++];
    const ans = visit(d + 1, r, P.of(r));
    if (ans === "stop") return;
    if (kids[d + 1]) { onPath.set(ofAt[d + 1], (onPath.get(ofAt[d + 1]) ?? 0) + 1); d++; }
  }
}

/** 直白写法：全往下，绕回来的不往下。对数用，只对有限的树。 */
export function walkAll(wp: Workpiece, root: Guid): { path: Guid[]; part: number; of: Guid; matrix: number[]; hidden: boolean; locked: boolean; layer: Guid | null; missing: boolean; looped: boolean }[] {
  const out: ReturnType<typeof walkAll> = [];
  walk(wp, root, (o) => {
    out.push({ path: o.path(), part: o.part, of: o.of, matrix: Array.from(o.matrix), hidden: o.hidden, locked: o.locked, layer: o.layer, missing: o.missing, looped: o.looped });
    return o.looped ? "skip" : "descend";
  });
  return out;
}
