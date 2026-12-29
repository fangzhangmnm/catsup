// src/freeform/tools/knife.ts —— 新页面的「切割」（左柱「切割」，id = knife）和环切（Ctrl+R 键盘起手）。上岸表第 13 件。
// created 2026-11-28 by Claude Opus 5.5。交出去的命令：刀 = mesh.knife（src/freeform/ops/knife.ts，照 Blender knife_make_cuts），环切 = mesh.cutLoop（src/freeform/ops/loop-cut.ts）。
// 刀（照 Blender 的刀工具：一下一下点，最后一起落刀，整串一步撤销）：
//   · 点一下（笔：重按）= 下一个刀点：点在点上 = 那个点；点在边上 = 边上那一处（离两头太近 = 那一头）；点在面上 = 面里那一点。只认这一层自己的、没锁的。
//   · 两个刀点之间：沿屏幕上连着两点的那条直线，穿过相连的面一张一张走过去（每过一条边落一个刀点）；走不通（中间断开了、两点不在相连的面上）= 这一下不算，提示行说。
//     Blender 是在屏幕上找这条直线碰到的所有看得见的边（可以跨过不相连的几块）；我们只沿相连的面走。
//   · 收刀：回车 / 再点一下最后那个刀点 / 笔抬起来 = 落刀；Esc / 右键 = 全部不要（Blender 同）。前三样是底座的全局规则（UX 表第 3 件），这里不写。
//   · 预演：已经下的刀点切好的样子；光标那一处标一个点、从上一个刀点画一条线。
//   · 这一刀已经有的刀点（点下的和穿过边时落下的）吸得到：拾取时把它们交给底座（ctx.pick 带的 extraSnapTargets，只交点），点中了 = 用原来那个刀点，所以刀线能回到自己的刀点、能在面里围一圈。
//     「够不够近、挡没挡」归拾取，这里不量（2026-12-02，Claude Fable 5.2；讨论 ai-docs/talks/20261202-knife-cannot-pick-its-own-points.md）。吸到已经画出的刀线没做。
//   · 没搬的：吸到中点 / 按角度吸（Blender 的 Ctrl / C）、切穿（Z）、E 另起一刀、只切选中的。
// 环切（左栏「环切」，id = loopCut；Ctrl+R = 它的快捷工具的变体）：②b 立即选择指令式模式工具，和挤出、倒角一样（user 2026-12-02：「改成【立即选择指令式建模工具】」「我记得blender你还可以调整环切的位置的。做对」）。
//   按下的那一下定对象，之后定量（照 Blender 的环切 + 边滑两步）：
//   · 悬停 = 预选：光标下面那条边（点在面上 = 这张面里离光标最近的那条边）走出来的那一圈、按现在的几刀画成引导线。引导线是单独画的预选，不是预演
//     （Blender 同：editmesh_preselect_edgering.cc）；哪条边、哪一圈、相邻边的方向问的都是命令那边的同一份（edgeUnder / edgeRing / ringSides），自己只算「每条边 k/(n+1) 处」。
//   · 按下 = 这一圈定了，之后不换边。量 = 沿边滑多少（命令的 factor，−1 到 1）：光标沿按下的那条边（屏幕上）离按下那一点走了多远，正 = 往这条边写的第二个点那边；
//     离正中不到 CENTER_DETENT = 算正中。按住拖 = 滑，松手落定；点一下 = 切在正中、不落定，接着不按着挪 = 滑，再点一下 = 落定（Blender 的两步）；
//     右键 = 回正中落定（Blender 滑的时候右键 = 不滑）；手势里打数 = 滑多少；Esc 取消。笔抬起 = 落定（底座的全局规则），所以笔点一下 = 切在正中。
//   · 切几刀：配置表 loopCut 那一行的「几刀」，标着 wheel——悬停、进着快捷工具、手势里滚轮 / PageUp / PageDown 改它，规矩在交互内核；这里每一帧照 ctx.config 读。
//   · 切完小窗里改几刀、滑多少、平滑度。没搬的：Blender 滑的时候的 E 等宽、F 翻边、C 夹住、Shift 微调。
//   选区照 Blender：先清掉这一层的选区，切完选连出来的那一圈边。
//   Ctrl+R = 这个工具类型的快捷工具的变体，直接指令式快捷工具：进来不起手，等下一下按下（UX 表第 40 件）。
import { uiText } from "../../controller/ui-language.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { MeshView } from "../kernel/edit-mesh.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { applyM, invM, layerGeom, selectionSphere, type M34 } from "./layer-points.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { clickCalls } from "../../systems/select/index.ts";
import { activeSelectionOf } from "../../document-model/geometry-type/mesh.ts";
import type { OptionDef, OptionValue } from "../../controller/tool-options.ts";
import { pointedSample, type PickHit } from "../../systems/pick/index.ts";
import { GESTURE_CANCEL, GESTURE_FINISH, type PointerSample, type ToolClass, type ToolCtx, type ToolGesture, type ToolKeys } from "../../user-space/tools/tool.ts";
import type { KnifeEdge, KnifeVert } from "../ops/knife.ts";
import { edgeRing, ringSides } from "../ops/loop-cut.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

