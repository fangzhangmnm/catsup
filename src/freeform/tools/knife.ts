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
// 环切（左栏「环切」，id = loopCut；Ctrl+R = 它的快捷工具的变体）：②b 立即选择指令式模式工具，和挤出、倒角一样（user 2026-12-02）。
//   悬停 = 光标下面那条边（点在面上 = 这张面里离光标最近的那条边）走出来的那一圈画成引导线；按下 = 切这一圈（拖着可以换边，松手落定）；
//   切完小窗里改几刀、滑多少、平滑度（Blender 切完马上跟着鼠标滑，我们放进小窗）。光标下没有能切的边 = 不认，底座交给默认选择行为。
//   切几刀（2026-12-02，Claude Opus 5.5；照 Blender 环切第一步）：配置表 loopCut 那一行的「几刀」，标着 wheel——悬停、进着快捷工具、按着拖时滚轮 / PageUp / PageDown 改它，
//     规矩在交互内核（手势外改 = 常驻，手势里改 = 只管这一下）；这里每一帧照 ctx.config 读。按着拖时打数 = 直接给几刀。
//   选区照 Blender：先清掉这一层的选区，切完选连出来的那一圈边。
//   Ctrl+R = 这个工具类型的快捷工具的变体，直接指令式快捷工具：进来不起手，等下一下按下（UX 表第 40 件）。
import type { Call } from "../../document-model/undo/index.ts";
import type { MeshView } from "../kernel/edit-mesh.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { applyM, invM, layerGeom, type M34 } from "./layer-points.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { clickCalls } from "../../systems/select/index.ts";
import type { OptionDef, OptionValue } from "../../controller/tool-config.ts";
import type { PickHit } from "../../systems/pick/index.ts";
import type { PointerSample, ToolClass, ToolCtx, ToolGesture, ToolKeys } from "../../interface/tools/tool.ts";
import type { KnifeEdge, KnifeVert } from "../ops/knife.ts";
import { edgeRing } from "../ops/loop-cut.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

/** 刀点离边的一头不到这么多（按边长的比例）= 就是那一头（免得切出看不见的碎边）。 */
const END_T = 1e-3;
type V3 = [number, number, number];
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const toPt = (v: readonly number[]): Pt3 => ({ x: v[0], y: v[1], z: v[2] });
const toV = (p: Pt3): V3 => [p.x, p.y, p.z];

/** 一个刀点：给命令的样子、去重的键、本地坐标、在哪几张面上。 */
interface Stop { readonly kv: KnifeVert; readonly key: string; readonly local: V3; readonly faces: readonly number[] }
/** 下了的一下：刀点 + 点在屏幕哪里（算「沿屏幕直线」用）。 */
interface Placed { readonly stop: Stop; readonly sx: number; readonly sy: number; readonly pf: PointerSample["pf"]; readonly vp: PointerSample["vp"] }

const pointStop = (V: MeshView, p: number): Stop => ({ kv: { point: p }, key: `p${p}`, local: [...V.pointAt(p)] as V3, faces: V.facesOfPoint(p) });
/** 边上 t 处（t 从这条边写的第一个点量）；离两头太近 = 那一头。 */
function edgeStop(V: MeshView, e: number, t: number): Stop {
  const [a, b] = V.edgePoints(e);
  if (t <= END_T) return pointStop(V, a);
  if (t >= 1 - END_T) return pointStop(V, b);
  const pa = V.pointAt(a), pb = V.pointAt(b);
  return { kv: { edge: e, t }, key: `e${e}:${t.toFixed(9)}`, local: [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t], faces: V.facesOnPair(a, b) };
}

/** 拾取到的 → 刀点。不是这一层自己的 / 锁着 = null。 */
function stopOfHit(ctx: ToolCtx, V: MeshView, Minv: M34, h: PickHit | null): Stop | null {
  const sc = ctx.scene, layer = ctx.layer;
  if (!h || !sc || h.locked || h.asset !== layer || h.path.length !== ctx.layerPath.length || !h.path.every((x, i) => x === ctx.layerPath[i])) return null;
  const local = toV(applyM(Minv, h.at));
  if (h.domain === "point") return pointStop(V, h.row);
  if (h.domain === "edge") {
    const [a, b] = V.edgePoints(h.row), pa = V.pointAt(a), d = sub(V.pointAt(b), pa), dd = dot(d, d);
    return edgeStop(V, h.row, dd > 0 ? Math.max(0, Math.min(1, dot(sub(local, pa), d) / dd)) : 0.5);
  }
  return { kv: { face: h.row, at: local }, key: `f${h.row}:${local.map((x) => x.toFixed(9)).join(",")}`, local, faces: [h.row] };
}

