// 视线查询原型：三种包围盒树。Claude Opus 5.6 · 2026-12-21
//   aabb = 顺着世界轴的盒子；obb = 顺着局部方向的盒子；ends = 每个节点两个顺着世界轴的盒子（起点的、终点的），盖住的是它们的凸包。
// 三种树的区别只有两样：节点里存什么（怎么建）、cone / line 两个节点测试。走树在 search.ts，三种共用。
//
// 节点测试都是保守的：对任意单位向量 n，g(p) = n·(a, b) − ρw 是仿射函数，在（缩到 ρ 倍的）圈里 g ≤ 0；g 在节点的体上最小值 > 0 = 整个不相交。
// n 只决定剔得干不干净，不影响对不对：取「节点的芯线段在屏幕上离光标最近的那一点」的方向。
import type { V3 } from "./model.ts";
import { NEAR, SLACK } from "./view.ts";

export type Kind = "aabb" | "obb" | "ends";
/** 一批要装进树的东西：每样 = 几个顶点（vert[start[i] .. start[i+1])），再给两个方向（最长的方向、面的法向，obb 用）。 */
export interface Items { readonly n: number; readonly P: Float64Array; readonly start: Int32Array; readonly vert: Int32Array; readonly d1: Float64Array; readonly d2: Float64Array }
export interface BuildOptions { readonly leaf: number; /** 盒子的面积照「每一维加这么多米」算：查询不是一条线，光标圈在 3.5 米远处半径约 10 厘米。 */ readonly pad: number }

const BINS = 16, TRAVERSE = 1.2;
/** cone 的附带结果：o[0] = 离光标距离的下界，o[1] = 芯离光标多远，o[2] = 屏幕上的半径（上界）；单位 = 圈半径。o[4]、o[5] = 选中的方向。 */
export abstract class Tree {
  abstract readonly kind: Kind; abstract readonly stride: number;
  data: Float32Array = new Float32Array(0); left = new Int32Array(0); first = new Int32Array(0); count = new Int32Array(0); order = new Int32Array(0);
  size = 0; q = new Float64Array(14); readonly o = new Float64Array(6);
  /** 0 = 不相交，1 = 可能相交，2 = 整个在（ρ 倍的）圈里。want = 要不要附带结果。 */
  abstract cone(i: number, rho: number, want: boolean): number;
  /** 中心线（near 之后）可能碰到，或者节点跨着近平面、又可能碰到圈。 */
  abstract line(i: number): boolean;
  get bytes(): number { return this.data.byteLength + this.left.byteLength + this.first.byteLength + this.count.byteLength + this.order.byteLength; }
}

/** 芯线段（两头的 a, b, w）在屏幕上离原点最近的那一点的方向 → o[4], o[5]；那一点离原点多远 → o[1]。 */
function aim(a0: number, b0: number, w0: number, a1: number, b1: number, w1: number, near: number, o: Float64Array): void {
  const lo = near > 0 ? near : 1e-9;
  if (w0 < lo) { if (w1 <= lo) { a0 = a1; b0 = b1; w0 = w1 = lo; } else { const t = (lo - w0) / (w1 - w0); a0 += t * (a1 - a0); b0 += t * (b1 - b0); w0 = lo; } }
  else if (w1 < lo) { const t = (lo - w1) / (w0 - w1); a1 += t * (a0 - a1); b1 += t * (b0 - b1); w1 = lo; }
  const x0 = a0 / w0, y0 = b0 / w0, x1 = a1 / w1, y1 = b1 / w1, dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy, s = -(x0 * dx + y0 * dy);
  let x = x0, y = y0;
  if (s >= l2) { x = x1; y = y1; } else if (s > 0) { const c = (x0 * dy - y0 * dx) / l2; x = c * dy; y = -c * dx; }
  const l = Math.sqrt(x * x + y * y); o[1] = l;
  if (l > 1e-12) { o[4] = x / l; o[5] = y / l; } else if (l2 > 0) { const k = 1 / Math.sqrt(l2); o[4] = -dy * k; o[5] = dx * k; } else { o[4] = 1; o[5] = 0; }
}

