// src/freeform/tools/create.ts —— 自由建模的「拉出」（大刀第四十刀；施工单 ai-docs/20261121-big-knife-workorder.md「第四十刀」两把工具第 1 条）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。规矩照老的 src/editor/tools/mesh-create.ts 和 src/editor/editor.ts（newObjectAnchorAt /
// primitivePlan / primitiveDragSize / primitiveOp）原样搬，只重写碰数据的那一半（读拾取和吸附对象、交 mesh.add_primitive 的调用）：
//   · 落点 = 按下那一点打到的地方：点 > 边 > 面（拾取说的那一样）> 原点（离光标 SNAP_PX 以内）> 地面（上下文坐标架的 XY 面）；都不是 = 不起手势、提示行说。
//     法向 = 打到的那张面（朝镜头）/ 边、点连着的面的法向加起来（朝镜头）；起始朝向看边：点 = 连着它最长的那条边，边 = 这条边，面 = 外环最长的那条边。
//   · 第一步：点一下 = 配置表「点一下的尺寸」（马前炮）、朝向不转，松手落定；按住拖 = 拖的距离 × 2 = 边长 / 直径（屏上的距离 × 落点那里一像素多长）。
//     平的几种（圆圈 / 方框 / 平面）没锁比例（按住 Shift 反过来）= 指针落在底面上那一点在两根轴上各多远 × 2，另一边至少留大的那边的 1%。
//   · 松手（拖过了）不落定：交 lift = true，进第二步，出一个环（一圈 48 段 + 没转时的 x 方向 + 现在的朝向）。转朝向 = 指针绕底面法向的角
//     （起算 = 松手那一点）；每 90° 吸（3° 以内），不然贴上下文的轴吸（3°）；按住 Shift = 15° 一档；能直接打角度。
//     第二步再按下 = 从现在的朝向接着转，挪过点按容差才开始转；再松手 = 落定。回车落定、Esc 不建（底座管）。
//   · 拖得太短（拖过了点按容差、但量不出大小）= 不建，提示行说。
//   · 圆的几种（P.round）：手势里滚轮 = 段数（2026-12-02，Claude Opus 5.5；user 12-02「要」；照蜡笔画圆时滚轮改点数），往上 = 多一段，3 到 128（同小窗）；
//     起头 SEGMENTS，改了只管这一下，落定后的小窗从改过的数起头。按着 Ctrl / Alt 的滚轮、平的方的几种不认（照旧缩放）。
// 右键 = 不转直接落定（老的 commitInPlace，第四十一刀「底座补齐」接上：ToolGesture.secondary）。
// 落定之后的马后炮小窗（第四十一刀接上：ToolGesture.lastStepEdit）= 老的那五个字段；改了 = 底座撤掉刚才那一步、换参数重做一步。
// 和老的不一样（施工记录里列着）：新建的不留在选区里（工具拿不到命令交回的东西，
//   下一刀统筹定那个口）；落定之后提示行不说「拉出了 X：落在 Y 上」（底座没有落定之后的口）；点一下还是拖看输入抽象层分的 at.motion（2026-11-30 前是自己量挪了多远）；
//   落点在按下那一刻定一次（老的每帧按按下那一点重找一遍，转视角会跳）；第一步里打数不起作用（底座照样收字，这一步不看它）。
import { uiText } from "../../controller/ui-language.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { type Pt3, add3, cross3, dot3, len3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import { worldPerPx } from "../../view/camera.ts";
import { rayPlane } from "../../utilities/exact-math/vec3.ts";
import { angleAbout, axisAlignAngle } from "../../controller/protractor-geom.ts";
import { SNAP_PX } from "../../controller/feel.ts";
import { fmtDeg, fmtLen, parseQuantity } from "../../controller/units.ts";
import type { OptionDef, OptionValue } from "../../controller/tool-options.ts";
import { liveOf, worldPoints } from "../../derived-data/snap-world/live.ts";
import { occurrenceIn, outerLoopEnd, type ElementRef, type SnapTarget } from "../../derived-data/snap-target/index.ts";
import { GESTURE_CANCEL, GESTURE_SECONDARY, type Guide, type PointerSample, type ToolClass, type ToolCtx, type ToolGesture, type ToolKeys } from "../../user-space/tools/tool.ts";
import { atan2, cos, hypot, sin } from "../../utilities/exact-math/index.ts";
import { onScreen, pointedSample } from "../../systems/pick/index.ts";