/** 从 A 走到 B：沿屏幕上 A→B 那条直线（= 过两条视线的平面）穿过相连的面。交回一段一段的刀线（两头的刀点 + 在哪张面里）；走不通 = null。 */
function walk(V: MeshView, M: M34, Minv: M34, A: Placed, B: Placed): { stops: Stop[]; edges: { a: number; b: number; face: number }[] } | null {
  if (A.stop.key === B.stop.key) return null;
  const stops: Stop[] = [A.stop], edges: { a: number; b: number; face: number }[] = [];
  const shared = A.stop.faces.find((f) => B.stop.faces.includes(f));
  if (shared !== undefined) { stops.push(B.stop); edges.push({ a: 0, b: 1, face: shared }); return { stops, edges }; }
  // 刀的平面（本地坐标）：过 A、B 和 A 那条视线
  const Aw = applyM(M, toPt(A.stop.local)), ray = A.pf.ray(A.sx, A.sy, A.vp);
  const Cw = { x: Aw.x + ray.dir.x, y: Aw.y + ray.dir.y, z: Aw.z + ray.dir.z };
  const Al = A.stop.local, n = cross(sub(B.stop.local, Al), sub(toV(applyM(Minv, Cw)), Al)), nl = hypot(...n);
  if (!(nl > 0)) return null;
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
    const end = cands.find((f) => B.stop.faces.includes(f));
    if (end !== undefined) { stops.push(B.stop); edges.push({ a: curIdx, b: stops.length - 1, face: end }); return { stops, edges }; }
    let best: { face: number; stop: Stop; s: number } | null = null;
    for (const f of cands) {
      const ring = V.ringPoints(f);
      for (let i = 0; i < ring.length; i++) {
        const u = ring[i], v = ring[(i + 1) % ring.length], pu = V.pointAt(u), pv = V.pointAt(v);
        const du = dot(N, pu) - d0, dv = dot(N, pv) - d0, scale = Math.max(1e-12, hypot(...sub(pu, pv)));
        let st: Stop | null = null;
        if (Math.abs(du) <= 1e-9 * scale) st = pointStop(V, u);
        else if (du * dv < 0) {
          const tt = du / (du - dv), e = V.edgeRowsOfPair(u, v)[0];
          if (e === undefined) continue;
          st = edgeStop(V, e, V.edgePoints(e)[0] === u ? tt : 1 - tt);
        }
        if (!st || st.key === cur.key || (("edge" in cur.kv) && ("edge" in st.kv) && cur.kv.edge === st.kv.edge)) continue;
        const s = sOf(st.local);
        if (!(s > sCur + 1e-9 && s < 1 + 1e-9)) continue;
        if (!best || s < best.s) best = { face: f, stop: st, s };
      }
    }
    if (!best) return null;
    visited.add(best.face);
    for (const f of cur.faces) if (f !== best.face && !best.stop.faces.includes(f)) visited.add(f);   // 走过的这一处旁边、不往前的面不回头
    stops.push(best.stop);
    edges.push({ a: curIdx, b: stops.length - 1, face: best.face });
    cur = best.stop; sCur = best.s; curIdx = stops.length - 1;
  }
  return null;
}