export class AabbTree extends Tree {
  readonly kind = "aabb"; readonly stride = 6;
  cone(i: number, rho: number, want: boolean): number {
    const B = this.data, k = 6 * i, q = this.q, o = this.o, near = q[NEAR];
    const x = B[k], y = B[k + 1], z = B[k + 2], hx = B[k + 3], hy = B[k + 4], hz = B[k + 5];
    const wx = q[8], wy = q[9], wz = q[10], w = wx * x + wy * y + wz * z + q[11], ew = Math.abs(wx) * hx + Math.abs(wy) * hy + Math.abs(wz) * hz;
    if (w + ew < near) return 0;
    const ax = q[0], ay = q[1], az = q[2], bx = q[4], by = q[5], bz = q[6], a = ax * x + ay * y + az * z + q[3], b = bx * x + by * y + bz * z + q[7];
    if (hx >= hy && hx >= hz) aim(a - ax * hx, b - bx * hx, w - wx * hx, a + ax * hx, b + bx * hx, w + wx * hx, near, o);
    else if (hy >= hz) aim(a - ay * hy, b - by * hy, w - wy * hy, a + ay * hy, b + by * hy, w + wy * hy, near, o);
    else aim(a - az * hz, b - bz * hz, w - wz * hz, a + az * hz, b + bz * hz, w + wz * hz, near, o);
    const nx = o[4], ny = o[5], gx = nx * ax + ny * bx, gy = nx * ay + ny * by, gz = nx * az + ny * bz, c = nx * a + ny * b;
    if (c - rho * w - (Math.abs(gx - rho * wx) * hx + Math.abs(gy - rho * wy) * hy + Math.abs(gz - rho * wz) * hz) > q[SLACK]) return 0;
    const ea = Math.abs(ax) * hx + Math.abs(ay) * hy + Math.abs(az) * hz, eb = Math.abs(bx) * hx + Math.abs(by) * hy + Math.abs(bz) * hz, e = Math.sqrt(ea * ea + eb * eb), ab = Math.sqrt(a * a + b * b), lo = w - ew;
    if (want) { const g = c - (Math.abs(gx) * hx + Math.abs(gy) * hy + Math.abs(gz) * hz); o[0] = g > 0 ? g / (w + ew) : 0; o[2] = lo >= near && lo > 0 ? (e + (ab / w) * ew) / lo : Infinity; }
    return lo >= near && ab + e <= rho * lo - q[SLACK] ? 2 : 1;
  }
  line(i: number): boolean {
    const B = this.data, k = 6 * i, q = this.q, near = q[NEAR], x = B[k], y = B[k + 1], z = B[k + 2], hx = B[k + 3], hy = B[k + 4], hz = B[k + 5];
    const wx = q[8], wy = q[9], wz = q[10], w = wx * x + wy * y + wz * z + q[11], ew = Math.abs(wx) * hx + Math.abs(wy) * hy + Math.abs(wz) * hz;
    if (w + ew < near) return false;
    if (w - ew < near) return this.cone(i, 1, false) > 0;
    // 沿中心线投影成 (a, b) 平面上的六边形，三条棱的方向各查一次原点在不在两条平行线之间（分离轴，精确）
    const ax = q[0] * hx, ay = q[1] * hy, az = q[2] * hz, bx = q[4] * hx, by = q[5] * hy, bz = q[6] * hz, a = q[0] * x + q[1] * y + q[2] * z + q[3], b = q[4] * x + q[5] * y + q[6] * z + q[7];
    const xy = Math.abs(ax * by - bx * ay), yz = Math.abs(ay * bz - by * az), zx = Math.abs(az * bx - bz * ax);
    return !(Math.abs(ax * b - bx * a) > xy + zx || Math.abs(ay * b - by * a) > xy + yz || Math.abs(az * b - bz * a) > yz + zx);
  }
}
/** 中心 + 三根半轴向量（最长的在前）。 */
export class ObbTree extends Tree {
  readonly kind = "obb"; readonly stride = 12;
  cone(i: number, rho: number, want: boolean): number {
    const B = this.data, k = 12 * i, q = this.q, o = this.o, near = q[NEAR], q8 = q[8], q9 = q[9], q10 = q[10], x = B[k], y = B[k + 1], z = B[k + 2];
    const ux = B[k + 3], uy = B[k + 4], uz = B[k + 5], vx = B[k + 6], vy = B[k + 7], vz = B[k + 8], tx = B[k + 9], ty = B[k + 10], tz = B[k + 11];
    const wx = q8 * ux + q9 * uy + q10 * uz, wy = q8 * vx + q9 * vy + q10 * vz, wz = q8 * tx + q9 * ty + q10 * tz, w = q8 * x + q9 * y + q10 * z + q[11], ew = Math.abs(wx) + Math.abs(wy) + Math.abs(wz);
    if (w + ew < near) return 0;
    const q0 = q[0], q1 = q[1], q2 = q[2], q4 = q[4], q5 = q[5], q6 = q[6], a = q0 * x + q1 * y + q2 * z + q[3], b = q4 * x + q5 * y + q6 * z + q[7];
    const ax = q0 * ux + q1 * uy + q2 * uz, ay = q0 * vx + q1 * vy + q2 * vz, az = q0 * tx + q1 * ty + q2 * tz, bx = q4 * ux + q5 * uy + q6 * uz, by = q4 * vx + q5 * vy + q6 * vz, bz = q4 * tx + q5 * ty + q6 * tz;
    aim(a - ax, b - bx, w - wx, a + ax, b + bx, w + wx, near, o);
    const nx = o[4], ny = o[5], gx = nx * ax + ny * bx, gy = nx * ay + ny * by, gz = nx * az + ny * bz, c = nx * a + ny * b;
    if (c - rho * w - (Math.abs(gx - rho * wx) + Math.abs(gy - rho * wy) + Math.abs(gz - rho * wz)) > q[SLACK]) return 0;
    const ea = Math.abs(ax) + Math.abs(ay) + Math.abs(az), eb = Math.abs(bx) + Math.abs(by) + Math.abs(bz), e = Math.sqrt(ea * ea + eb * eb), ab = Math.sqrt(a * a + b * b), lo = w - ew;
    if (want) { const g = c - (Math.abs(gx) + Math.abs(gy) + Math.abs(gz)); o[0] = g > 0 ? g / (w + ew) : 0; o[2] = lo >= near && lo > 0 ? (e + (ab / w) * ew) / lo : Infinity; }
    return lo >= near && ab + e <= rho * lo - q[SLACK] ? 2 : 1;
  }
  line(i: number): boolean {
    const B = this.data, k = 12 * i, q = this.q, near = q[NEAR], q8 = q[8], q9 = q[9], q10 = q[10], x = B[k], y = B[k + 1], z = B[k + 2];
    const ux = B[k + 3], uy = B[k + 4], uz = B[k + 5], vx = B[k + 6], vy = B[k + 7], vz = B[k + 8], tx = B[k + 9], ty = B[k + 10], tz = B[k + 11];
    const w = q8 * x + q9 * y + q10 * z + q[11], ew = Math.abs(q8 * ux + q9 * uy + q10 * uz) + Math.abs(q8 * vx + q9 * vy + q10 * vz) + Math.abs(q8 * tx + q9 * ty + q10 * tz);
    if (w + ew < near) return false;
    if (w - ew < near) return this.cone(i, 1, false) > 0;
    const q0 = q[0], q1 = q[1], q2 = q[2], q4 = q[4], q5 = q[5], q6 = q[6], a = q0 * x + q1 * y + q2 * z + q[3], b = q4 * x + q5 * y + q6 * z + q[7];
    const ax = q0 * ux + q1 * uy + q2 * uz, ay = q0 * vx + q1 * vy + q2 * vz, az = q0 * tx + q1 * ty + q2 * tz, bx = q4 * ux + q5 * uy + q6 * uz, by = q4 * vx + q5 * vy + q6 * vz, bz = q4 * tx + q5 * ty + q6 * tz;
    const xy = Math.abs(ax * by - bx * ay), yz = Math.abs(ay * bz - by * az), zx = Math.abs(az * bx - bz * ax);
    return !(Math.abs(ax * b - bx * a) > xy + zx || Math.abs(ay * b - by * a) > xy + yz || Math.abs(az * b - bz * a) > yz + zx);
  }
}
/** 两个盒子各是中心 + 半长，盖住的是凸包。 */
export class EndsTree extends Tree {
  readonly kind = "ends"; readonly stride = 12;
  cone(i: number, rho: number, want: boolean): number {
    const B = this.data, k = 12 * i, q = this.q, o = this.o, near = q[NEAR], x = B[k], y = B[k + 1], z = B[k + 2], hx = B[k + 3], hy = B[k + 4], hz = B[k + 5], X = B[k + 6], Y = B[k + 7], Z = B[k + 8], Hx = B[k + 9], Hy = B[k + 10], Hz = B[k + 11];
    const wx = q[8], wy = q[9], wz = q[10], fx = Math.abs(wx), fy = Math.abs(wy), fz = Math.abs(wz), w0 = wx * x + wy * y + wz * z + q[11], w1 = wx * X + wy * Y + wz * Z + q[11], e0 = fx * hx + fy * hy + fz * hz, e1 = fx * Hx + fy * Hy + fz * Hz;
    if (w0 + e0 < near && w1 + e1 < near) return 0;
    const ax = q[0], ay = q[1], az = q[2], bx = q[4], by = q[5], bz = q[6], a0 = ax * x + ay * y + az * z + q[3], b0 = bx * x + by * y + bz * z + q[7], a1 = ax * X + ay * Y + az * Z + q[3], b1 = bx * X + by * Y + bz * Z + q[7];
    aim(a0, b0, w0, a1, b1, w1, near, o);
    const nx = o[4], ny = o[5], gx = nx * ax + ny * bx, gy = nx * ay + ny * by, gz = nx * az + ny * bz, c0 = nx * a0 + ny * b0, c1 = nx * a1 + ny * b1;
    const tx = Math.abs(gx - rho * wx), ty = Math.abs(gy - rho * wy), tz = Math.abs(gz - rho * wz);
    if (c0 - rho * w0 - (tx * hx + ty * hy + tz * hz) > q[SLACK] && c1 - rho * w1 - (tx * Hx + ty * Hy + tz * Hz) > q[SLACK]) return 0;
    const Ax = Math.abs(ax), Ay = Math.abs(ay), Az = Math.abs(az), Bx = Math.abs(bx), By = Math.abs(by), Bz = Math.abs(bz), l0 = w0 - e0, l1 = w1 - e1;
    const p0 = Ax * hx + Ay * hy + Az * hz, r0 = Bx * hx + By * hy + Bz * hz, p1 = Ax * Hx + Ay * Hy + Az * Hz, r1 = Bx * Hx + By * Hy + Bz * Hz, E0 = Math.sqrt(p0 * p0 + r0 * r0), E1 = Math.sqrt(p1 * p1 + r1 * r1), ab0 = Math.sqrt(a0 * a0 + b0 * b0), ab1 = Math.sqrt(a1 * a1 + b1 * b1), front = l0 >= near && l1 >= near && l0 > 0 && l1 > 0;
    if (want) {
      const sx = Math.abs(gx), sy = Math.abs(gy), sz = Math.abs(gz), g0 = c0 - (sx * hx + sy * hy + sz * hz), g1 = c1 - (sx * Hx + sy * Hy + sz * Hz);
      o[0] = g0 > 0 && g1 > 0 ? Math.min(w0 + e0 > 0 ? g0 / (w0 + e0) : Infinity, w1 + e1 > 0 ? g1 / (w1 + e1) : Infinity) : 0;
      if (front) { const dx = a1 / w1 - a0 / w0, dy = b1 / w1 - b0 / w0; o[2] = Math.sqrt(dx * dx + dy * dy) / 2 + Math.max((E0 + (ab0 / w0) * e0) / l0, (E1 + (ab1 / w1) * e1) / l1); } else o[2] = Infinity;
    }
    return front && ab0 + E0 <= rho * l0 - q[SLACK] && ab1 + E1 <= rho * l1 - q[SLACK] ? 2 : 1;
  }
  line(i: number): boolean {
    const B = this.data, k = 12 * i, q = this.q, near = q[NEAR], x = B[k], y = B[k + 1], z = B[k + 2], hx = B[k + 3], hy = B[k + 4], hz = B[k + 5], X = B[k + 6], Y = B[k + 7], Z = B[k + 8], Hx = B[k + 9], Hy = B[k + 10], Hz = B[k + 11];
    const wx = q[8], wy = q[9], wz = q[10], fx = Math.abs(wx), fy = Math.abs(wy), fz = Math.abs(wz), w0 = wx * x + wy * y + wz * z + q[11], w1 = wx * X + wy * Y + wz * Z + q[11], e0 = fx * hx + fy * hy + fz * hz, e1 = fx * Hx + fy * Hy + fz * Hz;
    if (w0 + e0 < near && w1 + e1 < near) return false;
    if (w0 - e0 < near || w1 - e1 < near) return this.cone(i, 1, false) > 0;
    // 凸包投影的边只有四种方向：三根世界轴的投影，和连着两个盒子的那几条（用芯的方向代替，保守）
    const ax = q[0], ay = q[1], az = q[2], bx = q[4], by = q[5], bz = q[6], a0 = ax * x + ay * y + az * z + q[3], b0 = bx * x + by * y + bz * z + q[7], a1 = ax * X + ay * Y + az * Z + q[3], b1 = bx * X + by * Y + bz * Z + q[7];
    const xy = Math.abs(ax * by - bx * ay), yz = Math.abs(ay * bz - by * az), zx = Math.abs(az * bx - bz * ax);
    if (apart(ax * b0 - bx * a0, xy * hy + zx * hz, ax * b1 - bx * a1, xy * Hy + zx * Hz)) return false;
    if (apart(ay * b0 - by * a0, xy * hx + yz * hz, ay * b1 - by * a1, xy * Hx + yz * Hz)) return false;
    if (apart(az * b0 - bz * a0, zx * hx + yz * hy, az * b1 - bz * a1, zx * Hx + yz * Hy)) return false;
    const nx = b0 - b1, ny = a1 - a0, tx = Math.abs(nx * ax + ny * bx), ty = Math.abs(nx * ay + ny * by), tz = Math.abs(nx * az + ny * bz);
    return !apart(nx * a0 + ny * b0, tx * hx + ty * hy + tz * hz, nx * a1 + ny * b1, tx * Hx + ty * Hy + tz * Hz);
  }
}
/** 两段 [c0 ± e0]、[c1 ± e1] 都在 0 的同一侧。 */
const apart = (c0: number, e0: number, c1: number, e1: number): boolean => (c0 > e0 && c1 > e1) || (c0 < -e0 && c1 < -e1);