// ---------- 基本体（照老的 src/mesh/ops/primitives.ts 原样拷来：人话名字、有没有段数、尺寸怎么量；老程序清掉时删老的那一份）----------
type PrimitiveKind = "circle_loop" | "square_loop" | "box" | "cylinder" | "cone" | "sphere" | "plane";
const PRIMITIVES: Readonly<Record<PrimitiveKind, { label: string; round: boolean; measure: "边长" | "直径" }>> = {
  circle_loop: { label: "圆圈", round: true, measure: "直径" },
  square_loop: { label: "方框", round: false, measure: "边长" },
  box: { label: uiText("立方体", "Cube"), round: false, measure: "边长" },
  cylinder: { label: uiText("圆柱", "Cylinder"), round: true, measure: "直径" },
  cone: { label: uiText("圆锥", "Cone"), round: true, measure: "直径" },
  sphere: { label: uiText("球", "Sphere"), round: true, measure: "直径" },
  plane: { label: uiText("平面", "Plane"), round: false, measure: "边长" },
};
/** 平的（能拖出长宽比的）几种。 */
const isFlatPrimitive = (kind: PrimitiveKind): boolean => kind === "circle_loop" || kind === "square_loop" || kind === "plane";
/** 一个世界长度（边长 / 直径，按 measure）→ mesh.add_primitive 的三个尺寸；aspect = 深 / 宽（只平的几种认）。 */
function primitiveDims(kind: PrimitiveKind, sz: number, aspect = 1): [number, number, number] {
  switch (kind) {
    case "box": return [sz, sz, sz];
    case "plane": case "square_loop": return [sz, sz * aspect, 0];
    case "circle_loop": return [sz / 2, sz * aspect / 2, 0];
    case "sphere": return [sz / 2, sz / 2, sz / 2];
    default: return [sz / 2, sz / 2, sz];
  }
}

/** 定朝向：转到和上下文某根轴平行时吸住的范围（度）；Shift 一档多少度（老的 mesh-create.ts 原样）。 */
const AXIS_SNAP_DEG = 3, SHIFT_STEP_DEG = 15;
/** 圆的几种交多少段（老的工具一律 16）。 */
const SEGMENTS = 16;
/** 定朝向的环画成多少段。 */
const RING_SEGMENTS = 48;
/** 圆的段数的范围（手势里滚轮、落定后的小窗同一组数）。 */
const SEGMENTS_MIN = 3, SEGMENTS_MAX = 128;

type M34 = ArrayLike<number>;
type Frame = { readonly o: Pt3; readonly x: Pt3; readonly y: Pt3; readonly z: Pt3 };
/** 落点。ref = 落在哪个点 / 边 / 面上（拾取高亮用）；原点、地面没有。 */
interface Anchor { readonly p: Pt3; readonly n: Pt3 | null; readonly on: string; readonly e?: Pt3; readonly ref?: ElementRef }

const applyPt = (m: M34, p: Pt3): Pt3 => ({ x: m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], y: m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], z: m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11] });
const applyDir = (m: M34, d: Pt3): Pt3 => ({ x: m[0] * d.x + m[1] * d.y + m[2] * d.z, y: m[4] * d.x + m[5] * d.y + m[6] * d.z, z: m[8] * d.x + m[9] * d.y + m[10] * d.z });
function inv(m: M34): number[] {
  const [a, b, c, , d, e, f, , g, h, i] = Array.from(m), A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  if (!(Math.abs(det) > 0)) throw new Error("create: the layer's matrix is singular");
  const r = [A / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, B / det, (a * i - c * g) / det, (c * d - a * f) / det, 0, C / det, (b * g - a * h) / det, (a * e - b * d) / det, 0];
  const t = applyPt(r, { x: m[3], y: m[7], z: m[11] });
  r[3] = -t.x; r[7] = -t.y; r[11] = -t.z;
  return r;
}

/** 一张面（吸附对象里第 fi 张）在世界里的法向（环的绕向，Newell）和过形心的平面。 */
function facePlaneW(shape: SnapTarget, wp: Float64Array, fi: number): { n: Pt3; d: number } | null {
  const s = shape.faces, a = s.loopStart[fi], b = s.loopStart[fi + 1];
  let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
  for (let i = a; i < b; i++) {
    const p = s.loop[i], q = s.loop[i + 1 < b ? i + 1 : a];
    const px = wp[3 * p], py = wp[3 * p + 1], pz = wp[3 * p + 2], qx = wp[3 * q], qy = wp[3 * q + 1], qz = wp[3 * q + 2];
    nx += (py - qy) * (pz + qz); ny += (pz - qz) * (px + qx); nz += (px - qx) * (py + qy);
    cx += px; cy += py; cz += pz;
  }
  const L = hypot(nx, ny, nz);
  if (!(L > 1e-12) || b <= a) return null;
  const n = { x: nx / L, y: ny / L, z: nz / L }, k = b - a;
  return { n, d: dot3(n, { x: cx / k, y: cy / k, z: cz / k }) };
}
const ptW = (wp: Float64Array, i: number): Pt3 => ({ x: wp[3 * i], y: wp[3 * i + 1], z: wp[3 * i + 2] });