/** 一串刀点 → 命令的刀网（同一个刀点只出现一次）；stops = 这一刀到现在全部的刀点（和 verts 一一对着）。没有刀线时 edges 是空的。走不通 = null。 */
function netOf(V: MeshView, M: M34, Minv: M34, placed: readonly Placed[]): { verts: KnifeVert[]; edges: KnifeEdge[]; stops: Stop[] } | null {
  const verts: KnifeVert[] = [], edges: KnifeEdge[] = [], stops: Stop[] = [], idx = new Map<string, number>();
  const at = (s: Stop): number => { let k = idx.get(s.key); if (k === undefined) { k = verts.length; idx.set(s.key, k); verts.push(s.kv); stops.push(s); } return k; };
  if (placed.length) at(placed[0].stop);
  for (let i = 1; i < placed.length; i++) {
    const w = walk(V, M, Minv, placed[i - 1], placed[i]);
    if (!w) return null;
    for (const e of w.edges) { const a = at(w.stops[e.a]), b = at(w.stops[e.b]); if (a !== b) edges.push({ a, b, face: e.face }); }
  }
  return { verts, edges, stops };
}

/** 提示表（UX 表第 6 件）：在这一层的模型上点 = 第一个刀点；Ctrl+R = 环切。 */
const KNIFE_KEYS: ToolKeys = {
  point: [{ keys: "点", does: "第一个刀点" }], edge: [{ keys: "点", does: "第一个刀点" }], face: [{ keys: "点", does: "第一个刀点" }],
  any: [{ keys: "Ctrl R", does: "环切" }],
};
/** 环切的提示表：点在边上 / 面上 = 切那一圈。 */
const LOOP_CUT_KEYS: ToolKeys = { edge: [{ keys: "点", does: "切这一圈" }], face: [{ keys: "点", does: "切离光标最近那条边的一圈" }], any: [{ keys: "滚轮", does: "几刀" }] };
/** 几刀的范围（同配置表 loopCut.cuts、落定后的小窗）。 */
const LOOP_CUTS_MIN = 1, LOOP_CUTS_MAX = 64;
/** 配置里的几刀（读不懂 = 1）。 */
const cutsOf = (c: ToolCtx): number => { const n = Math.round(Number(c.config.options.cuts)); return n >= LOOP_CUTS_MIN && n <= LOOP_CUTS_MAX ? n : LOOP_CUTS_MIN; };
export const KNIFE_TOOL: ToolClass = {
  id: "knife",
  mode: {
    kind: "no-selection-command",
    keys: KNIFE_KEYS,
    begin(ctx, at) { return startKnife(ctx, at); },
    hover(ctx, at) {
      const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
      if (!G || !V) return;
      const h = ctx.pick(at), s = stopOfHit(ctx, V, invM(G.M), h);
      ctx.mark(s && h ? { at: applyM(G.M, toPt(s.local)), kind: "knife", on: h } : null);   // 拾取高亮 = 这一下会落刀点的那个点 / 边 / 面（UX 表第 6 件）
      ctx.hint(s ? "切割" : "切割：在这一层的模型上点");
    },
  },
  shortcut: { kind: "direct-command" },   // K
};