/** 刀点离边的一头不到这么多（按边长的比例）= 就是那一头（免得切出看不见的碎边）。 */
const END_T = 1e-3;
type V3 = [number, number, number];
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const toPt = (v: readonly number[]): Pt3 => ({ x: v[0], y: v[1], z: v[2] });
const toV = (p: Pt3): V3 => [p.x, p.y, p.z];

/** 一个刀点：给命令的样子、去重的键、本地坐标（存着的那一份的坐标）、在哪几张面上、画在世界里用哪个矩阵（M：点中的是哪一次出现；2026-12-09，刀点可以落在修改器算出来的那一半上）。 */
interface Stop { readonly kv: KnifeVert; readonly key: string; readonly local: V3; readonly faces: readonly number[]; readonly M: M34 }
/** 下了的一下：刀点 + 点在屏幕哪里（算「沿屏幕直线」用）。 */
interface Placed { readonly stop: Stop; readonly sx: number; readonly sy: number; readonly pf: PointerSample["pf"]; readonly vp: PointerSample["vp"] }

const pointStop = (V: MeshView, p: number, M: M34): Stop => ({ kv: { point: p }, key: `p${p}`, local: [...V.pointAt(p)] as V3, faces: V.facesOfPoint(p), M });
/** 边上 t 处（t 从这条边写的第一个点量）；离两头太近 = 那一头。 */
function edgeStop(V: MeshView, e: number, t: number, M: M34): Stop {
  const [a, b] = V.edgePoints(e);
  if (t <= END_T) return pointStop(V, a, M);
  if (t >= 1 - END_T) return pointStop(V, b, M);
  const pa = V.pointAt(a), pb = V.pointAt(b);
  return { kv: { edge: e, t }, key: `e${e}:${t.toFixed(9)}`, local: [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t], faces: V.facesOnPair(a, b), M };
}
const worldOf = (s: Stop): Pt3 => applyM(s.M, toPt(s.local));
const sameM = (a: M34, b: M34): boolean => a.every((v, i) => v === b[i]);

/** 拾取到的 → 刀点。不是这一层自己的 / 锁着 = null。 */
/** 吸附开着、勾了取整时刀点在边上的那一档（世界长度，米）；没开 = null（UX 表第 86 件，2026-12-03：刀的吸附只接取整，吸到点和边是常驻的）。 */
function knifeStep(ctx: ToolCtx, at: PointerSample): number | null {
  const o = ctx.config.options, L = Number(o.snapLength);
  return ctx.snaps(at) && o.snapToGrid === true && L > 0 ? L : null;
}
/** 边上的比例取整：从近的那一头量，取 step（世界长度）的整数倍；边比一档还短 = 原样。 */
function roundOnEdge(M: M34, d: V3, t: number, step: number): number {
  const w = applyM(M, toPt(d)), o = applyM(M, { x: 0, y: 0, z: 0 }), Lw = hypot(w.x - o.x, w.y - o.y, w.z - o.z);
  if (!(Lw > step)) return t;
  const near = t <= 0.5, along = (near ? t : 1 - t) * Lw, r = Math.min(Lw, Math.round(along / step) * step) / Lw;
  return near ? r : 1 - r;
}
function stopOfHit(ctx: ToolCtx, V: MeshView, h: PickHit | null, stepLen: number | null = null): Stop | null {
  const layer = ctx.layer;
  if (!h || h.locked || h.asset !== layer || h.path.length !== ctx.layerPath.length || !h.path.every((x, i) => x === ctx.layerPath[i])) return null;
  // 这一下点中的那一次出现的矩阵（点在修改器算出来的那一半上 = 乘过位移换算的；底座给，2026-12-09）：每个刀点各自换回存着的坐标
  const om = ctx.occurrenceMatrix(h), M: M34 | null = om ? Array.from(om) : null;
  if (!M) return null;
  const local = toV(applyM(invM(M), h.at));
  if (h.domain === "point") return pointStop(V, h.row, M);
  if (h.domain === "edge") {
    const [a, b] = V.edgePoints(h.row), pa = V.pointAt(a), d = sub(V.pointAt(b), pa), dd = dot(d, d);
    const t = dd > 0 ? Math.max(0, Math.min(1, dot(sub(local, pa), d) / dd)) : 0.5;
    return edgeStop(V, h.row, stepLen !== null ? roundOnEdge(M, d, t, stepLen) : t, M);
  }
  return { kv: { face: h.row, at: local }, key: `f${h.row}:${local.map((x) => x.toFixed(9)).join(",")}`, local, faces: [h.row], M };
}

/** 在一次出现（M）里从 A 往 B 走：沿屏幕上 A→B 那条直线（= 过两条视线的平面）穿过相连的面。toEnd = 走到 B 的面上才算到（同一次出现）；
 *  不是 = B 在别的一次出现里，只朝它在屏幕上的方向走，走到走不动为止（到了开口的边，比如镜像面上的那一圈）。交回走过的刀点、一段一段的刀线、到没到。 */