/** 落点（老的 Editor.newObjectAnchorAt 原样：点 > 边 > 面 > 原点 > 地面）。 */
function anchorAt(ctx: ToolCtx, raw: PointerSample): Anchor | null {
  const at = pointedSample(raw);   // 落点 = 指着的那一格
  const ray = at.pf.ray(at.x, at.y, at.vp);
  const toward = (v: Pt3): Pt3 => (dot3(v, ray.dir) > 0 ? scale3(v, -1) : v);
  const hit = ctx.pick(raw), world = ctx.world();
  // 打中的那一份：按路径问世界（世界里是 t.instance(路)；第五十五刀），而且是同一样东西
  const k = hit ? world.find(hit.path) : -1, part = k >= 0 && world.shape(k).asset === hit!.asset ? k : -1;
  if (hit && part >= 0) {
    const sh = world.shape(part);
    const live = sh.planarBrep ? liveOf(world, undefined, null, undefined, [part]).parts[0] : null;
    const wp = live?.wp ?? worldPoints(sh, world.matrix(part));
    const planeOf = (f: number) => live ? live.plane(f) : facePlaneW(sh, wp, f);
    const adjacentFaces = (s: number) => sh.segments.face.subarray(sh.segments.faceStart[s], sh.segments.faceStart[s + 1]);
    if (hit.domain === "point") {
      const i = occurrenceIn(sh, hit);
      if (i >= 0) {
        const p0 = ptW(wp, i);
        let acc = { x: 0, y: 0, z: 0 }, e: Pt3 | undefined, best = 1e-12;
        for (let s = 0; s < sh.segments.count; s++) {
          const a = sh.segments.ends[2 * s], b = sh.segments.ends[2 * s + 1];
          if (a !== i && b !== i) continue;
          for (const f of adjacentFaces(s)) { const r = planeOf(f); if (r) acc = add3(acc, toward(r.n)); }
          const d = sub3(ptW(wp, a === i ? b : a), p0), L = len3(d);
          if (L > best) { best = L; e = scale3(d, 1 / L); }
        }
        return { p: p0, n: len3(acc) > 1e-9 ? normalize3(acc) : null, on: uiText("点", "Vertex"), ref: hit, ...(e ? { e } : {}) };
      }
    }
    if (hit.domain === "edge") {   // 边：落在光标下边上的那一点（不是边的中点）
      const s = occurrenceIn(sh, hit);
      if (s >= 0) {
        const ia = sh.segments.ends[2 * s], ib = sh.segments.ends[2 * s + 1], a = ptW(wp, ia), b = ptW(wp, ib), u = sub3(b, a), w0 = sub3(a, ray.origin);
        const A = dot3(u, u), B = dot3(u, ray.dir), C = dot3(ray.dir, ray.dir), D = dot3(u, w0), Ee = dot3(ray.dir, w0), den = A * C - B * B;
        const t = den > 1e-12 ? Math.max(0, Math.min(1, (B * Ee - C * D) / den)) : 0.5;
        let acc = { x: 0, y: 0, z: 0 };
        for (const f of adjacentFaces(s)) { const r = planeOf(f); if (r) acc = add3(acc, toward(r.n)); }
        return { p: add3(a, scale3(u, t)), n: len3(acc) > 1e-9 ? normalize3(acc) : null, on: uiText("边", "Edge"), ref: hit, ...(len3(u) > 1e-12 ? { e: normalize3(u) } : {}) };
      }
    }
    if (hit.domain === "face") {   // 面：光标打到的那一点——按面真正的三角形（和显示同一份切法），法向 = 打到的那个三角形的
      const fi = occurrenceIn(sh, hit), r = fi >= 0 ? planeOf(fi) : null;
      if (fi >= 0 && r) {
        let best: { t: number; n: Pt3 } | null = null;
        for (let k = 0; k < sh.tris.count; k++) {
          if (sh.tris.face[k] !== fi) continue;
          const A0 = ptW(wp, sh.tris.corners[3 * k]), e1 = sub3(ptW(wp, sh.tris.corners[3 * k + 1]), A0), e2 = sub3(ptW(wp, sh.tris.corners[3 * k + 2]), A0), pv = cross3(ray.dir, e2), det = dot3(e1, pv);
          if (Math.abs(det) < 1e-14) continue;
          const tv = sub3(ray.origin, A0), uu = dot3(tv, pv) / det; if (uu < -1e-9 || uu > 1 + 1e-9) continue;
          const qv = cross3(tv, e1), vv = dot3(ray.dir, qv) / det; if (vv < -1e-9 || uu + vv > 1 + 1e-9) continue;
          const t = dot3(e2, qv) / det;
          if (t > 0 && (!best || t < best.t)) best = { t, n: normalize3(cross3(e1, e2)) };
        }
        // 起始朝向：这张面外环最长的那条边
        let e: Pt3 | undefined;
        { let bl = 1e-12; const a = sh.faces.loopStart[fi], b = outerLoopEnd(sh.faces, fi); for (let k = a; k < b; k++) { const u = sub3(ptW(wp, sh.faces.loop[k + 1 < b ? k + 1 : a]), ptW(wp, sh.faces.loop[k])), L = len3(u); if (L > bl) { bl = L; e = scale3(u, 1 / L); } } }
        if (best) return { p: add3(ray.origin, scale3(ray.dir, best.t)), n: toward(sh.planarBrep ? r.n : best.n), on: uiText("面", "Face"), ref: hit, ...(e ? { e } : {}) };
        const p = rayPlane(ray.origin, ray.dir, r.n, r.d); if (p) return { p, n: normalize3(toward(r.n)), on: uiText("面", "Face"), ref: hit, ...(e ? { e } : {}) };
      }
    }
  }
  const F = world.frame, os = at.pf.project?.(F.origin, at.vp);
  if (os && onScreen(at.vp, os) && hypot(os.x - at.x, os.y - at.y) <= SNAP_PX) return { p: F.origin, n: null, on: uiText("原点", "Origin") };
  const zN = normalize3(F.z), g = rayPlane(ray.origin, ray.dir, zN, dot3(zN, F.origin));
  if (g && dot3(sub3(g, ray.origin), ray.dir) > 0) return { p: g, n: null, on: "地面" };
  return null;
}