// —— 建树 ——————————————————————————————————————————————————————————————

/** 半面积。每一维先加 pad。 */
const area = (x: number, y: number, z: number, p: number): number => (x + p) * (y + p) + (y + p) * (z + p) + (z + p) * (x + p);
/** 存成 32 位小数：中心照最近的取，半长往外放到一定盖住。 */
function put(B: Float32Array, k: number, l0: number, l1: number, l2: number, h0: number, h1: number, h2: number): void {
  const l = [l0, l1, l2], h = [h0, h1, h2];
  for (let i = 0; i < 3; i++) { const c = Math.fround((l[i] + h[i]) / 2); B[k + i] = c; B[k + 3 + i] = Math.max(h[i] - c, c - l[i]) * (1 + 3e-7) + 1e-9; }
}
/** 从上往下切：split 填好节点、决定怎么分（把 side 写成 0 / 1，交回左边几个；0 = 做成叶子），这里只管次序和编号。 */
function grow(t: Tree, n: number, leafMax: number, split: (node: number, first: number, count: number, side: Uint8Array) => number): void {
  const cap = Math.max(1, 2 * n), data = new Float32Array(cap * t.stride), left = new Int32Array(cap).fill(-1), first = new Int32Array(cap), count = new Int32Array(cap), order = new Int32Array(n), side = new Uint8Array(n), tmp = new Int32Array(n), stack = [0];
  for (let i = 0; i < n; i++) order[i] = i;
  t.data = data; t.order = order; count[0] = n; let size = 1;
  while (stack.length) {
    const i = stack.pop()!, f = first[i], c = count[i]; t.size = size; let l = split(i, f, c, side);   // t.size = 接下来两个孩子的编号
    if (l === 0 && c <= leafMax) continue;
    if (l === 0 || l === c) { l = c >> 1; for (let j = 0; j < c; j++) side[f + j] = j < l ? 0 : 1; }
    for (let j = f, a = f, b = f + l; j < f + c; j++) tmp[side[j] ? b++ : a++] = order[j];
    order.set(tmp.subarray(f, f + c), f);
    left[i] = size; first[size] = f; count[size] = l; first[size + 1] = f + l; count[size + 1] = c - l; stack.push(size, size + 1); size += 2;
  }
  t.size = size; t.data = data.slice(0, size * t.stride); t.left = left.slice(0, size); t.first = first.slice(0, size); t.count = count.slice(0, size);
}
export function build(kind: Kind, items: Items, o: BuildOptions): Tree { return kind === "aabb" ? buildAabb(items, o) : kind === "obb" ? buildObb(items, o) : buildEnds(items, o); }

