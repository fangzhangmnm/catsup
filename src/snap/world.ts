// src/snap/world.ts —— 把场景里看得见的每一份摆放排成一份（大刀第三十六刀）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 能吸的样子是本地坐标；摆放带着世界矩阵，要世界坐标的时候现乘（这里不乘）。现算、不留。
// 走法 = walk（lib/expansion，同显示、拾取）：藏着的、指着不在的不进，也不往下走。同一样东西摆了几份，样子只切一次、几份摆放共用。
// 层级档（老的 #30，user 2026-10-24「4听你的」「同组优先就是捕获半径之类的？」）：
//   0 = 现在在的这一层自己的几何（路径 == active_path）；1 = 近亲（父母 / 直接的孩子 / 兄弟）；2 = 别的。
//   意思同老的 WorldView.tierOf（0 自己 / 1 父母·孩子·父母的孩子 / 2 其他），按路径算。
// 上下文的帧：根上 = 世界帧（新的线里还没有绘图轴）；进了一层 = 那一层的世界矩阵的原点和三根轴（单位化）。
import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import { walk, type Answer, type InstanceId, type InstancedObjects } from "../../lib/expansion/index.ts";
import { drawn } from "../workpiece-view/drawn.ts";
import type { Pt3 } from "../../lib/exact-math/vec3.ts";
import type { SnapShape } from "./shape.ts";

export interface SnapPart { /** 这一份是表里的哪一行（只在内存里；拾取交出去的是 path）。 */ readonly instance: InstanceId; readonly path: readonly string[]; readonly shape: SnapShape; readonly matrix: Float64Array /* 3×4 行优先 */; readonly tier: 0 | 1 | 2;
  /** 这一份一路传下来是不是锁着（拾取交出去；吸附不看）。 */ readonly locked: boolean }
export interface SnapWorld { readonly parts: readonly SnapPart[]; readonly frame: { readonly origin: Pt3; readonly x: Pt3; readonly y: Pt3; readonly z: Pt3 } }

const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const startsWith = (p: readonly string[], head: readonly string[]): boolean => p.length >= head.length && head.every((x, i) => x === p[i]);

export function tierOf(path: readonly string[], active: readonly string[]): 0 | 1 | 2 {
  if (same(path, active)) return 0;
  const n = active.length;
  if (n > 0 && same(path, active.slice(0, n - 1))) return 1;                                  // 父母
  if (path.length === n + 1 && startsWith(path, active)) return 1;                            // 直接的孩子
  if (n > 0 && path.length === n && startsWith(path, active.slice(0, n - 1))) return 1;        // 兄弟（父母的孩子）
  return 2;
}

const WORLD = { origin: { x: 0, y: 0, z: 0 }, x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } };
const unit = (x: number, y: number, z: number): Pt3 => { const l = Math.hypot(x, y, z) || 1; return { x: x / l, y: y / l, z: z / l }; };

/** shapeOf = 取一样东西的样子（src/snap/cache.ts 给留着的那一份或现切的那一份；大刀第四十七刀：怎么切归登记它的模块，这里不认识，必须给）。
 *  第五十二刀第 3 步：读实例化物体的表（深度优先、孩子照部件的先后，同 walk 的先后）。画不画问 drawn（吸附不看层的眼睛：传「都开着」，行为同以前）。 */
export function snapWorldOf(t: InstancedObjects, activePath: readonly string[], shapeOf: (asset: Guid) => SnapShape | null): SnapWorld {
  const parts: SnapPart[] = [];
  const shapes = new Map<Guid, SnapShape | null>();
  const active = activePath.length > 0 ? t.instance(activePath) : undefined;
  let frame: SnapWorld["frame"] = WORLD;
  const eyes = (): boolean => true;
  const visit = (id: InstanceId): void => {
    if (!drawn(t, id, eyes)) return;   // 藏着的一路传下来：整枝都不画
    const m = t.matrix(id), asset = t.asset(id);
    if (id === active) frame = { origin: { x: m[3], y: m[7], z: m[11] }, x: unit(m[0], m[4], m[8]), y: unit(m[1], m[5], m[9]), z: unit(m[2], m[6], m[10]) };
    let s = shapes.get(asset);
    if (s === undefined) shapes.set(asset, (s = shapeOf(asset)));
    if (s) { const path = t.path(id); parts.push({ instance: id, path, shape: s, matrix: m, tier: tierOf(path, activePath), locked: t.locked(id) }); }
    for (const c of t.children(id)) visit(c);   // 绕回来的那一行下面本来就没有（表的规矩）
  };
  visit(t.root);
  return { parts, frame };
}

