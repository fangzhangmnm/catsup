// src/derived-data/snap-world/live.ts —— 吸附的世界在一次问里的世界坐标（现乘，问完就扔）：吸附的世界的读法，吸附和拾取都用。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十六刀；原来是 src/systems/snap/world.ts 的后一半）。
// 2026-11-29 edited by Claude Fable 5.2（上岸表第 79 件）：跟着吸附的世界搬进派生数据的目录，内容一字没改。这里不留任何东西：纯函数。
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import type { SnapTarget } from "../snap-target/index.ts";
import type { SnapWorld } from "./index.ts";

// ---------- 一次问里的世界坐标（现乘，问完就扔；同一样东西一次问里只算一遍）----------
/** 一份摆放在这一次问里的世界坐标：点一次乘好；面的平面、屏幕上的位置、手里的东西要用时才算，算过的这一次问里不再算。 */
export interface LivePart {
  /** 是这一份世界里的第几份（路径、锁、档问 world 的第 k 份）。 */
  readonly k: number;
  readonly shape: SnapTarget;
  /** 点的世界坐标，米，xyz（和 shape.points 同下标）。 */
  readonly wp: Float64Array;
  /** 第 i 个点（新对象）。 */
  pt(i: number): Pt3;
  /** 第 f 张面在世界里的平面：n 单位、n·p = d（法向照摆放的矩阵变过去，镜像的摆放翻回来）。 */
  plane(f: number): { readonly n: Pt3; readonly d: number; readonly point?: Pt3 };
  /** 第 i 个点在屏幕上（pf.project）；投不上（VR 帧没有 project、在眼睛后面）= null。 */
  screen(i: number): { x: number; y: number } | null;
  /** screen(i) 靠不靠得住（沿那一点的射线回去正好经过这一点、在眼睛前面；判法同屏幕索引 onRay）。liveOf 没给判法 = 一律 true。
   *  帧的 project 不交 null、离眼睛比近平面还近的点会被按近平面的深度投（夹过）：屏幕上的位置不对，按屏幕框筛的地方要把它当成哪都可能（大刀第三十七刀）。 */
  exact(i: number): boolean;
  /** 给了屏幕索引：这一次问指针附近的候选下标（超集，照下标从小到大）；没给 = null（全扫）。 */
  readonly near: NearPart | null;
}
/** 一份摆放在指针附近的候选（src/derived-data/screen-index 交出来的超集；调用的人照旧做精确的判定）。 */
export interface NearPart { readonly points: Int32Array; readonly segments: Int32Array; readonly tris: Int32Array; readonly faces: Int32Array }
/** 屏幕索引替这一次问备好的：每份摆放的世界坐标、屏幕坐标（和 livePart 现算的同一套算术）+ 指针附近的候选。 */
export interface Prepared { readonly wp: Float64Array; readonly scr: Float64Array; readonly near: NearPart }
export interface Live { readonly world: SnapWorld; readonly parts: readonly LivePart[]; /** 帧有没有 project（VR 帧没有）。 */ readonly projected: boolean }

/** prepared = 屏幕索引备好的那一份（同世界的先后，第 k 份对第 k 个）；不给 = 全部现算、全扫。
 *  only = 只要这几份（世界里的下标，照给的先后）；不给 = 全部。矩阵一次成批读（一次问里只问一次表）。 */
export function liveOf(world: SnapWorld, project?: (p: Pt3) => { x: number; y: number } | null, prepared?: readonly Prepared[] | null,
  exact?: (p: Pt3, q: { x: number; y: number }) => boolean, only?: readonly number[]): Live {
  const M = new Float64Array(12 * world.count);
  world.matricesInto(M);
  const ks = only ?? Array.from({ length: world.count }, (_, k) => k);
  return { world, parts: ks.map((k) => livePart(k, world.shape(k), M.subarray(12 * k, 12 * k + 12), project, prepared?.[k], exact)), projected: project !== undefined };
}

/** 一份摆放的点变到世界（米，xyz）：样子 × 这一份的矩阵（3×4 行优先）。livePart 和屏幕索引都用这一个：两边的数一位不差。 */
export function worldPoints(s: SnapTarget, m: ArrayLike<number>): Float64Array {
  const n = s.points.count, lp = s.points.position, wp = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) {
    const x = lp[3 * i], y = lp[3 * i + 1], z = lp[3 * i + 2];
    wp[3 * i] = m[0] * x + m[1] * y + m[2] * z + m[3];
    wp[3 * i + 1] = m[4] * x + m[5] * y + m[6] * z + m[7];
    wp[3 * i + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
  }
  return wp;
}

function livePart(k: number, s: SnapTarget, m: Float64Array, project?: (p: Pt3) => { x: number; y: number } | null, prep?: Prepared, exact?: (p: Pt3, q: { x: number; y: number }) => boolean): LivePart {
  const n = s.points.count, wp = prep ? prep.wp : worldPoints(s, m);
  // 法向的变法：A 的伴随（各列的叉积）× n，行列式是负的（镜像）就翻回来；平移不影响法向
  const a0 = { x: m[0], y: m[4], z: m[8] }, a1 = { x: m[1], y: m[5], z: m[9] }, a2 = { x: m[2], y: m[6], z: m[10] };
  const c0 = cr(a1, a2), c1 = cr(a2, a0), c2 = cr(a0, a1), sg = a0.x * c0.x + a0.y * c0.y + a0.z * c0.z < 0 ? -1 : 1;
  let planes: Float64Array | null = null, scr: Float64Array | null = prep ? prep.scr : null, ex: Uint8Array | null = null;
  let origins: Float64Array | null = null;
  const self: LivePart = {
    k, shape: s, wp, near: prep ? prep.near : null,
    pt: (i) => ({ x: wp[3 * i], y: wp[3 * i + 1], z: wp[3 * i + 2] }),
    plane(f) {
      planes ??= new Float64Array(4 * s.faces.count).fill(NaN);
      if (Number.isNaN(planes[4 * f])) {
        const P = s.faces.plane, nx = P[4 * f], ny = P[4 * f + 1], nz = P[4 * f + 2], d = P[4 * f + 3];
        let wx = sg * (nx * c0.x + ny * c1.x + nz * c2.x), wy = sg * (nx * c0.y + ny * c1.y + nz * c2.y), wz = sg * (nx * c0.z + ny * c1.z + nz * c2.z);
        const l = hypot(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l;
        const from = s.faces.planeOrigin, at = 3 * f;
        const px = from?.[at] ?? nx * d, py = from?.[at + 1] ?? ny * d, pz = from?.[at + 2] ?? nz * d;
        const qx = m[0] * px + m[1] * py + m[2] * pz + m[3], qy = m[4] * px + m[5] * py + m[6] * pz + m[7], qz = m[8] * px + m[9] * py + m[10] * pz + m[11];
        if (from) {
          origins ??= new Float64Array(3 * s.faces.count);
          origins[at] = qx; origins[at + 1] = qy; origins[at + 2] = qz;
        }
        planes[4 * f] = wx; planes[4 * f + 1] = wy; planes[4 * f + 2] = wz; planes[4 * f + 3] = wx * qx + wy * qy + wz * qz;
      }
      return { n: { x: planes[4 * f], y: planes[4 * f + 1], z: planes[4 * f + 2] }, d: planes[4 * f + 3],
        ...(origins ? { point: { x: origins[3 * f], y: origins[3 * f + 1], z: origins[3 * f + 2] } } : {}) };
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
