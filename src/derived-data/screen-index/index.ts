// src/derived-data/screen-index/index.ts —— 吸附和拾取的屏幕索引（大刀第三十七刀；user 1.701「留一份算好的加屏幕索引，按blender的路走」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十七刀」。
// 照老的 src/editor/screen-index.ts 的做法：点、线段、三角形、面按屏幕上的格子（CELL 像素）登记；查的时候只看指针附近的格；
//   交回的是超集，调用的人照旧做精确的判定，所以结果和全扫一样。屏幕上太大的、投影靠不住的进常驻表（每次都交）。
//   按每一份摆放各建各的：相机或视口变了全部重建；某一份的样子或摆放变了只重建它（第五十五刀：按表里的行认，同一行、样子是同一个、矩阵 12 个数一样 = 没变）。
//   比老的多登记一样：三角形（给遮挡和「面上」用）。
// 超集为什么成立（帧有 project 时，桌面相机的 distTo / distToSeg / distToRing 量的就是 project 投出来的那套屏幕像素）：
//   · 点：distTo = |project(p) − 光标| → 按 project(p) 登记，查半径 r 的格 = 超集。
//   · 线段：两头的投影都「靠得住」（下面）时，屏幕上的样子就是两头投影连的直线段 → 按它走过的每一格登记（逐行算出精确的覆盖，不抽样）；
//     有一头靠不住（透视下离眼睛比近平面还近、在眼睛后面：distToSeg 先裁再投，和两头直接投的不一样）= 常驻。
//     自由建模按两头直接投影量（不裁），照样落在登记的格子里。
//   · 三角形：三个角都靠得住 → 它在屏幕上的样子 = 三个角投影围的三角形 ⊂ 包围盒（多留 1 像素）；
//     光标射线打到它、或者从某点 p 沿视线往眼睛（含眼睛后面那一截）打到它，p 的投影 / 光标都在这个盒里。有一个角靠不住 = 常驻。
//   · 面：distToRing 按环上各点的投影算（不裁）→ 按环的投影包围盒登记；有一个点靠不住也进常驻（「点在面里」要投影保凸）。
//   「靠得住」只经契约判：q = project(p)，沿 ray(q) 回去要正好经过 p、而且在射线前方。夹过的（被按近平面深度投的）回不到 p。
// 2026-11-29 edited by Claude Opus 5.5（上岸表第 80 件；user 11-29：「那么进derived data，因为它会活过一帧，所以会有下游动了的情况，需要derived data的机制」）：
//   从 src/systems/snap/screen-index.ts 搬进派生数据、接上基类（../base.ts）。一个根、一个问的人（视图）一份，吸附的世界（../snap-world）的下游。
//   听谁：吸附的世界（动了 = 原地补：没变的那几份照旧拿，规矩同上，按行认）、相机（壳更新的参数 camera：相机 + 视口 + 戳；戳变了 = 整份重建）。
//   移走的：吸附缓存里手写的「比世界是不是同一个对象、比相机的戳」两种比法、「上一次的相机」、名单上手写的那一行。
//   相机的形状这里自己定（ScreenCamera：只要 ray 和 project 两样）——派生数据不认识最上面那一层的指针帧；指针帧天生长这个样子，直接递进来。
// 不进文件、不进撤销；名单上 <视图>ScreenIndex:<根> 一行，不承重、随时能扔。没有 project 的相机（VR）= null，调用的人全扫。

import type { Json } from "../../document-model/undo/index.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { DerivedData, DerivedDataInputParameter, type DerivedDataList, type DerivedDataRead } from "../base.ts";
import { worldPoints, type NearPart, type Prepared } from "../snap-world/live.ts";
import type { SnapWorld, SnapWorlds } from "../snap-world/index.ts";
import type { SnapTarget } from "../snap-target/index.ts";