/** 从头走一遍的那一份（名单的 scratch 用：从真相从头算，不读别的表）。意思同 snapWorldOf；instance 一律给 -1（从头走的没有表里的行）。 */
export function snapWorldFromScratch(reader: AssetReader, root: Guid, activePath: readonly string[], shapeOf: (asset: Guid) => SnapShape | null): SnapWorld {
  const parts: SnapPart[] = [];
  const shapes = new Map<Guid, SnapShape | null>();
  const cut = shapeOf;
  let frame: SnapWorld["frame"] = WORLD;
  walk(reader, root, (o): Answer => {
    if (o.hidden || o.missing) return "skip";
    const path = o.path();
    if (activePath.length > 0 && same(path, activePath)) {
      const m = o.matrix;
      frame = { origin: { x: m[3], y: m[7], z: m[11] }, x: unit(m[0], m[4], m[8]), y: unit(m[1], m[5], m[9]), z: unit(m[2], m[6], m[10]) };
    }
    let s = shapes.get(o.asset);
    if (s === undefined) shapes.set(o.asset, (s = cut(o.asset)));
    if (s) parts.push({ instance: -1 as InstanceId, path, shape: s, matrix: Float64Array.from(o.matrix), tier: tierOf(path, activePath), locked: o.locked });
    return o.looped ? "skip" : "descend";   // 绕回自己的：这一份照摆、不往下走（同拾取 / 显示）
  });
  return { parts, frame };
}

// ---------- 一次问里的世界坐标（现乘，问完就扔；同一样东西一次问里只算一遍）----------
/** 一份摆放在这一次问里的世界坐标：点一次乘好；面的平面、屏幕上的位置、手里的东西要用时才算，算过的这一次问里不再算。 */
export interface LivePart {
  readonly part: SnapPart;
  readonly shape: SnapShape;
  /** 点的世界坐标，米，xyz（和 shape.points 同下标）。 */
  readonly wp: Float64Array;
  /** 第 i 个点（新对象）。 */
  pt(i: number): Pt3;
  /** 第 f 张面在世界里的平面：n 单位、n·p = d（法向照摆放的矩阵变过去，镜像的摆放翻回来）。 */
  plane(f: number): { readonly n: Pt3; readonly d: number };
  /** 第 i 个点在屏幕上（pf.project）；投不上（VR 帧没有 project、在眼睛后面）= null。 */
  screen(i: number): { x: number; y: number } | null;
  /** screen(i) 靠不靠得住（沿那一点的射线回去正好经过这一点、在眼睛前面；判法同屏幕索引 onRay）。liveOf 没给判法 = 一律 true。
   *  帧的 project 不交 null、离眼睛比近平面还近的点会被按近平面的深度投（夹过）：屏幕上的位置不对，按屏幕框筛的地方要把它当成哪都可能（大刀第三十七刀）。 */
  exact(i: number): boolean;
  /** 给了屏幕索引：这一次问指针附近的候选下标（超集，照下标从小到大）；没给 = null（全扫）。 */
  readonly near: NearPart | null;
}
/** 一份摆放在指针附近的候选（src/snap/screen-index.ts 交出来的超集；调用的人照旧做精确的判定）。 */
export interface NearPart { readonly points: Int32Array; readonly segments: Int32Array; readonly tris: Int32Array; readonly faces: Int32Array }
/** 屏幕索引替这一次问备好的：每份摆放的世界坐标、屏幕坐标（和 livePart 现算的同一套算术）+ 指针附近的候选。 */
export interface Prepared { readonly wp: Float64Array; readonly scr: Float64Array; readonly near: NearPart }
export interface Live { readonly world: SnapWorld; readonly parts: readonly LivePart[]; /** 帧有没有 project（VR 帧没有）。 */ readonly projected: boolean }