/** 对齐（老的马后炮「对齐」三种）：法向 = 贴着落点的面 / 点；世界 = 世界的 X Y Z；物件 = 所在物件自己的轴（上下文坐标架）。 */
type Align = "normal" | "world" | "object";
/** 基本体的计划（老的 Editor.primitivePlan 原样）。工具起手的对齐 = 落在点 / 边 / 面上 = 法向，原点 / 地面 = 世界（alignOf）；小窗里能换成三种的哪一种。 */
const alignOf = (A: Anchor): Align => (A.n ? "normal" : "world");
function planOf(kind: PrimitiveKind, A: Anchor, M: M34, F: { readonly x: Pt3; readonly y: Pt3; readonly z: Pt3 }) {
  const Xi = inv(M);
  const frameW = (spin: number, align: Align): Frame => {
    let z: Pt3, x0: Pt3;
    if (align === "world") { z = { x: 0, y: 0, z: 1 }; x0 = { x: 1, y: 0, z: 0 }; }
    else if (align === "object") { z = normalize3(F.z); x0 = normalize3(F.x); }
    else { z = A.n ?? normalize3(F.z); x0 = A.e ?? normalize3(F.x); }   // 法向对齐：X 顺着落点看的那条边（没有 = 上下文 X）
    let x = sub3(x0, scale3(z, dot3(x0, z)));
    if (len3(x) < 1e-6) { const y0 = normalize3(F.y); x = sub3(y0, scale3(z, dot3(y0, z))); }
    x = normalize3(x);
    if (spin) { const y0 = cross3(z, x); x = normalize3(add3(scale3(x, cos(spin)), scale3(y0, sin(spin)))); }
    return { o: A.p, x, y: cross3(z, x), z };
  };
  const toLocal = (f: Frame): Frame => ({ o: applyPt(Xi, f.o), x: normalize3(applyDir(Xi, f.x)), y: normalize3(applyDir(Xi, f.y)), z: normalize3(applyDir(Xi, f.z)) });
  const scaleL = len3(applyDir(Xi, { x: 1, y: 0, z: 0 })) || 1;
  return { world: frameW(0, alignOf(A)), plan: (sizeW: number, spin = 0, aspect = 1, align = alignOf(A)) => ({ frame: toLocal(frameW(spin, align)), size: primitiveDims(kind, sizeW * scaleL, aspect) }) };
}

const xyz = (p: Pt3): [number, number, number] => [p.x, p.y, p.z];

/** 预演的线框（2026-12-02，user：「需要做成那种支持对齐和拾取的…会有一个虚框或者预演。而不是盲点」）：按下之前，点一下会放出来的那个形状的轮廓，
 *  世界坐标，坐标架 f、尺寸 dims 和 mesh.add_primitive 同一个意思（原点在底面中心 / 球心）。画法走引导线（不沿哪根轴的那种颜色）。 */