function startKnife(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const G = layerGeom(ctx), V0 = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !V0) { ctx.hint("这一层不是自由建模的几何"); return null; }
  const { layer, M } = G, Minv = invM(M);
  const first = stopOfHit(ctx, V0, Minv, ctx.pick(at));
  if (!first) { ctx.hint("切割：在这一层的模型上点"); return null; }
  const placed: Placed[] = [{ stop: first, sx: at.x, sy: at.y, pf: at.pf, vp: at.vp }];
  let cuts = 0;
  const view = (c: ToolCtx): MeshView | null => meshViewOf(c.reader, layer);
  /** 光标下的刀点：这一刀已经有的、还没落进网格的刀点和网格一起参加拾取（已经是网格的点的那些不用交）。ph = 拾取到的网格上的点 / 边 / 面（点中自己的刀点 = null）。 */
  const stopAt = (c: ToolCtx, V: MeshView, s: PointerSample): { stop: Stop | null; ph: PickHit | null } => {
    const own = (netOf(V, M, Minv, placed)?.stops ?? placed.map((p) => p.stop)).filter((st) => !("point" in st.kv));
    const r = c.pick(s, { points: own.map((st) => applyM(M, toPt(st.local))) });
    if (r && r.domain === "extra") return { stop: r.kind === "point" ? own[r.index] : null, ph: null };
    return { stop: stopOfHit(c, V, Minv, r), ph: r };
  };
  return {
    label: "切割",
    keys: (phase) => (phase === "wait" ? [{ keys: "点", does: "下一个刀点" }] : []),
    frame(c, s) {
      const V = view(c);
      if (!V) return null;
      const { stop: h, ph } = stopAt(c, V, s), last = placed[placed.length - 1];
      c.mark(h ? { at: applyM(M, toPt(h.local)), kind: "knife", on: ph } : null);
      c.guides(h ? [{ a: applyM(M, toPt(last.stop.local)), b: applyM(M, toPt(h.local)), axis: null }] : []);
      const net = netOf(V, M, Minv, placed);
      cuts = net ? net.edges.length : 0;
      c.hint(`切割：${placed.length} 个刀点`);
      if (!net || !net.edges.length) return null;
      const verts = net.verts.map((v): Record<string, number | number[]> => ("point" in v ? { point: v.point } : "edge" in v ? { edge: v.edge, t: v.t } : { face: v.face, at: [v.at[0], v.at[1], v.at[2]] }));
      return [{ name: "mesh.knife", args: { guid: layer, verts, edges: net.edges.map((e) => ({ a: e.a, b: e.b, face: e.face })) } }];
    },
    lift() { return true; },   // 等下一下（笔抬起 = 落刀，底座管）
    press(c, s) {
      const V = view(c);
      if (!V) return;
      const h = stopAt(c, V, s).stop;
      if (!h) { c.hint("切割：这一下没点在这一层的模型上，不算"); return; }
      const next: Placed = { stop: h, sx: s.x, sy: s.y, pf: s.pf, vp: s.vp };
      if (h.key === placed[placed.length - 1].stop.key) return;
      if (!walk(V, M, Minv, placed[placed.length - 1], next)) { c.hint("切割：和上一个刀点之间走不通（要隔着相连的面，屏幕上的直线能穿过去），这一下不算"); return; }
      placed.push(next);
    },
    settled() { return cuts ? `切了 ${cuts} 段刀线` : undefined; },
  };
}

/** 光标下的那条边：点在边上 = 它；点在面上 = 这张面里屏幕上离光标最近的那条；点在点上 = 连着它的边里离光标最近的那条。 */
function edgeUnder(ctx: ToolCtx, V: MeshView, M: M34, at: PointerSample): number | null {
  const sc = ctx.scene, h = ctx.pick(at);
  if (!h || !sc || h.locked || h.asset !== ctx.layer || h.path.length !== ctx.layerPath.length || !h.path.every((x, i) => x === ctx.layerPath[i])) return null;
  if (h.domain === "edge") return h.row;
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
  return best;
}

/** 这条边走出来的那一圈切 n 刀会切在哪：每条边上 1/(n+1)、2/(n+1)……处，同一张面里相邻两条之间一段（引导线；Blender 切之前画的那几条黄线）。
 *  2026-12-02（Claude Opus 5.5；user「为什么预览没有跟着更新」）：原来只画中点那一圈、不看几刀。相邻两条边要同向：上一条的头和这一条的头之间在共用的面上有一条边 = 同向，不然翻过来。 */