/** prepared = 屏幕索引备好的那一份（同 world.parts 的先后）；不给 = 全部现算、全扫。 */
export function liveOf(world: SnapWorld, project?: (p: Pt3) => { x: number; y: number } | null, prepared?: readonly Prepared[] | null,
  exact?: (p: Pt3, q: { x: number; y: number }) => boolean): Live {
  return { world, parts: world.parts.map((p, k) => livePart(p, project, prepared?.[k], exact)), projected: project !== undefined };
}

/** 一份摆放的点变到世界（米，xyz）。livePart 和屏幕索引都用这一个：两边的数一位不差。 */
export function worldPoints(part: SnapPart): Float64Array {
  const s = part.shape, m = part.matrix, n = s.points.count, lp = s.points.position, wp = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) {
    const x = lp[3 * i], y = lp[3 * i + 1], z = lp[3 * i + 2];
    wp[3 * i] = m[0] * x + m[1] * y + m[2] * z + m[3];
    wp[3 * i + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
    wp[3 * i + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
  }
  return wp;
}

function livePart(part: SnapPart, project?: (p: Pt3) => { x: number; y: number } | null, prep?: Prepared, exact?: (p: Pt3, q: { x: number; y: number }) => boolean): LivePart {
  const s = part.shape, m = part.matrix, n = s.points.count, wp = prep ? prep.wp : worldPoints(part);
  // 法向的变法：A 的伴随（各列的叉积）× n，行列式是负的（镜像）就翻回来；平移不影响法向
  const a0 = { x: m[0], y: m[4], z: m[8] }, a1 = { x: m[1], y: m[5], z: m[9] }, a2 = { x: m[2], y: m[6], z: m[10] };
  const c0 = cr(a1, a2), c1 = cr(a2, a0), c2 = cr(a0, a1), sg = a0.x * c0.x + a0.y * c0.y + a0.z * c0.z < 0 ? -1 : 1;
  let planes: Float64Array | null = null, scr: Float64Array | null = prep ? prep.scr : null, ex: Uint8Array | null = null;
  const self: LivePart = {
    part, shape: s, wp, near: prep ? prep.near : null,
    pt: (i) => ({ x: wp[3 * i], y: wp[3 * i + 1], z: wp[3 * i + 2] }),
    plane(f) {
      planes ??= new Float64Array(4 * s.faces.count).fill(NaN);
      if (Number.isNaN(planes[4 * f])) {
        const P = s.faces.plane, nx = P[4 * f], ny = P[4 * f + 1], nz = P[4 * f + 2], d = P[4 * f + 3];
        let wx = sg * (nx * c0.x + ny * c1.x + nz * c2.x), wy = sg * (nx * c0.y + ny * c1.y + nz * c2.y), wz = sg * (nx * c0.z + ny * c1.z + nz * c2.z);
        const l = Math.hypot(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l;
        const px = nx * d, py = ny * d, pz = nz * d;   // 平面上的一点（本地）
        const qx = m[0] * px + m[1] * py + m[2] * pz + m[3], qy = m[4] * px + m[5] * py + m[6] * pz + m[7], qz = m[8] * px + m[9] * py + m[10] * pz + m[11];
        planes[4 * f] = wx; planes[4 * f + 1] = wy; planes[4 * f + 2] = wz; planes[4 * f + 3] = wx * qx + wy * qy + wz * qz;
      }
      return { n: { x: planes[4 * f], y: planes[4 * f + 1], z: planes[4 * f + 2] }, d: planes[4 * f + 3] };
    },
    screen(i) {
      if (!project) return null;
      scr ??= new Float64Array(2 * n).fill(NaN);
      if (Number.isNaN(scr[2 * i])) {
        const q = project({ x: wp[3 * i], y: wp[3 * i + 1], z: wp[3 * i + 2] });
        if (!q) { scr[2 * i] = Infinity; scr[2 * i + 1] = Infinity; } else { scr[2 * i] = q.x; scr[2 * i + 1] = q.y; }
      }
      return scr[2 * i] === Infinity ? null : { x: scr[2 * i], y: scr[2 * i + 1] };
    },
    exact(i) {
      if (!exact) return true;
      ex ??= new Uint8Array(n);   // 0 = 没判过、1 = 靠得住、2 = 靠不住
      if (ex[i] === 0) { const q = self.screen(i); ex[i] = q && exact(self.pt(i), q) ? 1 : 2; }
      return ex[i] === 1;
    },
  };
  return self;
}
const cr = (a: Pt3, b: Pt3): Pt3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