const GHOST_SEGMENTS = 32;
function ghostOf(kind: PrimitiveKind, f: Frame, dims: readonly [number, number, number]): Guide[] {
  const P = (a: number, b: number, c: number): Pt3 => add3(f.o, add3(add3(scale3(f.x, a), scale3(f.y, b)), scale3(f.z, c)));
  const out: Guide[] = [], seg = (a: Pt3, b: Pt3): void => { out.push({ a, b, axis: null }); };
  const loop = (pts: Pt3[]): void => { for (let i = 0; i < pts.length; i++) seg(pts[i], pts[(i + 1) % pts.length]); };
  const ring = (rx: number, ry: number, z: number): Pt3[] => Array.from({ length: GHOST_SEGMENTS }, (_, i) => P(rx * cos(2 * Math.PI * i / GHOST_SEGMENTS), ry * sin(2 * Math.PI * i / GHOST_SEGMENTS), z));
  const [s0, s1, s2] = dims;
  if (kind === "circle_loop") loop(ring(s0, s1, 0));
  else if (kind === "square_loop" || kind === "plane") { const w = s0 / 2, d = s1 / 2; loop([P(-w, -d, 0), P(w, -d, 0), P(w, d, 0), P(-w, d, 0)]); }
  else if (kind === "box") {
    const w = s0 / 2, d = s1 / 2, h = s2, b = [P(-w, -d, 0), P(w, -d, 0), P(w, d, 0), P(-w, d, 0)], t = [P(-w, -d, h), P(w, -d, h), P(w, d, h), P(-w, d, h)];
    loop(b); loop(t); for (let i = 0; i < 4; i++) seg(b[i], t[i]);
  } else if (kind === "cylinder" || kind === "cone") {
    const r = s0, h = s2, b = ring(r, r, 0), side = [0, 1, 2, 3].map((k) => (k * GHOST_SEGMENTS) / 4);
    loop(b);
    if (kind === "cylinder") { const t = ring(r, r, h); loop(t); for (const k of side) seg(b[k], t[k]); }
    else { const apex = P(0, 0, h); for (const k of side) seg(b[k], apex); }
  } else {   // 球：三个大圆
    const r = s0, xy = ring(r, r, 0);
    loop(xy);
    loop(Array.from({ length: GHOST_SEGMENTS }, (_, i) => P(r * cos(2 * Math.PI * i / GHOST_SEGMENTS), 0, r * sin(2 * Math.PI * i / GHOST_SEGMENTS))));
    loop(Array.from({ length: GHOST_SEGMENTS }, (_, i) => P(0, r * cos(2 * Math.PI * i / GHOST_SEGMENTS), r * sin(2 * Math.PI * i / GHOST_SEGMENTS))));
  }
  return out;
}
/** 落点 → 吸附标记的种类（画面上的颜色归交互外围的表）。地面不出标记，只画预演。 */
const ANCHOR_MARK: Readonly<Record<string, string>> = { "点": "endpoint", "边": "on-edge", "面": "on-face", "原点": "origin" };