/** 视口（CSS 像素）。 */
export interface ScreenViewport { readonly w: number; readonly h: number }
/** 屏幕索引要相机的两样（只经这两样；最上面那一层的指针帧天生满足）：过屏幕上一点的射线、世界点投到屏幕（没有 = 建不了索引）。 */
export interface ScreenCamera {
  ray(x: number, y: number, vp: ScreenViewport): { readonly origin: Pt3; readonly dir: Pt3 };
  project?(p: Pt3, vp: ScreenViewport): { x: number; y: number } | null;
}
/** 壳递进来的相机参数：相机 + 视口 + 递进来那一刻的戳（相机对象可能原地变，所以戳在递的时候算好）。 */
export interface CameraView { readonly camera: ScreenCamera; readonly viewport: ScreenViewport; readonly stamp: string }
/** 拍一份相机参数（戳现算）。 */
export function cameraView(camera: ScreenCamera, viewport: ScreenViewport): CameraView {
  return { camera, viewport: { w: viewport.w, h: viewport.h }, stamp: cameraStamp(camera, viewport) };
}
const sameView = (a: CameraView | null, b: CameraView | null): boolean => a === b || (a !== null && b !== null && a.stamp === b.stamp);

/** 格子边长，CSS 像素（同老的）。 */
const CELL = 48;
/** 屏幕包围盒盖过这么多格的（地面那种大面、离得太近的三角形）进常驻表，不逐格登记（同老的）。 */
const BIG_CELLS = 400;
/** 「靠得住」：沿 ray(project(p)) 回去离 p 的距离 ≤ 这个比例 × 离射线原点的距离。 */
const ON_RAY = 1e-7;
/** 包围盒往外多留的像素（边上的数值误差；遮挡、「面里」判定的容差都远小于 1 像素）。 */
const MARGIN = 1;
const key = (ix: number, iy: number): number => (ix + 32768) * 65536 + (iy + 32768);
const sameMatrix = (a: Float64Array, b: Float64Array): boolean => { for (let i = 0; i < 12; i++) if (!Object.is(a[i], b[i])) return false; return true; };

/** 一份摆放在一台相机下的索引。 */
class Sub {
  readonly wp: Float64Array;
  readonly scr: Float64Array;
  readonly pts = new Map<number, number[]>();
  readonly segs = new Map<number, number[]>();
  readonly tris = new Map<number, number[]>();
  readonly faces = new Map<number, number[]>();
  readonly segRes: number[] = [];
  readonly triRes: number[] = [];
  readonly faceRes: number[] = [];
  /** 查的时候去重用：第几次查。 */
  readonly mark: { p: Int32Array; s: Int32Array; t: Int32Array; f: Int32Array };
  /** 建它的时候那一份的样子和矩阵（拷贝；下一次建索引时比，一样 = 拿这一份）。 */
  readonly shape: SnapTarget;
  readonly m: Float64Array;
  constructor(shape: SnapTarget, m: Float64Array, pf: ScreenCamera, vp: ScreenViewport) {
    this.shape = shape; this.m = m;
    const sh = shape, n = sh.points.count, wp = (this.wp = worldPoints(shape, m)), scr = (this.scr = new Float64Array(2 * n));
    const ok = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const p: Pt3 = { x: wp[3 * i], y: wp[3 * i + 1], z: wp[3 * i + 2] }, q = pf.project!(p, vp);
      if (!q) { scr[2 * i] = Infinity; scr[2 * i + 1] = Infinity; continue; }
      scr[2 * i] = q.x; scr[2 * i + 1] = q.y;
      if (Number.isFinite(q.x) && Number.isFinite(q.y)) ok[i] = onRay(pf, vp, p, q) ? 1 : 0;
      if (Number.isFinite(q.x) && Number.isFinite(q.y)) push(this.pts, key(Math.floor(q.x / CELL), Math.floor(q.y / CELL)), i);
    }
    const S = sh.segments;
    for (let s = 0; s < S.count; s++) {
      const a = S.ends[2 * s], b = S.ends[2 * s + 1];
      if (!finite(scr, a) || !finite(scr, b)) { this.segRes.push(s); continue; }
      if (!segCells(this.segs, s, scr[2 * a], scr[2 * a + 1], scr[2 * b], scr[2 * b + 1])) { this.segRes.push(s); continue; }
      if (!ok[a] || !ok[b]) this.segRes.push(s);   // 自由建模照两头直接投影量（已登记），硬表面 / 拾取先裁再量（常驻兜住）
    }
    const T = sh.tris, C = T.corners;
    for (let t = 0; t < T.count; t++) {
      const a = C[3 * t], b = C[3 * t + 1], c = C[3 * t + 2];
      if (!ok[a] || !ok[b] || !ok[c]) { this.triRes.push(t); continue; }
      if (!boxCells(this.tris, t, Math.min(scr[2 * a], scr[2 * b], scr[2 * c]), Math.min(scr[2 * a + 1], scr[2 * b + 1], scr[2 * c + 1]),
        Math.max(scr[2 * a], scr[2 * b], scr[2 * c]), Math.max(scr[2 * a + 1], scr[2 * b + 1], scr[2 * c + 1]))) this.triRes.push(t);
    }
    const F = sh.faces;
    for (let f = 0; f < F.count; f++) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, good = true;
      for (let j = F.loopStart[f]; j < F.loopStart[f + 1]; j++) {
        const v = F.loop[j];
        if (!ok[v]) { good = false; break; }
        const x = scr[2 * v], y = scr[2 * v + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (!good || !boxCells(this.faces, f, x0, y0, x1, y1)) this.faceRes.push(f);
    }
    this.mark = { p: new Int32Array(n), s: new Int32Array(S.count), t: new Int32Array(T.count), f: new Int32Array(F.count) };
  }
  #q = 0;
  near(x: number, y: number, r: number): NearPart {
    const q = ++this.#q, M = this.mark;
    const ix0 = Math.floor((x - r - MARGIN) / CELL), ix1 = Math.floor((x + r + MARGIN) / CELL);
    const iy0 = Math.floor((y - r - MARGIN) / CELL), iy1 = Math.floor((y + r + MARGIN) / CELL);
    const gather = (cells: Map<number, number[]>, res: readonly number[], mk: Int32Array): Int32Array => {
      const out: number[] = [];
      for (const i of res) if (mk[i] !== q) { mk[i] = q; out.push(i); }
      if (cells.size) for (let ix = ix0; ix <= ix1; ix++) for (let iy = iy0; iy <= iy1; iy++) {
        const l = cells.get(key(ix, iy));
        if (l) for (const i of l) if (mk[i] !== q) { mk[i] = q; out.push(i); }
      }
      const a = Int32Array.from(out);
      return a.sort();   // 照下标从小到大：和全扫同一个先后（平手时谁赢不变）
    };
    return { points: gather(this.pts, [], M.p), segments: gather(this.segs, this.segRes, M.s), tris: gather(this.tris, this.triRes, M.t), faces: gather(this.faces, this.faceRes, M.f) };
  }
}