function walkIn(V: MeshView, M: M34, A: Placed, B: Placed, toEnd: boolean): { stops: Stop[]; edges: { a: number; b: number; face: number }[]; reached: boolean } {
  const Minv = invM(M), stops: Stop[] = [A.stop], edges: { a: number; b: number; face: number }[] = [];
  const Bl = toEnd ? B.stop.local : toV(applyM(Minv, worldOf(B.stop)));   // B 在这一次出现里的位置
  if (toEnd) {
    const shared = A.stop.faces.find((f) => B.stop.faces.includes(f));
    if (shared !== undefined) { stops.push(B.stop); edges.push({ a: 0, b: 1, face: shared }); return { stops, edges, reached: true }; }
  }
  // 刀的平面（本地坐标）：过 A、B 和 A 那条视线
  const Aw = applyM(M, toPt(A.stop.local)), ray = A.pf.ray(A.sx, A.sy, A.vp);
  const Cw = { x: Aw.x + ray.dir.x, y: Aw.y + ray.dir.y, z: Aw.z + ray.dir.z };
  const Al = A.stop.local, n = cross(sub(Bl, Al), sub(toV(applyM(Minv, Cw)), Al)), nl = hypot(...n);
  if (!(nl > 0)) return { stops, edges, reached: false };
  const N: V3 = [n[0] / nl, n[1] / nl, n[2] / nl], d0 = dot(N, Al);
  // 屏幕上的进度：0 = A，1 = B
  const dx = B.sx - A.sx, dy = B.sy - A.sy, dd = dx * dx + dy * dy;
  const sOf = (local: readonly number[]): number => {
    const q = A.pf.project?.(applyM(M, toPt(local)), A.vp);
    return q && dd > 0 ? ((q.x - A.sx) * dx + (q.y - A.sy) * dy) / dd : NaN;
  };
  const visited = new Set<number>();
  let cur = A.stop, sCur = 0, curIdx = 0;
  for (let guard = 0; guard < 10000; guard++) {
    const cands = cur.faces.filter((f) => !visited.has(f));
    const end = toEnd ? cands.find((f) => B.stop.faces.includes(f)) : undefined;
    if (end !== undefined) { stops.push(B.stop); edges.push({ a: curIdx, b: stops.length - 1, face: end }); return { stops, edges, reached: true }; }
    let best: { face: number; stop: Stop; s: number } | null = null;
    for (const f of cands) {
      const ring = V.ringPoints(f);
      for (let i = 0; i < ring.length; i++) {
        const u = ring[i], v = ring[(i + 1) % ring.length], pu = V.pointAt(u), pv = V.pointAt(v);
        const du = dot(N, pu) - d0, dv = dot(N, pv) - d0, scale = Math.max(1e-12, hypot(...sub(pu, pv)));
        let st: Stop | null = null;
        if (Math.abs(du) <= 1e-9 * scale) st = pointStop(V, u, M);
        else if (du * dv < 0) {
          const tt = du / (du - dv), e = V.edgeRowsOfPair(u, v)[0];
          if (e === undefined) continue;
          st = edgeStop(V, e, V.edgePoints(e)[0] === u ? tt : 1 - tt, M);
        }
        if (!st || st.key === cur.key || (("edge" in cur.kv) && ("edge" in st.kv) && cur.kv.edge === st.kv.edge)) continue;
        const s = sOf(st.local);
        if (!(s > sCur + 1e-9 && s < 1 + 1e-9)) continue;
        if (!best || s < best.s) best = { face: f, stop: st, s };
      }
    }
    if (!best) return { stops, edges, reached: false };
    visited.add(best.face);
    for (const f of cur.faces) if (f !== best.face && !best.stop.faces.includes(f)) visited.add(f);   // 走过的这一处旁边、不往前的面不回头
    stops.push(best.stop);
    edges.push({ a: curIdx, b: stops.length - 1, face: best.face });
    cur = best.stop; sCur = best.s; curIdx = stops.length - 1;
  }
  return { stops, edges, reached: false };
}

/** 从 A 走到 B。两个刀点在同一次出现里 = 在那里面走。不在（一个在存着的那一半、一个在修改器算出来的那一半；2026-12-09，试行）=
 *  两头各在自己那一次出现里朝对方走，走到走不动；两边停在同一条边上（或者同一个点上）= 在那里接上：存着的几何上切的是两段各自换回来的刀线。
 *  这里不认识修改器：只认「两个刀点画在世界里用的矩阵不一样」。接不上 = null（走不通）。 */