function buildAabb(it: Items, o: BuildOptions): Tree {
  const { n, P, start, vert } = it, t = new AabbTree(), lo = new Float64Array(3 * n).fill(Infinity), hi = new Float64Array(3 * n).fill(-Infinity);
  for (let i = 0; i < n; i++) for (let j = start[i]; j < start[i + 1]; j++) for (let k = 0; k < 3; k++) { const x = P[3 * vert[j] + k]; if (x < lo[3 * i + k]) lo[3 * i + k] = x; if (x > hi[3 * i + k]) hi[3 * i + k] = x; }
  const bn = new Int32Array(BINS), bl = new Float64Array(3 * BINS), bh = new Float64Array(3 * BINS), ra = new Float64Array(BINS), rn = new Int32Array(BINS);
  grow(t, n, o.leaf, (node, f, c, side) => {
    const L = [Infinity, Infinity, Infinity], H = [-Infinity, -Infinity, -Infinity], cl = [Infinity, Infinity, Infinity], ch = [-Infinity, -Infinity, -Infinity];
    for (let s = f; s < f + c; s++) { const i = 3 * t.order[s]; for (let k = 0; k < 3; k++) { const a = lo[i + k], b = hi[i + k], m = a + b; if (a < L[k]) L[k] = a; if (b > H[k]) H[k] = b; if (m < cl[k]) cl[k] = m; if (m > ch[k]) ch[k] = m; } }
    put(t.data, 6 * node, L[0], L[1], L[2], H[0], H[1], H[2]);
    if (c === 1) return 0;
    let best = c <= o.leaf ? c : Infinity, ax = -1, cut = 0; const S = area(H[0] - L[0], H[1] - L[1], H[2] - L[2], o.pad);
    for (let k = 0; k < 3; k++) {
      const scale = BINS / (ch[k] - cl[k]); if (!(scale < Infinity)) continue;
      bn.fill(0); bl.fill(Infinity); bh.fill(-Infinity);
      for (let s = f; s < f + c; s++) { const i = 3 * t.order[s], b = Math.min(BINS - 1, Math.floor((lo[i + k] + hi[i + k] - cl[k]) * scale)); bn[b]++; for (let j = 0; j < 3; j++) { if (lo[i + j] < bl[3 * b + j]) bl[3 * b + j] = lo[i + j]; if (hi[i + j] > bh[3 * b + j]) bh[3 * b + j] = hi[i + j]; } }
      const e = sweep(bn, bl, bh, ra, rn, o.pad, S); if (e.cost < best) { best = e.cost; ax = k; cut = e.cut; }
    }
    if (ax < 0) return 0;
    const scale = BINS / (ch[ax] - cl[ax]); let l = 0;
    for (let s = f; s < f + c; s++) { const i = 3 * t.order[s], b = Math.min(BINS - 1, Math.floor((lo[i + ax] + hi[i + ax] - cl[ax]) * scale)); side[s] = b < cut ? 0 : 1; if (b < cut) l++; }
    return l;
  });
  return t;
}
const found = { cost: Infinity, cut: 0 };
/** 分好桶之后从两头扫一遍，找面积乘个数最小的那一刀。 */
function sweep(bn: Int32Array, bl: Float64Array, bh: Float64Array, ra: Float64Array, rn: Int32Array, pad: number, S: number): { cost: number; cut: number } {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, n = 0; found.cost = Infinity;
  for (let b = BINS - 1; b > 0; b--) { if (bn[b]) { x0 = Math.min(x0, bl[3 * b]); y0 = Math.min(y0, bl[3 * b + 1]); z0 = Math.min(z0, bl[3 * b + 2]); x1 = Math.max(x1, bh[3 * b]); y1 = Math.max(y1, bh[3 * b + 1]); z1 = Math.max(z1, bh[3 * b + 2]); n += bn[b]; } rn[b] = n; ra[b] = n ? area(x1 - x0, y1 - y0, z1 - z0, pad) : 0; }
  x0 = y0 = z0 = Infinity; x1 = y1 = z1 = -Infinity; n = 0;
  for (let b = 1; b < BINS; b++) {
    const i = b - 1; if (bn[i]) { x0 = Math.min(x0, bl[3 * i]); y0 = Math.min(y0, bl[3 * i + 1]); z0 = Math.min(z0, bl[3 * i + 2]); x1 = Math.max(x1, bh[3 * i]); y1 = Math.max(y1, bh[3 * i + 1]); z1 = Math.max(z1, bh[3 * i + 2]); n += bn[i]; }
    if (!n || !rn[b]) continue;
    const c = TRAVERSE + (area(x1 - x0, y1 - y0, z1 - z0, pad) * n + ra[b] * rn[b]) / S; if (c < found.cost) { found.cost = c; found.cut = b; }
  }
  return found;
}