/** 提示表（UX 表第 6 件）：按在点 / 面 / 原点 / 地面上拖 = 拉出大小，点一下 = 用工具条上的尺寸。 */
const CREATE_KEYS: ToolKeys = { any: [{ keys: uiText("拖", "Drag"), does: "拉出大小" }, { keys: uiText("点", "Click"), does: "用工具条上的尺寸" }] };
export const CREATE_TOOL: ToolClass = {
  id: "create",
  phonology: { penLight: "hover" },   // 笔轻按是悬停、重按才算点选（输入模块施工单第 14 刀；之前在立场表 PEN_PRESS）。拉出照笔的设计稿第三节「轻按找位置，重按定位置」
  mode: {
    kind: "no-selection-command",
    movedRows: true,   // 在修改器算出来的那一半上起手：坐标架照那一半换回存着的坐标（左手的），mesh.add_primitive 把面翻回朝外（2026-12-09，试行）；在空处起手、落在不留的那一半 = 命令收尾时整块翻过来（ops/keep-side.ts）
    keys: CREATE_KEYS,
    /** 按下之前（2026-12-02）：落点的吸附标记 + 拾取高亮（落在哪个点 / 边 / 面上）+ 点一下会放出来的那个形状的线框 + 提示行一句。落点和朝向和按下时同一份（anchorAt、planOf）。 */
    hover(ctx, at) {
      const clear = (why: string): void => { ctx.mark(null); ctx.guides([]); ctx.hint(why); };
      const layer = ctx.layer;
      if (!meshViewOf(ctx.reader, layer)) { clear("拉出：只在自由建模（网格体）里"); return; }
      const kind = String(ctx.config.options.kind) as PrimitiveKind, P = PRIMITIVES[kind];
      if (!P) { clear(`拉出：不认识的形状 ${String(ctx.config.options.kind)}`); return; }
      const A = anchorAt(ctx, at), LM = ctx.activeMatrix();
      if (!A || !LM) { clear(`拉出${P.label}：移到点 / 边 / 面 / 原点 / 地面上`); return; }
      const tapSize = Number(ctx.config.options.size), f = planOf(kind, A, LM, ctx.world().frame).world;
      const mk = ANCHOR_MARK[A.on];
      ctx.mark(mk ? { at: A.p, kind: mk, on: A.ref ?? null } : null);
      ctx.guides(tapSize > 0 ? ghostOf(kind, f, primitiveDims(kind, tapSize)) : []);
      ctx.hint(`拉出${P.label}：落在${A.on}上 · 点 = ${P.measure} ${fmtLen(tapSize)} · 拖 = 拉出大小`);
    },
    begin(ctx, at) {
      const layer = ctx.layer;
      if (!meshViewOf(ctx.reader, layer)) {   // 几何类型不是 mesh = null（上岸表第 100 件；自由建模的命令只改 mesh 的定义）
      ctx.hint("拉出：只在自由建模（网格体）里"); return null; }
      const A = anchorAt(ctx, at);
      const wpp0 = A ? worldPerPx(at.pf, at.vp, A.p) : null;
      if (!A || !wpp0) { ctx.hint("拉出：按在点 / 面 / 原点 / 地面上"); return null; }
      const kind = String(ctx.config.options.kind) as PrimitiveKind, P = PRIMITIVES[kind];
      if (!P) { ctx.hint(`拉出：不认识的形状 ${String(ctx.config.options.kind)}`); return null; }
      const tapSize = Number(ctx.config.options.size), lockAspect = !!ctx.config.options.lockAspect;
      const LM = ctx.activeMatrix();   // 这一层摆在世界里的矩阵：问表（第五十三刀；以前这里走一遍文件）
      if (!LM) { ctx.hint("拉出：当前这一层已经不在了"); return null; }
      const CF = ctx.world().frame;   // 上下文坐标架（老的 contextFrame）：按下那一刻的
      const { world: f, plan } = planOf(kind, A, LM, CF);   // f = 底面的坐标架（还没转）：拖长宽比量在它的两根轴上，第二步的环也画在它上面
      const down = { x: at.x, y: at.y };

      // 第一步。点还是拖由输入抽象层分（at.motion；UX 表第 2 件，2026-11-30）：这里不再自己量容差
      const dragging = at.motion === "drag";
      let tapped = false;
      // 第二步：拖出来的尺寸、朝向 = base + (指针现在绕法向的角 − refAng)
      let phase: "size" | "orient" = "size", size = 0, aspect = 1, spin = 0, base = 0, refAng: number | null = null;
      let pressAt: { x: number; y: number } | null = null, turning = false;
      let lastCalls: readonly ApiCall[] | null = null;   // 第一步最后一帧交的（第一步里打了数：底座改问 typed，交回这一份，样子不变）
      let typedAng: number | null = null;   // 第二步里打着的角度（打了数底座问 typed、不问 frame；frame 来了 = 没在打）：右键落定时按它

      const align0 = alignOf(A);
      /** 圆的段数：手势里滚轮改（只管这一下）。 */
      let seg = SEGMENTS;
      const callOf = (sizeW: number, sp: number, asp: number, align: Align, seg: number): ApiCall => {
        const { frame, size: sz } = plan(sizeW, sp, asp, align);
        return { name: "mesh.add_primitive", args: { asset: layer, kind, frame: { o: xyz(frame.o), x: xyz(frame.x), y: xyz(frame.y), z: xyz(frame.z) }, size: sz, ...(P.round ? { segments: seg } : {}) } };
      };
      let last: { sizeW: number; sp: number; asp: number } | null = null;   // 最近交出去的那一份的参数（落定的就是最后一帧的：小窗从它起）
      const callFor = (sizeW: number, sp: number, asp: number): ApiCall => { last = { sizeW, sp, asp }; return callOf(sizeW, sp, asp, align0, seg); };
      const say = (sizeW: number, sp: number, asp: number): string =>
        `拉出${P.label}（${Math.abs(asp - 1) > 1e-9 ? `宽 ${fmtLen(sizeW)} × 深 ${fmtLen(sizeW * asp)}` : `${P.measure} ${fmtLen(sizeW)}`}${sp ? ` · 朝向 ${fmtDeg(sp)}` : ""}${P.round ? ` · ${seg} 段` : ""}）`;
      /** 拖出来的尺寸（世界长度：边长 / 直径 = 拖的距离 × 2）；没拖 / 量不出 = null。 */
      const dragSize = (s: PointerSample): number | null => {
        if (!dragging) return null;
        const wpp = worldPerPx(s.pf, s.vp, A.p), d = wpp ? hypot(s.x - down.x, s.y - down.y) * wpp : null;
        return d !== null && d > 1e-9 ? 2 * d : null;
      };
      /** 拖出来的尺寸 + 长宽比：平的几种、没锁比例（Shift 反过来）= 指针落在底面上那一点在坐标架两根轴上各多远 × 2；别的 = 正方 / 正圆。 */
      const dragDims = (s: PointerSample): { size: number; aspect: number } | null => {
        const sz = dragSize(s);
        if (sz === null) return null;
        const lock = lockAspect !== s.mods.shift;
        if (!isFlatPrimitive(kind) || lock) return { size: sz, aspect: 1 };
        const r = s.pf.ray(s.x, s.y, s.vp), q = rayPlane(r.origin, r.dir, f.z, dot3(f.z, f.o));
        if (!q) return { size: sz, aspect: 1 };   // 看底面看到侧边：退回正方
        const d = sub3(q, f.o), w = 2 * Math.abs(dot3(d, f.x)), h = 2 * Math.abs(dot3(d, f.y)), big = Math.max(w, h);
        if (big < 1e-9) return null;
        const W = Math.max(w, 0.01 * big), H = Math.max(h, 0.01 * big);   // 贴着一根轴拖：另一边留 1%，不长零面积的东西
        return { size: W, aspect: H / W };
      };
      /** 指针打在底面那个平面上、绕法向的角（相对没转时的 x）；看平面看到侧边 / 打不到 = null。 */
      const angleAt = (s: PointerSample): number | null => {
        const r = s.pf.ray(s.x, s.y, s.vp), q = rayPlane(r.origin, r.dir, f.z, dot3(f.z, f.o));
        if (!q || hypot(q.x - f.o.x, q.y - f.o.y, q.z - f.o.z) < 1e-9) return null;
        return angleAbout(f.o, f.z, add3(f.o, f.x), q);
      };
      const orientTo = (s: PointerSample): void => {
        const a = angleAt(s);
        if (a === null) return;
        if (refAng === null) { refAng = a; base = spin; return; }
        const d = a - refAng;
        let ang = base + atan2(sin(d), cos(d));
        if (s.mods.shift) { const step = SHIFT_STEP_DEG * Math.PI / 180; ang = Math.round(ang / step) * step; }
        else {
          const q = Math.PI / 2, near = Math.round(ang / q) * q;   // 先吸起始朝向（看的那条边）的 0 / 90 / 180 / 270°，再吸上下文的轴
          if (Math.abs(ang - near) <= AXIS_SNAP_DEG * Math.PI / 180) ang = near;
          else { const hit = axisAlignAngle(f.o, f.z, add3(f.o, f.x), CF, ang, AXIS_SNAP_DEG); if (hit) ang = hit.ang; }
        }
        spin = atan2(sin(ang), cos(ang));
      };
      /** 定朝向的环（量角器那一圈）：套在基本体外面（方的半对角 ≈ 0.71 × 边长，圆的半径 = 0.5 × 直径）。 */
      const ring = (c: ToolCtx, sp: number): void => {
        const R = 0.8 * size * Math.max(1, aspect), on = (t: number): Pt3 => add3(f.o, add3(scale3(f.x, R * cos(t)), scale3(f.y, R * sin(t))));
        const gs: Guide[] = [];
        for (let i = 0; i < RING_SEGMENTS; i++) gs.push({ a: on(2 * Math.PI * i / RING_SEGMENTS), b: on(2 * Math.PI * (i + 1) / RING_SEGMENTS), axis: null });
        gs.push({ a: f.o, b: on(0), axis: null }, { a: f.o, b: on(sp), axis: null });   // 没转时的 x 方向 + 现在的朝向
        c.guides(gs);
      };
      /** 第二步的一帧：环 + 提示（还没转 = 怎么用；转了 = 现在多大、朝哪）+ 调用。 */
      const orientCalls = (c: ToolCtx, sp: number): readonly ApiCall[] => {
        ring(c, sp);
        c.hint(sp ? say(size, sp, aspect) : "拉出 ②/②：转一转定朝向（鼠标绕着环转 / 笔按下拖着转；每 90° 和贴轴会吸）");
        return [callFor(size, sp, aspect)];
      };

      const gesture: ToolGesture = {
        label: uiText("拉出", "Pull"),
        keys: (phase) => [...(phase === "wait" ? [{ keys: uiText("点", "Click"), does: uiText("落定", "Confirm") }] : []), { keys: uiText("按住 Shift", "Hold Shift"), does: "比例锁反过来（转的时候 15° 一档）" }, { keys: uiText("右键", "Right click"), does: "不转、直接落定" }, ...(P.round ? [{ keys: "滚轮", does: uiText("段数", "Segments") }] : [])],
        wheel(_c, n, mods) {
          if (!P.round || mods.ctrl || mods.alt) return false;
          seg = Math.min(SEGMENTS_MAX, Math.max(SEGMENTS_MIN, seg + n));
          return true;
        },
        frame(c, s) {
          typedAng = null;
          if (phase === "orient") {
            if (pressAt && !turning) return orientCalls(c, spin);   // 再按下是点（笔点一下手抖 ≠ 转）
            orientTo(s);
            return orientCalls(c, spin);
          }
          if (tapped) { c.hint(say(tapSize, 0, 1)); return (lastCalls = [callFor(tapSize, 0, 1)]); }
          if (!dragging) { c.hint("拉出 ①/②：拖出来定大小，松手后转朝向"); return (lastCalls = null); }
          const dims = dragDims(s);
          if (!dims) { c.hint("拉出：拖得太短，没建；点一下 = 用工具条上的尺寸"); return (lastCalls = null); }
          c.hint(say(dims.size, 0, dims.aspect));
          return (lastCalls = [callFor(dims.size, 0, dims.aspect)]);
        },
        typed(c, text) {
          if (phase !== "orient") return lastCalls;   // 第一步不收数（老的也只在第二步打角度）
          const v = parseQuantity(text, { q: "angle" });
          if (typeof v !== "number") { typedAng = null; c.hint(`拉出：${v.error}`); return orientCalls(c, spin); }
          typedAng = v;
          return orientCalls(c, v);
        },
        /** 拉出大小之后等着转朝向的那一步：旁边挂「不转了」（= 右键：照没转的朝向落定）和「取消」。user 2026-12-03「特别是创建，我一直想逃那个旋转，键鼠快捷模式也统一要」。 */
        page() { return phase === "orient" ? { pin: { center: A.p, radius: 0 }, side: "right-below", items: [{ id: "finish", label: "不转了", icon: "check", hint: uiText("右键", "Right click"), action: GESTURE_SECONDARY }, { id: "cancel", label: uiText("取消", "Cancel"), icon: "x", hint: "Esc", action: GESTURE_CANCEL }] } : null; },
        more: (_c, s) => phase !== "orient" && dragging && !!dragDims(s),   // = lift 会交什么，只问不改
        lift(_c, s) {
          if (phase === "orient") return false;   // 第二步：点一下 / 拖着转完松手 = 落定（底座照最后一帧落）
          if (!dragging) { tapped = true; return false; }   // 点一下 = 马前炮
          const dims = dragDims(s);
          if (!dims) return false;   // 拖得太短：最后一帧交的是空的，什么都不建
          // 进第二步：从松手那一点的方向起算（不转），环出来
          phase = "orient"; size = dims.size; aspect = dims.aspect; spin = base = 0; pressAt = null; turning = false;
          refAng = angleAt(s);
          return true;
        },
        /** 右键 = 不要环（老的 commitInPlace 原样）：拖着定大小时 / 第二步里，都按起始朝向落定，打了角度就按打的；还没拖出大小 = 取消。 */
        secondary(c, s) {
          if (phase === "orient") return orientCalls(c, typedAng ?? 0);
          const dims = dragDims(s);
          if (!dims) return null;
          c.hint(say(dims.size, 0, dims.aspect));
          return [callFor(dims.size, 0, dims.aspect)];
        },
        press(_c, s) {   // 第二步再按下：从现在的朝向接着转（不跳）；是拖才转（输入抽象层分的），松手落定
          pressAt = { x: s.x, y: s.y }; turning = s.motion === "drag"; base = spin; refAng = angleAt(s);
        },
        /** 落定后的小窗（老的右下「刚才：」，字段照老的 Editor.addPrimitive）：对齐、尺寸（平的几种 = 宽 / 深）、段数（圆的几种）、朝向。
         *  改了 = 同一条 mesh.add_primitive 换参数（落点不变）。尺寸不是正数 = 做不成；段数照传，合不合法归命令（3 到 1024）。 */
        lastStepEdit() {
          if (!last) return null;
          const flat = isFlatPrimitive(kind), done = last;
          const len = (label: string, def: number): OptionDef => ({ kind: "number", label, def, min: 0.001, max: 10000, step: 0.1, quantity: { q: "length" }, scope: "session" });
          const fields: { key: string; def: OptionDef }[] = [
            { key: "align", def: { kind: "enum", label: uiText("对齐", "Align"), def: align0, scope: "session", values: [{ id: "normal", label: uiText("法向", "Normal"), hint: "贴着点到的面 / 点（默认）" }, { id: "world", label: uiText("世界", "World"), hint: "世界的 X Y Z" }, { id: "object", label: "物件", hint: "所在物件自己的轴" }] } },
            { key: "size", def: { ...len(flat ? (P.measure === "直径" ? "宽（直径）" : uiText("宽", "Width")) : P.measure, done.sizeW), pinned: "bar" } as OptionDef },   // pinned: "bar" = 马后炮折叠时也露（UX 表第 43 件）
            ...(flat ? [{ key: "depth", def: { ...len(P.measure === "直径" ? "深（直径）" : uiText("深", "Depth"), done.sizeW * done.asp), pinned: "bar" } as OptionDef }] : []),
            ...(P.round ? [{ key: "segments", def: { kind: "number", label: uiText("段数", "Segments"), def: seg, min: SEGMENTS_MIN, max: SEGMENTS_MAX, step: 1, scope: "session" } as OptionDef }] : []),
            { key: "spin", def: { kind: "number", label: uiText("朝向", "Orientation"), def: done.sp, min: -2 * Math.PI, max: 2 * Math.PI, step: Math.PI / 12, quantity: { q: "angle" }, scope: "session" } },
          ];
          const values: Record<string, OptionValue> = { align: align0, size: done.sizeW, spin: done.sp };
          if (flat) values.depth = done.sizeW * done.asp;
          if (P.round) values.segments = seg;
          return {
            title: `拉出${P.label}`, fields, values,
            changed(v) {
              const w = Number(v.size), d = Number(v.depth), al = String(v.align) as Align;
              if (!(w > 0) || (flat && !(d > 0)) || !(al === "normal" || al === "world" || al === "object")) return null;
              return [callOf(w, Number(v.spin) || 0, flat ? d / w : 1, al, P.round ? Math.round(Number(v.segments)) : seg)];
            },
          };
        },
      };
      return gesture;
    },
  },
  /** 快捷工具的变体（2026-12-02）：Shift+A 菜单选了形状之后进一次，④ 直接指令式——悬停、按下用上面那一份，放完退回原来的模式工具。 */
  shortcut: { kind: "direct-command" },
};