function walk(V: MeshView, A: Placed, B: Placed): { stops: Stop[]; edges: { a: number; b: number; face: number }[] } | null {
  if (A.stop.key === B.stop.key && sameM(A.stop.M, B.stop.M)) return null;
  if (sameM(A.stop.M, B.stop.M)) { const r = walkIn(V, A.stop.M, A, B, true); return r.reached ? r : null; }
  const ra = walkIn(V, A.stop.M, A, B, false), rb = walkIn(V, B.stop.M, B, A, false);
  const xa = ra.stops[ra.stops.length - 1], xb = rb.stops[rb.stops.length - 1];
  const meet = xa.key === xb.key || ("edge" in xa.kv && "edge" in xb.kv && xa.kv.edge === xb.kv.edge);
  if (!meet) return null;
  // 接上：A 那一路走完，接 B 那一路倒着走回 B（B 那一路的最后一个刀点 = A 那一路的最后一个）
  const stops = [...ra.stops], edges = [...ra.edges], idx = new Map<number, number>([[rb.stops.length - 1, ra.stops.length - 1]]);
  for (let i = rb.stops.length - 2; i >= 0; i--) { idx.set(i, stops.length); stops.push(rb.stops[i]); }
  for (const e of rb.edges) edges.push({ a: idx.get(e.b)!, b: idx.get(e.a)!, face: e.face });
  return { stops, edges };
}

/** 一串刀点 → 命令的刀网（同一个刀点只出现一次）；stops = 这一刀到现在全部的刀点（和 verts 一一对着）。没有刀线时 edges 是空的。走不通 = null。 */
function netOf(V: MeshView, placed: readonly Placed[]): { verts: KnifeVert[]; edges: KnifeEdge[]; stops: Stop[] } | null {
  const verts: KnifeVert[] = [], edges: KnifeEdge[] = [], stops: Stop[] = [], idx = new Map<string, number>();
  const at = (s: Stop): number => { let k = idx.get(s.key); if (k === undefined) { k = verts.length; idx.set(s.key, k); verts.push(s.kv); stops.push(s); } return k; };
  if (placed.length) at(placed[0].stop);
  for (let i = 1; i < placed.length; i++) {
    const w = walk(V, placed[i - 1], placed[i]);
    if (!w) return null;
    for (const e of w.edges) { const a = at(w.stops[e.a]), b = at(w.stops[e.b]); if (a !== b) edges.push({ a, b, face: e.face }); }
  }
  return { verts, edges, stops };
}

/** 提示表（UX 表第 6 件）：在这一层的模型上点 = 第一个刀点；Ctrl+R = 环切。 */
const KNIFE_KEYS: ToolKeys = {
  point: [{ keys: uiText("点", "Click"), does: "第一个刀点" }], edge: [{ keys: uiText("点", "Click"), does: "第一个刀点" }], face: [{ keys: uiText("点", "Click"), does: "第一个刀点" }],
  any: [{ keys: "Ctrl R", does: uiText("环切", "Loop Cut") }],
};
/** 环切的提示表：点在边上 / 面上 = 切那一圈。 */
const LOOP_CUT_KEYS: ToolKeys = {
  edge: [{ keys: uiText("点", "Click"), does: "切这一圈（正中），接着挪 = 沿边滑" }, { keys: uiText("拖", "Drag"), does: "切这一圈并沿边滑" }],
  face: [{ keys: uiText("点", "Click"), does: "切离光标最近那条边的一圈，接着挪 = 沿边滑" }, { keys: uiText("拖", "Drag"), does: "切并沿边滑" }],
  any: [{ keys: "滚轮", does: uiText("几刀", "Cuts") }],
};
/** 滑的量离正中不到这么多（factor）= 算正中：点两下不挪鼠标要切在正正中（独立的一个量，不从别的容差推）。 */
const CENTER_DETENT = 0.03;
/** 几刀的范围（同配置表 loopCut.cuts、落定后的小窗）。 */
const LOOP_CUTS_MIN = 1, LOOP_CUTS_MAX = 64;
/** 配置里的几刀（读不懂 = 1）。 */
const cutsOf = (c: ToolCtx): number => { const n = Math.round(Number(c.config.options.cuts)); return n >= LOOP_CUTS_MIN && n <= LOOP_CUTS_MAX ? n : LOOP_CUTS_MIN; };
export const KNIFE_TOOL: ToolClass = {
  id: "knife",
  phonology: { penLight: "hover" },   // 笔轻按是悬停、重按才算点选（输入模块施工单第 14 刀；之前在立场表 PEN_PRESS）。user 2026-12-11：「刀需要，因为容易点歪，insert extrude bevel不容易点歪」
  mode: {
    kind: "no-selection-command",
    movedRows: true,   // 刀点各自换（stopOfHit 问 ctx.occurrenceMatrix）：刀可以在修改器算出来的那一半上起手、从一半切到另一半（2026-12-09，试行）
    keys: KNIFE_KEYS,
    begin(ctx, at) { return startKnife(ctx, at); },
    hover(ctx, at) {
      const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
      if (!G || !V) return;
      const h = ctx.pick(at), s = stopOfHit(ctx, V, h);
      ctx.mark(s && h ? { at: worldOf(s), kind: "knife", on: h } : null);   // 拾取高亮 = 这一下会落刀点的那个点 / 边 / 面（UX 表第 6 件）
      ctx.hint(s ? uiText("切割", "Slice") : "切割：在这一层的模型上点");
    },
  },
  shortcut: { kind: "direct-command" },   // K
};