/**
 * 两头的盒子。一样东西的顶点先分成两团（边 = 两个端点；面 = 沿最长的方向从中点分开），六维里的一个小盒子。
 * 哪一团叫「起点」不影响对不对，只影响盒子大小：每个节点照同一个参考方向把它们翻顺。
 */
function buildEnds(it: Items, o: BuildOptions): Tree {
  const { n, P, start, vert, d1 } = it, t = new EndsTree(), lo = new Float64Array(6 * n).fill(Infinity), hi = new Float64Array(6 * n).fill(-Infinity), D = new Float64Array(3 * n);
  for (let i = 0; i < n; i++) {
    const x = d1[3 * i], y = d1[3 * i + 1], z = d1[3 * i + 2]; let a = Infinity, b = -Infinity; const at = (j: number): number => x * P[3 * vert[j]] + y * P[3 * vert[j] + 1] + z * P[3 * vert[j] + 2];
    for (let j = start[i]; j < start[i + 1]; j++) { const s = at(j); if (s < a) a = s; if (s > b) b = s; }
    for (let j = start[i]; j < start[i + 1]; j++) { const g = 6 * i + (at(j) <= (a + b) / 2 ? 0 : 3); for (let k = 0; k < 3; k++) { const v = P[3 * vert[j] + k]; if (v < lo[g + k]) lo[g + k] = v; if (v > hi[g + k]) hi[g + k] = v; } }
    for (let k = 0; k < 3; k++) { if (lo[6 * i + 3 + k] === Infinity) { lo[6 * i + 3 + k] = lo[6 * i + k]; hi[6 * i + 3 + k] = hi[6 * i + k]; } D[3 * i + k] = (lo[6 * i + 3 + k] + hi[6 * i + 3 + k] - lo[6 * i + k] - hi[6 * i + k]) / 2; }
  }
  const swap = (i: number): void => { for (let k = 0; k < 3; k++) { const p = 6 * i + k; let v = lo[p]; lo[p] = lo[p + 3]; lo[p + 3] = v; v = hi[p]; hi[p] = hi[p + 3]; hi[p + 3] = v; D[3 * i + k] = -D[3 * i + k]; } };
  // 凸包的半面积（近似：两个盒子取平均的盒子沿中心连线扫过去）
  const hull = (l: Float64Array | number[], h: Float64Array | number[], g: number): number => {
    const p = o.pad, x = (h[g] - l[g] + h[g + 3] - l[g + 3]) / 2 + p, y = (h[g + 1] - l[g + 1] + h[g + 4] - l[g + 4]) / 2 + p, z = (h[g + 2] - l[g + 2] + h[g + 5] - l[g + 5]) / 2 + p;
    const dx = (h[g + 3] + l[g + 3] - h[g] - l[g]) / 2, dy = (h[g + 4] + l[g + 4] - h[g + 1] - l[g + 1]) / 2, dz = (h[g + 5] + l[g + 5] - h[g + 2] - l[g + 2]) / 2;
    return x * y + y * z + z * x + x * Math.sqrt(dy * dy + dz * dz) + y * Math.sqrt(dz * dz + dx * dx) + z * Math.sqrt(dx * dx + dy * dy);
  };
  const AX = 9, TRY = 3, AXES = [0, 1, 2, 3, 4, 5, 6, 7, 8], bn = new Int32Array(BINS), bl = new Float64Array(6 * BINS), bh = new Float64Array(6 * BINS), ra = new Float64Array(BINS), rn = new Int32Array(BINS), al = new Float64Array(6), ah = new Float64Array(6), cl = new Float64Array(AX), ch = new Float64Array(AX);
  const key = (i: number, k: number): number => k < 6 ? (lo[6 * i + k] + hi[6 * i + k]) / 2 : D[3 * i + k - 6];
  grow(t, n, o.leaf, (node, f, c, side) => {
    let far = -1, r = 0; for (let s = f; s < f + c; s++) { const i = 3 * t.order[s], l = D[i] * D[i] + D[i + 1] * D[i + 1] + D[i + 2] * D[i + 2]; if (l > far) { far = l; r = i; } }
    const rx = D[r], ry = D[r + 1], rz = D[r + 2], L = [Infinity, Infinity, Infinity, Infinity, Infinity, Infinity], H = L.map(() => -Infinity); cl.fill(Infinity); ch.fill(-Infinity);
    for (let s = f; s < f + c; s++) {
      const i = t.order[s]; if (D[3 * i] * rx + D[3 * i + 1] * ry + D[3 * i + 2] * rz < 0) swap(i);
      for (let k = 0; k < 6; k++) { const a = lo[6 * i + k], b = hi[6 * i + k]; if (a < L[k]) L[k] = a; if (b > H[k]) H[k] = b; }
      for (let k = 0; k < AX; k++) { const m = key(i, k); if (m < cl[k]) cl[k] = m; if (m > ch[k]) ch[k] = m; }
    }
    put(t.data, 12 * node, L[0], L[1], L[2], H[0], H[1], H[2]); put(t.data, 12 * node + 6, L[3], L[4], L[5], H[3], H[4], H[5]);
    if (c === 1) return 0;
    let best = c <= o.leaf ? c : Infinity, ax = -1, cut = 0; const S = hull(L, H, 0);
    const wide = AXES.slice().sort((a, b) => ch[b] - cl[b] - ch[a] + cl[a]);   // 九根轴只试最宽的几根
    for (const k of wide.slice(0, TRY)) {
      const scale = BINS / (ch[k] - cl[k]); if (!(scale < 1e12)) continue;
      bn.fill(0); bl.fill(Infinity); bh.fill(-Infinity);
      for (let s = f; s < f + c; s++) { const i = t.order[s], b = Math.min(BINS - 1, Math.floor((key(i, k) - cl[k]) * scale)), g = 6 * b, u = 6 * i; bn[b]++; for (let j = 0; j < 6; j++) { if (lo[u + j] < bl[g + j]) bl[g + j] = lo[u + j]; if (hi[u + j] > bh[g + j]) bh[g + j] = hi[u + j]; } }
      al.fill(Infinity); ah.fill(-Infinity); let m = 0;
      for (let b = BINS - 1; b > 0; b--) { if (bn[b]) { for (let j = 0; j < 6; j++) { al[j] = Math.min(al[j], bl[6 * b + j]); ah[j] = Math.max(ah[j], bh[6 * b + j]); } m += bn[b]; } rn[b] = m; ra[b] = m ? hull(al, ah, 0) : 0; }
      al.fill(Infinity); ah.fill(-Infinity); m = 0;
      for (let b = 1; b < BINS; b++) { if (bn[b - 1]) { for (let j = 0; j < 6; j++) { al[j] = Math.min(al[j], bl[6 * b - 6 + j]); ah[j] = Math.max(ah[j], bh[6 * b - 6 + j]); } m += bn[b - 1]; } if (!m || !rn[b]) continue; const e = TRAVERSE + (hull(al, ah, 0) * m + ra[b] * rn[b]) / S; if (e < best) { best = e; ax = k; cut = b; } }
    }
    if (ax < 0) return 0;
    const scale = BINS / (ch[ax] - cl[ax]); let l = 0;
    for (let s = f; s < f + c; s++) { const b = Math.min(BINS - 1, Math.floor((key(t.order[s], ax) - cl[ax]) * scale)); side[s] = b < cut ? 0 : 1; if (b < cut) l++; }
    return l;
  });
  return t;
}