function push(m: Map<number, number[]>, k: number, i: number): void { const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); }
const finite = (scr: Float64Array, i: number): boolean => Number.isFinite(scr[2 * i]) && Number.isFinite(scr[2 * i + 1]);
export function onRay(pf: ScreenCamera, vp: ScreenViewport, p: Pt3, q: { x: number; y: number }): boolean {
  const r = pf.ray(q.x, q.y, vp), wx = p.x - r.origin.x, wy = p.y - r.origin.y, wz = p.z - r.origin.z;
  const dl = hypot(r.dir.x, r.dir.y, r.dir.z);
  if (!(dl > 0)) return false;
  const along = (wx * r.dir.x + wy * r.dir.y + wz * r.dir.z) / dl, w2 = wx * wx + wy * wy + wz * wz;
  if (!(along > 0)) return false;
  return w2 - along * along <= ON_RAY * ON_RAY * w2;
}
/** 包围盒（多留 MARGIN）盖到的格子都登记 i；盖过 BIG_CELLS 格 = false（进常驻）。 */
function boxCells(m: Map<number, number[]>, i: number, x0: number, y0: number, x1: number, y1: number): boolean {
  if (!(Number.isFinite(x0) && Number.isFinite(y0) && Number.isFinite(x1) && Number.isFinite(y1))) return false;
  const ix0 = Math.floor((x0 - MARGIN) / CELL), ix1 = Math.floor((x1 + MARGIN) / CELL), iy0 = Math.floor((y0 - MARGIN) / CELL), iy1 = Math.floor((y1 + MARGIN) / CELL);
  if ((ix1 - ix0 + 1) * (iy1 - iy0 + 1) > BIG_CELLS) return false;
  for (let ix = ix0; ix <= ix1; ix++) for (let iy = iy0; iy <= iy1; iy++) push(m, key(ix, iy), i);
  return true;
}
/** 屏幕线段走过的每一格（多留 MARGIN）：逐行（每一行格子的上下边之间）算出线段的 x 范围，盖到的格都登记。走过 BIG_CELLS 格以上 = false。 */
function segCells(m: Map<number, number[]>, i: number, ax: number, ay: number, bx: number, by: number): boolean {
  const y0 = Math.min(ay, by) - MARGIN, y1 = Math.max(ay, by) + MARGIN;
  const iy0 = Math.floor(y0 / CELL), iy1 = Math.floor(y1 / CELL);
  const cells: number[] = [];
  for (let iy = iy0; iy <= iy1; iy++) {
    const lo = Math.max(y0, iy * CELL), hi = Math.min(y1, (iy + 1) * CELL);
    // 线段在 y ∈ [lo, hi]（往外放 MARGIN 的那一带）里的 x 范围：参数 t 的范围裁到 [0, 1]，再往两边放 MARGIN
    let xa: number, xb: number;
    const dy = by - ay;
    if (Math.abs(dy) < 1e-12) { xa = Math.min(ax, bx); xb = Math.max(ax, bx); }
    else {
      let t0 = (lo - MARGIN - ay) / dy, t1 = (hi + MARGIN - ay) / dy;
      if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
      t0 = Math.max(0, t0); t1 = Math.min(1, t1);
      if (t0 > t1) { t0 = 0; t1 = 1; }   // 数值上擦边：整段的 x 范围兜住
      const p0 = ax + (bx - ax) * t0, p1 = ax + (bx - ax) * t1;
      xa = Math.min(p0, p1); xb = Math.max(p0, p1);
    }
    const ix0 = Math.floor((xa - MARGIN) / CELL), ix1 = Math.floor((xb + MARGIN) / CELL);
    for (let ix = ix0; ix <= ix1; ix++) { cells.push(key(ix, iy)); if (cells.length > BIG_CELLS) return false; }
  }
  for (const k of cells) push(m, k, i);
  return true;
}