function startKnife(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const G = layerGeom(ctx), V0 = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !V0) { ctx.hint("这一层不是自由建模的几何"); return null; }
  const { layer } = G;
  const first = stopOfHit(ctx, V0, ctx.pick(at), knifeStep(ctx, at));
  if (!first) { ctx.hint("切割：在这一层的模型上点"); return null; }
  /** 刀点在屏幕上的位置 = 指着的那一格的正中（和拾取到的是同一条射线）。 */
  const placedAt = (stop: Stop, s: PointerSample): Placed => { const p = pointedSample(s); return { stop, sx: p.x, sy: p.y, pf: s.pf, vp: s.vp }; };
  const placed: Placed[] = [placedAt(first, at)];
  let cuts = 0;
  const view = (c: ToolCtx): MeshView | null => meshViewOf(c.reader, layer);
  /** 光标下的刀点：这一刀已经有的、还没落进网格的刀点和网格一起参加拾取（已经是网格的点的那些不用交）。ph = 拾取到的网格上的点 / 边 / 面（点中自己的刀点 = null）。 */
  const stopAt = (c: ToolCtx, V: MeshView, s: PointerSample): { stop: Stop | null; ph: PickHit | null } => {
    const own = (netOf(V, placed)?.stops ?? placed.map((p) => p.stop)).filter((st) => !("point" in st.kv));
    const r = c.pick(s, { points: own.map(worldOf) });
    if (r && r.domain === "extra") return { stop: r.kind === "point" ? own[r.index] : null, ph: null };
    return { stop: stopOfHit(c, V, r, knifeStep(c, s)), ph: r };
  };
  return {
    label: uiText("切割", "Slice"),
    keys: (phase) => (phase === "wait" ? [{ keys: uiText("点", "Click"), does: "下一个刀点" }] : []),
    frame(c, s) {
      const V = view(c);
      if (!V) return null;
      const { stop: h, ph } = stopAt(c, V, s), last = placed[placed.length - 1];
      c.mark(h ? { at: worldOf(h), kind: "knife", on: ph } : null);
      // 从上一个刀点到光标的引导线 = 真正会走出来的那条路：问的就是按下时的那个 walk（2026-12-02，user「一起做」；原来画两点之间的空间直线，弯的面上对不上，走不通时也照画）
      const w = h && !(h.key === last.stop.key && sameM(h.M, last.stop.M)) ? walk(V, last, placedAt(h, s)) : null;
      // 引导线画在各自那一次出现里：一段刀线两头是同一张面上的，画在它们所在的那一半（跨两半的那一处接在镜像面上，两边算出来是同一点）
      c.guides(w ? w.edges.map((e) => ({ a: applyM(w.stops[e.b].M, toPt(w.stops[e.a].local)), b: worldOf(w.stops[e.b]), axis: null })) : []);
      const net = netOf(V, placed);
      cuts = net ? net.edges.length : 0;
      c.hint(h && !(h.key === last.stop.key && sameM(h.M, last.stop.M)) && !w ? `切割：${placed.length} 个刀点；到光标这里走不通（要隔着相连的面，屏幕上的直线能穿过去），点了不算` : `切割：${placed.length} 个刀点`);
      if (!net || !net.edges.length) return null;
      const verts = net.verts.map((v): Record<string, number | number[]> => ("point" in v ? { point: v.point } : "edge" in v ? { edge: v.edge, t: v.t } : { face: v.face, at: [v.at[0], v.at[1], v.at[2]] }));
      return [{ name: "mesh.knife", args: { asset: layer, points: verts, edges: net.edges.map((e) => ({ a: e.a, b: e.b, face: e.face })) } }];
    },
    /** 等下一个刀点的时候，最后那个刀点旁边挂一个「完成」（= 回车 / 再点一下最后那个刀点；没有键盘的人用）。 */
    page() { const l = placed[placed.length - 1]; return { pin: { center: worldOf(l.stop), radius: 0 }, side: "right-below", items: [{ id: "finish", label: uiText("完成", "Finish"), icon: "check", hint: "↵", action: GESTURE_FINISH }, { id: "cancel", label: uiText("取消", "Cancel"), icon: "x", hint: "Esc", action: GESTURE_CANCEL }] }; },
    more: () => true,   // 刀点下完才算完：按住当中的重按 = 在这一点落一个刀点、接着下一个（底座 repress，2026-12-11）；抬笔 = 落刀
    lift() { return true; },   // 等下一下（笔抬起 = 落刀，底座管）
    press(c, s) {
      const V = view(c);
      if (!V) return;
      const h = stopAt(c, V, s).stop;
      if (!h) { c.hint("切割：这一下没点在这一层的模型上，不算"); return; }
      const next = placedAt(h, s);
      if (h.key === placed[placed.length - 1].stop.key && sameM(h.M, placed[placed.length - 1].stop.M)) return;
      if (!walk(V, placed[placed.length - 1], next)) { c.hint("切割：和上一个刀点之间走不通（要隔着相连的面，屏幕上的直线能穿过去），这一下不算"); return; }
      placed.push(next);
    },
    settled() { return cuts ? `切了 ${cuts} 段刀线` : undefined; },
  };
}