/**
 * 顺着局部方向的盒子。坐标系从世界轴、父节点的、这一团里 4 样东西自己的方向里挑面积最小的；分法两种比着来：
 *   在这个坐标系里照桶切一刀，或者照方向分成两团（各用各的坐标系）。做法照 Embree 2014 毛发那篇，少了它的「把一根毛切成几段」。
 */
function buildObb(it: Items, o: BuildOptions): Tree {
  const { n, P, start, vert, d1, d2 } = it, t = new ObbTree(), W = [1, 0, 0, 0, 1, 0, 0, 0, 1], frames: (number[] | undefined)[] = [];
  const frame = (i: number): number[] => {
    const x = d1[3 * i], y = d1[3 * i + 1], z = d1[3 * i + 2]; let a = d2[3 * i], b = d2[3 * i + 1], c = d2[3 * i + 2]; const s = a * x + b * y + c * z; a -= s * x; b -= s * y; c -= s * z;
    let l = Math.hypot(a, b, c); if (l < 1e-6) { if (Math.abs(x) < 0.7) { a = 0; b = z; c = -y; } else { a = -z; b = 0; c = x; } l = Math.hypot(a, b, c); } a /= l; b /= l; c /= l;
    return [x, y, z, a, b, c, y * c - z * b, z * a - x * c, x * b - y * a];
  };
  const E = new Float64Array(6);   // 量出来的范围：三个最小、三个最大
  const measure = (F: number[], f: number, c: number, side: Uint8Array | null, want: number): number => {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; const [a, b, d, e, g, h, u, v, w] = F;
    for (let s = f; s < f + c; s++) { if (side && side[s] !== want) continue; const i = t.order[s]; for (let j = start[i]; j < start[i + 1]; j++) { const k = 3 * vert[j], x = P[k], y = P[k + 1], z = P[k + 2], p = a * x + b * y + d * z, q = e * x + g * y + h * z, r = u * x + v * y + w * z; if (p < x0) x0 = p; if (p > x1) x1 = p; if (q < y0) y0 = q; if (q > y1) y1 = q; if (r < z0) z0 = r; if (r > z1) z1 = r; } }
    E[0] = x0; E[1] = y0; E[2] = z0; E[3] = x1; E[4] = y1; E[5] = z1; return area(x1 - x0, y1 - y0, z1 - z0, o.pad);
  };
  const lo = new Float64Array(3 * n), hi = new Float64Array(3 * n), bn = new Int32Array(BINS), bl = new Float64Array(3 * BINS), bh = new Float64Array(3 * BINS), ra = new Float64Array(BINS), rn = new Int32Array(BINS), alt = new Uint8Array(n); let seed = 1;
  const pick = (f: number, c: number): number => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return t.order[f + ((seed >> 8) % c)]; };
  grow(t, n, o.leaf, (node, f, c, side) => {
    const tries = [W]; if (frames[node]) tries.push(frames[node]!);
    if (c <= 4) for (let s = f; s < f + c; s++) tries.push(frame(t.order[s])); else for (let j = 0; j < 4; j++) tries.push(frame(pick(f, c)));
    let F = W, S = Infinity; for (const g of tries) { const a = measure(g, f, c, null, 0); if (a < S * (1 - 1e-9)) { S = a; F = g; } }
    measure(F, f, c, null, 0); frames[node] = undefined;
    // 存：中心 + 半轴，最长的在前；32 位小数的误差用半长补回来
    const half = [0, 1, 2].map((k) => (E[k + 3] - E[k]) / 2), mid = [0, 1, 2].map((k) => (E[k + 3] + E[k]) / 2), idx = [0, 1, 2].sort((a, b) => half[b] - half[a]), k0 = 12 * node, big = [0, 1, 2].map((k) => mid[0] * F[k] + mid[1] * F[3 + k] + mid[2] * F[6 + k]);
    const grow1 = 4e-7 * (Math.abs(big[0]) + Math.abs(big[1]) + Math.abs(big[2]) + half[0] + half[1] + half[2]) + 1e-9;
    for (let k = 0; k < 3; k++) { t.data[k0 + k] = big[k]; for (let j = 0; j < 3; j++) t.data[k0 + 3 + 3 * j + k] = F[3 * idx[j] + k] * (half[idx[j]] + grow1); }
    if (c === 1) return 0;
    let best = c <= o.leaf ? c : Infinity, l = 0;
    const cut = (G: number[]): void => {   // 在坐标系 G 里照桶切
      const [a, b, d, e, g, h, u, v, w] = G, cl = [Infinity, Infinity, Infinity], ch = [-Infinity, -Infinity, -Infinity];
      for (let s = f; s < f + c; s++) {
        const i = t.order[s]; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
        for (let j = start[i]; j < start[i + 1]; j++) { const k = 3 * vert[j], x = P[k], y = P[k + 1], z = P[k + 2], p = a * x + b * y + d * z, q = e * x + g * y + h * z, r = u * x + v * y + w * z; if (p < x0) x0 = p; if (p > x1) x1 = p; if (q < y0) y0 = q; if (q > y1) y1 = q; if (r < z0) z0 = r; if (r > z1) z1 = r; }
        const m = 3 * s; lo[m] = x0; lo[m + 1] = y0; lo[m + 2] = z0; hi[m] = x1; hi[m + 1] = y1; hi[m + 2] = z1;
        for (let k = 0; k < 3; k++) { const q = lo[m + k] + hi[m + k]; if (q < cl[k]) cl[k] = q; if (q > ch[k]) ch[k] = q; }
      }
      for (let k = 0; k < 3; k++) {
        const scale = BINS / (ch[k] - cl[k]); if (!(scale < 1e12)) continue;
        bn.fill(0); bl.fill(Infinity); bh.fill(-Infinity);
        for (let s = f; s < f + c; s++) { const m = 3 * s, b1 = Math.min(BINS - 1, Math.floor((lo[m + k] + hi[m + k] - cl[k]) * scale)); bn[b1]++; for (let j = 0; j < 3; j++) { if (lo[m + j] < bl[3 * b1 + j]) bl[3 * b1 + j] = lo[m + j]; if (hi[m + j] > bh[3 * b1 + j]) bh[3 * b1 + j] = hi[m + j]; } }
        const r = sweep(bn, bl, bh, ra, rn, o.pad, S);
        if (r.cost < best) { best = r.cost; l = 0; for (let s = f; s < f + c; s++) { const m = 3 * s, b1 = Math.min(BINS - 1, Math.floor((lo[m + k] + hi[m + k] - cl[k]) * scale)); side[s] = b1 < r.cut ? 0 : 1; if (b1 < r.cut) l++; } }
      }
    };
    cut(F);
    if (c > 2) {   // 照方向分两团：第一根随便挑，第二根挑和它最不平行的
      const i0 = pick(f, c), x = d1[3 * i0], y = d1[3 * i0 + 1], z = d1[3 * i0 + 2]; let i1 = i0, low = 2;
      for (let s = f; s < f + c; s++) { const i = 3 * t.order[s], q = Math.abs(d1[i] * x + d1[i + 1] * y + d1[i + 2] * z); if (q < low) { low = q; i1 = t.order[s]; } }
      if (low < 0.95) {
        const X = d1[3 * i1], Y = d1[3 * i1 + 1], Z = d1[3 * i1 + 2]; let m = 0;
        for (let s = f; s < f + c; s++) { const i = 3 * t.order[s], q = Math.abs(d1[i] * x + d1[i + 1] * y + d1[i + 2] * z) >= Math.abs(d1[i] * X + d1[i + 1] * Y + d1[i + 2] * Z); alt[s] = q ? 0 : 1; if (q) m++; }
        const A = frame(i0), B = frame(i1), cost = TRAVERSE + (measure(A, f, c, alt, 0) * m + measure(B, f, c, alt, 1) * (c - m)) / S;
        if (cost < best && m > 0 && m < c) { best = cost; l = m; side.set(alt.subarray(f, f + c), f); }
      }
    }
    if (l > 0 && l < c) { frames[t.size] = F; frames[t.size + 1] = F; }
    return l;
  });
  return t;
}