/** 相机、视口的戳：三个角上的射线 + 视口大小（全精度；相机动了哪怕一点戳就不同）。只经契约。 */
function cameraStamp(pf: ScreenCamera, vp: ScreenViewport): string {
  const r = (x: number, y: number): string => { const q = pf.ray(x, y, vp); return `${q.origin.x},${q.origin.y},${q.origin.z},${q.dir.x},${q.dir.y},${q.dir.z}`; };
  return `${vp.w}x${vp.h}|${r(0, 0)}|${r(vp.w, 0)}|${r(vp.w, vp.h)}`;
}

export interface ScreenIndex {
  readonly world: SnapWorld;
  readonly stamp: string;
  /** 这一次问：每份摆放（同世界的先后）备好的世界坐标、屏幕坐标 + 指针 (x, y) 半径 r（像素）以内的候选。 */
  prepare(x: number, y: number, r: number): Prepared[];
}

/** 这个世界、这台相机下每一份的索引。old = 同一台相机下上一次的（表里的行 → 那一份）：样子是同一个、矩阵 12 个数一样的直接拿。 */
function subsOf(world: SnapWorld, pf: ScreenCamera, vp: ScreenViewport, old: ReadonlyMap<number, Sub> | null): Sub[] {
  const M = new Float64Array(12 * world.count);
  world.matricesInto(M);
  const subs: Sub[] = [];
  for (let k = 0; k < world.count; k++) {
    const id = world.instance(k), sh = world.shape(k), m = M.slice(12 * k, 12 * k + 12), o = id >= 0 ? old?.get(id) : undefined;
    subs.push(o && o.shape === sh && sameMatrix(o.m, m) ? o : new Sub(sh, m, pf, vp));
  }
  return subs;
}

/** 交出去的那一份。世界动了原地换（基类的 patch）：拿到就用，不留着。 */
class Index implements ScreenIndex {
  /** 表里的行 → 这一行的那一份。 */
  subsById = new Map<number, Sub>();
  world: SnapWorld; subs: readonly Sub[] = [];
  readonly stamp: string;
  constructor(world: SnapWorld, stamp: string, subs: readonly Sub[]) { this.world = world; this.stamp = stamp; this.refill(world, subs); }
  refill(world: SnapWorld, subs: readonly Sub[]): void {
    this.world = world; this.subs = subs; this.subsById = new Map();
    subs.forEach((s, k) => { const id = world.instance(k); if (id >= 0) this.subsById.set(id, s); });
  }
  prepare(x: number, y: number, r: number): Prepared[] { return this.subs.map((s) => ({ wp: s.wp, scr: s.scr, near: s.near(x, y, r) })); }
}