/** 光标下的那条边：点在边上 = 它；点在面上 = 这张面里屏幕上离光标最近的那条；点在点上 = 连着它的边里离光标最近的那条。 */
function edgeUnder(ctx: ToolCtx, V: MeshView, raw: PointerSample): { edge: number; M: M34 } | null {
  const h = ctx.pick(raw), at = pointedSample(raw);
  if (!h || h.locked || h.asset !== ctx.layer || h.path.length !== ctx.layerPath.length || !h.path.every((x, i) => x === ctx.layerPath[i])) return null;
  const om = ctx.occurrenceMatrix(h);   // 点中的那一次出现画在世界里用的矩阵：量屏幕上的距离、画预览都在光标所在的那一半（user 2026-12-10「只画在光标所在的那一半」）
  if (!om) return null;
  const M: M34 = Array.from(om);
  if (h.domain === "edge") return { edge: h.row, M };
  const cand = h.domain === "face" ? V.ringCorners(h.row).map((c) => V.cornerEdge(c)) : V.edgesOfPoint(h.row);
  let best: number | null = null, bd = Infinity;
  for (const e of cand) {
    if (e < 0) continue;
    const [a, b] = V.edgePoints(e), qa = at.pf.project?.(applyM(M, toPt([...V.pointAt(a)])), at.vp), qb = at.pf.project?.(applyM(M, toPt([...V.pointAt(b)])), at.vp);
    if (!qa || !qb) continue;
    const ex = qb.x - qa.x, ey = qb.y - qa.y, L = ex * ex + ey * ey, t = L > 0 ? Math.max(0, Math.min(1, ((at.x - qa.x) * ex + (at.y - qa.y) * ey) / L)) : 0;
    const dist = hypot(qa.x + ex * t - at.x, qa.y + ey * t - at.y);
    if (dist < bd) { bd = dist; best = e; }
  }
  return best === null ? null : { edge: best, M };
}

/** 这条边走出来的那一圈切 n 刀会切在哪（预选的引导线；Blender 切之前画的那几条黄线）：每条边上从 A 头量 k/(n+1) 处，同一张面里相邻两条之间一段。
 *  哪一圈、每条边哪一头是 A 头问命令那边（edgeRing / ringSides）：方向只有那一份判法（2026-12-02，user「引导线改用命令里那份方向判法」可以）。 */
function ringGuides(V: MeshView, M: M34, e: number, n: number): { a: Pt3; b: Pt3; axis: null }[] {
  const ring = edgeRing(V, e), side = ringSides(V, ring, e);
  const ends = ring.map((r): readonly [number, number] => { const [a, b] = V.edgePoints(r); return side.get(r) === b ? [b, a] : [a, b]; });
  const at = (x: readonly [number, number], t: number): Pt3 => { const p = V.pointAt(x[0]), q = V.pointAt(x[1]); return applyM(M, { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t, z: p[2] + (q[2] - p[2]) * t }); };
  const share = (x: readonly [number, number], y: readonly [number, number]): boolean => { const fy = V.facesOnPair(y[0], y[1]); return V.facesOnPair(x[0], x[1]).some((f) => fy.includes(f)); };
  const out: { a: Pt3; b: Pt3; axis: null }[] = [];
  const span = (x: readonly [number, number], y: readonly [number, number]): void => { for (let k = 1; k <= n; k++) out.push({ a: at(x, k / (n + 1)), b: at(y, k / (n + 1)), axis: null }); };
  for (let i = 0; i + 1 < ends.length; i++) if (share(ends[i], ends[i + 1])) span(ends[i], ends[i + 1]);
  if (ends.length > 2 && share(ends[ends.length - 1], ends[0])) span(ends[ends.length - 1], ends[0]);
  return out;
}
/** 环切的把手挂在哪条边上：这一层选着边时，Active Selection 是选着的一条边 = 它，不然 = 选着的最后一条。交回这条边、它的中点（世界）、把手的三根轴（X = 这条边的方向）。 */
function edgeHandle(ctx: ToolCtx): { edge: number; a: Pt3; b: Pt3; mid: Pt3; axes: { x: Pt3; y: Pt3; z: Pt3 } } | null {
  const sel = ctx.selection, G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !V || !sel.edge.length) return null;
  const act = activeSelectionOf(ctx.reader, G.layer), edge = act && act.domain === "edge" && sel.edge.includes(act.row) ? act.row : sel.edge[sel.edge.length - 1];
  const [ea, eb] = V.edgePoints(edge), a = applyM(G.M, toPt([...V.pointAt(ea)])), b = applyM(G.M, toPt([...V.pointAt(eb)]));
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, L = hypot(d.x, d.y, d.z);
  if (!(L > 0)) return null;
  const x = { x: d.x / L, y: d.y / L, z: d.z / L }, ref = Math.abs(x.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
  const yv = { x: x.y * ref.z - x.z * ref.y, y: x.z * ref.x - x.x * ref.z, z: x.x * ref.y - x.y * ref.x }, yl = hypot(yv.x, yv.y, yv.z) || 1, y = { x: yv.x / yl, y: yv.y / yl, z: yv.z / yl };
  const z = { x: x.y * y.z - x.z * y.y, y: x.z * y.x - x.x * y.z, z: x.x * y.y - x.y * y.x };
  return { edge, a, b, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, axes: { x, y, z } };
}
export const LOOP_CUT_TOOL: ToolClass = {
  id: "loop_cut",
  phonology: { penLight: "hover" },   // 笔轻按是悬停、重按才算点选（输入模块施工单第 14 刀；之前在立场表 PEN_PRESS）。user 2026-12-11：刀、环切、面需要悬停
  mode: {
    kind: "immediate-selection-command",
    movedRows: true,   // 交给命令的是边的行号和沿边的比例（修改器工单第 4 刀）
    actsOn: ["edge", "face"],
    tapBegins: true,   // 点一下 = 切在正中、接着挪 = 沿边滑
    wants: "选一条边后点加号，或直接点、拖边",
    /** 选着边 = 最后点的那条边（Active Selection 是边就用它，不然用选着的最后一条；user 2026-12-03「最后一条」）的正中挂一个圆圈加号，两边沿这条边各一根箭头
     *  （把手的 plusSlide 那一家；user 12-03「加号旁边能不能加左右移动的箭头，然后箭头拖动preview，加号commit，这样更好懂一些」）：
     *  点加号 = 照仪表盘上的几刀切、当场落定；拖箭头 = 切并沿这条边滑，松手不落定（预览留着、把手留着），再拖箭头接着滑，点加号 = 落定，Esc = 不要了。 */
    handles: { family: "plusSlide", gizmo(ctx) { const h = edgeHandle(ctx); return h ? { origin: h.mid, axes: h.axes } : null; } },
    keys: LOOP_CUT_KEYS,
    hover(ctx, at) {
      const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
      if (!G || !V) return;
      const e = edgeUnder(ctx, V, at);
      ctx.guides(e === null ? [] : ringGuides(V, e.M, e.edge, cutsOf(ctx)));
      const n = cutsOf(ctx);
      ctx.hint(e === null ? `环切 ${n} 刀：把光标放到一条边上（四边形带上的）；滚轮改几刀` : `环切 ${n} 刀：点一下 = 切在正中、接着挪 = 沿边滑；按住拖 = 切并滑；滚轮改几刀`);
    },
    begin(ctx, at) { return startLoopCut(ctx, at); },
  },
  shortcut: { kind: "direct-command" },   // Ctrl+R
};