function ringGuides(V: MeshView, M: M34, e: number, n: number): { a: Pt3; b: Pt3; axis: null }[] {
  const ring = edgeRing(V, e);
  const shared = (x: readonly number[], y: readonly number[]): number[] => { const fy = V.facesOnPair(y[0], y[1]); return V.facesOnPair(x[0], x[1]).filter((f) => fy.includes(f)); };
  /** y 照 x 的方向摆（x 的头和 y 的头之间在共用的面上有边 = 同向）；不共面 = null。 */
  const along = (x: readonly number[], y: readonly number[]): number[] | null => {
    const fs = shared(x, y);
    if (!fs.length) return null;
    return V.facesOnPair(x[0], y[0]).some((f) => fs.includes(f)) ? [y[0], y[1]] : [y[1], y[0]];
  };
  const at = (x: readonly number[], t: number): Pt3 => { const p = V.pointAt(x[0]), q = V.pointAt(x[1]); return applyM(M, { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t, z: p[2] + (q[2] - p[2]) * t }); };
  const ends: number[][] = [];
  for (const r of ring) { const [a, b] = V.edgePoints(r); const prev = ends[ends.length - 1]; ends.push(prev ? (along(prev, [a, b]) ?? [a, b]) : [a, b]); }
  const out: { a: Pt3; b: Pt3; axis: null }[] = [];
  const span = (x: readonly number[], y: readonly number[]): void => { for (let k = 1; k <= n; k++) { const t = k / (n + 1); out.push({ a: at(x, t), b: at(y, t), axis: null }); } };
  for (let i = 0; i + 1 < ring.length; i++) if (shared(ends[i], ends[i + 1]).length) span(ends[i], ends[i + 1]);
  if (ring.length > 2) { const last = ends[ring.length - 1], y = along(last, ends[0]); if (y) span(last, y); }
  return out;
}
export const LOOP_CUT_TOOL: ToolClass = {
  id: "loopCut",
  mode: {
    kind: "immediate-selection-command",
    actsOn: ["edge", "face"],
    keys: LOOP_CUT_KEYS,
    hover(ctx, at) {
      const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
      if (!G || !V) return;
      const e = edgeUnder(ctx, V, G.M, at);
      ctx.guides(e === null ? [] : ringGuides(V, G.M, e, cutsOf(ctx)));
      const n = cutsOf(ctx);
      ctx.hint(e === null ? `环切 ${n} 刀：把光标放到一条边上（四边形带上的）；滚轮改几刀` : `环切 ${n} 刀：点一下 = 切这一圈；滚轮改几刀`);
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
  if (edgeUnder(ctx, V0, M, at) === null) { ctx.hint("环切：这一下没点在边上"); return null; }   // 不认：②b 底座交给默认选择行为；快捷工具进着 = 接着等
  let edge: number | null = null, done: (LoopArgs & { edge: number }) | null = null;
  const clear = clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, null, "replace");   // Blender：先全不选，切完选连出来的那一圈
  const callsFor = (e: number, a: LoopArgs): readonly Call[] => [...clear, { name: "mesh.cutLoop", args: { guid: layer, edge: e, cuts: a.cuts, ...(a.factor ? { factor: a.factor } : {}), ...(a.smoothness ? { smoothness: a.smoothness } : {}) } }];
  return {
    label: "环切",
    frame(c, s) {
      const V = meshViewOf(c.reader, layer);
      edge = V ? edgeUnder(c, V, M, s) : null;
      const n = cutsOf(c);
      if (edge === null) { c.hint(`环切 ${n} 刀：把光标放到一条边上（四边形带上的）；Esc 取消`); done = null; return null; }
      c.hint(`环切 ${n} 刀：松手 = 切这一圈；滚轮 / PageUp PageDown / 打数 = 改几刀；切完小窗里改滑多少；Esc 取消`);
      done = { edge, cuts: n, factor: 0, smoothness: 0 };
      return callsFor(edge, done);
    },
    typed(c, text) {
      const n = Number(text);
      if (!Number.isInteger(n) || n < LOOP_CUTS_MIN || n > LOOP_CUTS_MAX) { c.hint(`打的「${text}」不是 ${LOOP_CUTS_MIN} 到 ${LOOP_CUTS_MAX} 之间的整数（几刀）`); done = null; return null; }
      if (edge === null) { done = null; return null; }
      c.hint(`环切 ${n} 刀（打的）：松手 / 回车 = 切这一圈；Esc 取消`);
      done = { edge, cuts: n, factor: 0, smoothness: 0 };
      return callsFor(edge, done);
    },
    settled() { return done ? `环切了 ${done.cuts} 刀；小窗里能改几刀、滑多少、平滑度` : undefined; },
    afterthought() {
      if (!done) return null;
      const d = done;
      const num = (label: string, def: number, min: number, max: number, step: number): OptionDef => ({ kind: "number", label, def, min, max, step, scope: "session" });
      return {
        title: "环切",
        fields: [{ key: "cuts", def: num("几刀", d.cuts, LOOP_CUTS_MIN, LOOP_CUTS_MAX, 1) }, { key: "factor", def: num("滑", d.factor, -1, 1, 0.05) }, { key: "smoothness", def: num("平滑度", d.smoothness, -1000, 1000, 0.05) }],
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