/** 一个根、一个问的人（一个视图）的屏幕索引：一样派生数据，只有一份。index() = 现在的；没动 = 同一个对象；相机没有 project = null。 */
export class ScreenIndexes extends DerivedData<null, ScreenIndex | null> {
  /** 现在的相机（壳更新的参数；cameraView 拍的）。null = 还没递过。戳一样 = 不算动。 */
  readonly camera = new DerivedDataInputParameter<CameraView | null>(null, sameView);
  readonly #worlds: SnapWorlds;
  /** name = 名单上的名字；worlds = 同一个根、同一个视图的吸附的世界。 */
  constructor(name: string, list: DerivedDataList, worlds: SnapWorlds) {
    super(name, list, { loadBearing: false, discard: "anytime" });
    if (!worlds || typeof worlds.world !== "function") throw new Error(`ScreenIndexes ${name}: worlds is the snap world of the same root and view`);
    this.#worlds = worlds;
    this.listen(worlds, (_keys, mark) => mark(null, "patch"));
    this.listen(this.camera, (_c, mark) => mark(null, "rebuild"));
  }
  /** 现在的索引（先把相机放进 camera）。 */
  index(): ScreenIndex | null { return this.get(null); }

  protected compute(_key: null, read: DerivedDataRead): ScreenIndex | null {
    const world = read(this.#worlds, null) as SnapWorld, cam = this.camera.value;
    if (!cam || !cam.camera.project) return null;
    return new Index(world, cam.stamp, subsOf(world, cam.camera, cam.viewport, null));
  }
  /** 世界动了、相机没动：没变的那几份照旧拿（和从头建的逐格一样：同一个样子、同一个矩阵、同一台相机）。 */
  protected patch(_key: null, value: ScreenIndex | null, read: DerivedDataRead): boolean {
    const cam = this.camera.value;
    if (!(value instanceof Index) || !cam || !cam.camera.project || cam.stamp !== value.stamp) return false;
    const world = read(this.#worlds, null) as SnapWorld;
    value.refill(world, subsOf(world, cam.camera, cam.viewport, value.subsById));
    return true;
  }
  protected photo(value: ScreenIndex | null): Json { return indexPhoto(value) as Json; }
  protected keyName(): string { return "(index)"; }
}

/** 这份索引拍成普通 JSON（名单拍照用，大刀第四十三刀）：相机戳 + 每份摆放的世界坐标、屏幕坐标、每张格子表（按格子号排）、常驻表。查的时候去重用的计数不拍。 */
export function indexPhoto(ix: ScreenIndex | null): unknown {
  if (!ix) return null;
  const A = (a: ArrayLike<number>): (number | null)[] => Array.from(a, (x) => (Number.isFinite(x) ? x : null));
  const M = (m: Map<number, number[]>): [number, number[]][] => [...m.entries()].sort((x, y) => x[0] - y[0]).map(([k, l]) => [k, [...l]]);
  return { stamp: ix.stamp, subs: (ix as Index).subs.map((s, k) => ({ path: ix.world.path(k), wp: A(s.wp), scr: A(s.scr), pts: M(s.pts), segs: M(s.segs), tris: M(s.tris), faces: M(s.faces), segRes: [...s.segRes], triRes: [...s.triRes], faceRes: [...s.faceRes] })) };
}

/** 这份索引留着多少字节（粗算：数组的字节 + 每个格子里每一项 8 字节）。 */
export function indexBytes(ix: ScreenIndex): number {
  let n = 0;
  for (const s of (ix as Index).subs) {
    n += s.wp.byteLength + s.scr.byteLength + s.mark.p.byteLength + s.mark.s.byteLength + s.mark.t.byteLength + s.mark.f.byteLength;
    for (const m of [s.pts, s.segs, s.tris, s.faces]) for (const l of m.values()) n += 8 * l.length + 32;
    n += 8 * (s.segRes.length + s.triRes.length + s.faceRes.length);
  }
  return n;
}