type LoopArgs = { cuts: number; factor: number; smoothness: number };
function startLoopCut(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const G = layerGeom(ctx), V0 = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !V0) { ctx.hint("这一层不是自由建模的几何"); return null; }
  const { layer, M } = G;
  const he = ctx.grip !== null ? edgeHandle(ctx) : null, viaHandle = he !== null;   // 按在把手上：对象 = 把手挂着的那条边
  const edge = he ? he.edge : edgeUnder(ctx, V0, at)?.edge ?? null;   // 按下的这一下定对象：之后不换边
  if (edge === null) { ctx.hint("环切：这一下没点在边上"); return null; }   // 不认：②b 底座交给默认选择行为；快捷工具进着 = 接着等
  const [ea, eb] = V0.edgePoints(edge), A = applyM(M, toPt([...V0.pointAt(ea)])), B = applyM(M, toPt([...V0.pointAt(eb)]));
  /** 光标沿按下的那条边（屏幕上）在哪：0 = 这条边写的第一个点，1 = 第二个点，不夹；这条边在屏幕上缩成一点 / 投不出来 = null。 */
  const along = (s: PointerSample): number | null => {
    const qa = s.pf.project?.(A, s.vp), qb = s.pf.project?.(B, s.vp);
    if (!qa || !qb) return null;
    const ex = qb.x - qa.x, ey = qb.y - qa.y, L = ex * ex + ey * ey;
    return L >= 1 ? ((s.x - qa.x) * ex + (s.y - qa.y) * ey) / L : null;
  };
  const t0 = along(at);
  /** 滑多少：n 刀时每一刀往旁边走 factor × 一格（1/(n+1) 条边长），所以光标走了 Δt = factor/(n+1)。 */
  const factorAt = (s: PointerSample, n: number): number => {
    const t = along(s);
    if (t0 === null || t === null) return 0;
    const f = Math.max(-1, Math.min(1, (t - t0) * (n + 1)));
    return Math.abs(f) < CENTER_DETENT ? 0 : Math.round(f * 1000) / 1000;
  };
  const tapped = at.motion === "tap";
  /** 把手那一路：这一下按在哪个上（mc = 加号 = 落定；mx = 箭头 = 接着滑；null = 按在别处，不算）；这一段滑动起头时的量和光标沿边的位置。 */
  let held: string | null = ctx.grip?.id ?? null, slideBase = 0, slideT0 = t0;
  let waited = false, factor = 0, done: (LoopArgs & { edge: number }) | null = null;
  const clear = clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, null, "replace");   // Blender：先全不选，切完选连出来的那一圈
  const callsFor = (e: number, a: LoopArgs): readonly ApiCall[] => [...clear, { name: "mesh.loop_cut", args: { asset: layer, edge: e, cuts: a.cuts, ...(a.factor ? { factor: a.factor } : {}), ...(a.smoothness ? { smoothness: a.smoothness } : {}) } }];
  const emit = (c: ToolCtx, f: number): readonly ApiCall[] => {
    const n = cutsOf(c);
    factor = f;
    c.hint(`环切 ${n} 刀，${f ? `滑 ${f}` : "正中"}：${waited ? "挪 = 沿边滑，点一下 = 落定" : tapped ? "切在正中" : "拖 = 沿边滑，松手 = 落定"}；右键 = 回正中落定；滚轮 = 几刀；打数 = 滑多少；Esc 取消`);
    done = { edge, cuts: n, factor: f, smoothness: 0 };
    return callsFor(edge, done);
  };
  return {
    label: uiText("环切", "Loop Cut"),
    keys: (phase) => [{ keys: phase === "wait" ? uiText("挪", "Nudge") : uiText("拖", "Drag"), does: uiText("沿边滑", "Edge slide") }, ...(phase === "wait" ? [{ keys: uiText("点", "Click"), does: uiText("落定", "Confirm") }] : []), { keys: uiText("右键", "Right click"), does: "回正中落定" }, { keys: "滚轮", does: uiText("几刀", "Cuts") }],
    frame(c, s) {
      if (!viaHandle) return emit(c, factorAt(s, cutsOf(c)));
      if (held === "mx" && s.motion === "drag") {   // 拖着箭头：从这一段起头的量接着滑
        const t = along(s), f = slideT0 === null || t === null ? slideBase : Math.max(-1, Math.min(1, slideBase + (t - slideT0) * (cutsOf(c) + 1)));
        return emit(c, Math.abs(f) < CENTER_DETENT ? 0 : Math.round(f * 1000) / 1000);
      }
      return emit(c, factor);   // 点加号、等着的时候挪鼠标、按在别处：量不变
    },
    /** 等着的时候（拖过箭头、还没点加号）把手留着，跟着刀滑到的位置。 */
    handles(c) { if (!he) return null; const k = 0.5 + factor / (cutsOf(c) + 1), o = { x: he.a.x + (he.b.x - he.a.x) * k, y: he.a.y + (he.b.y - he.a.y) * k, z: he.a.z + (he.b.z - he.a.z) * k }; return { family: "plusSlide", gizmo: { origin: o, axes: he.axes } }; },
    press(c, s) { if (!viaHandle) return; held = c.grip?.id ?? null; if (held === "mx") { slideBase = factor; slideT0 = along(s); } },
    page() { return he ? { pin: { center: he.mid, radius: 0 }, side: "right-below", items: [{ id: "finish", label: uiText("完成", "Finish"), icon: "check", hint: "↵", action: GESTURE_FINISH }, { id: "cancel", label: uiText("取消", "Cancel"), icon: "x", hint: "Esc", action: GESTURE_CANCEL }] } : null; },
    typed(c, text) {
      const v = Number(text);
      if (text.trim() === "" || !(v >= -1 && v <= 1)) { c.hint(`打的「${text}」不是 −1 到 1 之间的数（滑多少）`); return callsFor(edge, { cuts: cutsOf(c), factor, smoothness: 0 }); }
      return emit(c, v);
    },
    more: () => (viaHandle ? held !== "mc" : tapped && !waited),   // = lift 会交什么，只问不改
    lift() { if (viaHandle) return held !== "mc"; if (tapped && !waited) { waited = true; return true; } return false; },   // 点一下 = 切在正中、等下一下（挪 = 滑）；拖完松手、第二下 = 落定
    secondary: (c) => emit(c, 0),
    settled() { return done ? `环切了 ${done.cuts} 刀${done.factor ? `，滑了 ${done.factor}` : ""}；小窗里能改几刀、滑多少、平滑度` : undefined; },
    lastStepEdit() {
      if (!done) return null;
      const d = done;
      const num = (label: string, def: number, min: number, max: number, step: number): OptionDef => ({ kind: "number", label, def, min, max, step, scope: "session" });
      return {
        title: uiText("环切", "Loop Cut"),
        fields: [{ key: "cuts", def: num(uiText("几刀", "Cuts"), d.cuts, LOOP_CUTS_MIN, LOOP_CUTS_MAX, 1) }, { key: "factor", def: num("滑", d.factor, -1, 1, 0.05) }, { key: "smoothness", def: num("平滑度", d.smoothness, -1000, 1000, 0.05) }],
        values: { cuts: d.cuts, factor: d.factor, smoothness: d.smoothness } as Record<string, OptionValue>,
        changed(v) {
          const a = { cuts: Number(v.cuts), factor: Number(v.factor), smoothness: Number(v.smoothness) };
          if (!Number.isInteger(a.cuts) || a.cuts < LOOP_CUTS_MIN || a.cuts > LOOP_CUTS_MAX || !(a.factor >= -1 && a.factor <= 1) || !Number.isFinite(a.smoothness)) return null;
          return callsFor(d.edge, a);
        },
      };
    },
  };
}
