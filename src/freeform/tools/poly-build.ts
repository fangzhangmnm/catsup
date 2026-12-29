// src/freeform/tools/poly-build.ts —— 左栏的「面」（Poly Build）：一下一下点选几个点，连成一张面；只点了两个点 = 连一条线。
// created 2026-12-03 by Claude Opus 5.5（user 12-03「把左栏的倒角和加面，按照模式工具的标准，参考插入之类的工具，做好，要先看gesture base.svg，以及按照杨过模式的标准做」）。
// 拍过的（手势基座图第五节「面」那一行、交互大局「Poly Build」那一条）：
//   · user 11-30「polybuild我建议就是click而不是拖，就是点选几个点形成一个面」「面就是create face……我们就是选择多个点然后变成一个面」「然后面也能连线吧，就是如果只有两个点的话」；
//     ②c 无需选区的直接指令式：不看、不改选区；多步，用点不用拖。
//   · 收尾照全局规则：再点一下最后那个点 = 完成、回车 = 完成、Esc = 取消、笔抬起 = 全部落定；杨过模式：等下一个点的时候最后那个点的右下方挂「完成」「取消」（同刀）。
// 这一版定的（user 没拍）：
//   · 点在空处、边上、面上不加新点（「点在空白处加不加新点」user 没定）：只认光标附近这一层已有的点；点在边 / 面上时取那一样上离光标最近的那个点（屏幕上够近才算）。
//   · 点回第一个点 = 合上、完成（三个点以上）；点到已经点过的别的点 = 不认，提示行说一句。
//   · 每一帧预演就是落定时交的那一串：相邻两个点之间没有边的先连一条边（mesh.make_edge_face 两个点 = 一条边），三个点以上再把最后一个点连回第一个、照这一圈造面
//     （mesh.make_edge_face 只给点 = 照选中点之间开口的边找一圈）。这一圈造不出面（会打结、在一条线上、已经有这张面……）= 只连线，提示行照造面的规矩说为什么。
import { uiText } from "../../controller/ui-language.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { faceBlocker } from "../ops/make-face.ts";
import { type M34, applyM, layerGeom } from "./layer-points.ts";
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { onScreen, pointedSample } from "../../systems/pick/index.ts";
import { HIT_PX } from "../../controller/feel.ts";
import { GESTURE_CANCEL, GESTURE_FINISH, type PointerSample, type ToolClass, type ToolCtx, type ToolGesture, type ToolKeys } from "../../user-space/tools/tool.ts";

type View = NonNullable<ReturnType<typeof meshViewOf>>;
const toPt = (v: readonly number[]): Pt3 => ({ x: v[0], y: v[1], z: v[2] });

/** 光标这一下点中的是这一层的哪个点：点中点 = 它；点中边 / 面 = 那一样上屏幕上离光标最近、又在拾取半径以内的那个点；都不是 = null。 */
function pointAt(ctx: ToolCtx, V: View, M: M34, layer: string, raw: PointerSample): number | null {
  const hit = ctx.pick(raw), s = pointedSample(raw);
  if (!hit || hit.locked || hit.asset !== layer || hit.path.length !== ctx.layerPath.length || !hit.path.every((x, i) => x === ctx.layerPath[i])) return null;
  if (hit.domain === "point") return hit.row;
  const cands = hit.domain === "edge" ? [...V.edgePoints(hit.row)] : hit.domain === "face" ? [...V.ringPoints(hit.row)] : [];
  const r = s.pf.eps?.(s.vp).hit ?? HIT_PX;
  let best: number | null = null, bd = Infinity;
  for (const p of cands) { const q = s.pf.project?.(applyM(M, toPt([...V.pointAt(p)])), s.vp); if (!q || !onScreen(s.vp, q)) continue; const d = hypot(q.x - s.x, q.y - s.y); if (d <= r && d < bd) { bd = d; best = p; } }
  return best;
}

const KEYS: ToolKeys = { point: [{ keys: uiText("点", "Click"), does: "从这个点起" }], any: [{ keys: "点几个点", does: "连成面（两个点 = 一条线）" }] };
export const POLY_BUILD_TOOL: ToolClass = {
  id: "poly_build",
  phonology: { penLight: "hover" },   // 笔轻按是悬停、重按才算点选（输入模块施工单第 14 刀；之前在立场表 PEN_PRESS）。user 2026-12-11：刀、环切、面需要悬停
  mode: {
    kind: "no-selection-command",
    movedRows: true,   // 交给命令的是存着的点的行号；在修改器算出来的那一半上起手 = 点的先后照那一半看（2026-12-09，试行）；朝向照邻面（make-face.ts）
    keys: KEYS,
    hover(ctx, at) {
      const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
      const p = G && V ? pointAt(ctx, V, G.M, G.layer, at) : null;
      ctx.mark(p !== null && G && V ? { at: applyM(G.M, toPt([...V.pointAt(p)])), kind: "endpoint", on: null } : null);
      ctx.hint(p === null ? "面：把光标放到一个点上，一下一下点，连成一张面（两个点 = 一条线）" : "面：点一下 = 从这个点起");
    },
    begin(ctx, at) { return start(ctx, at); },
  },
  shortcut: { kind: "direct-command" },
};

function start(ctx: ToolCtx, at: PointerSample): ToolGesture | null {
  const G = layerGeom(ctx), V = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !V) { ctx.hint("这一层不是自由建模的几何"); return null; }
  const { layer, M } = G;
  const first = pointAt(ctx, V, M, layer, at);
  if (first === null) { ctx.hint("面：这一下没点在点上（点在空处不加新点）"); return null; }
  const pts: number[] = [first];
  let closeNow = false, why = "";
  const W = (p: number): Pt3 => applyM(M, toPt([...V.pointAt(p)]));
  /** 落定时交的那一串（也是每一帧的预演）。读的是手势开头的样子（V）：边在不在照它判。 */
  const calls = (): readonly ApiCall[] | null => {
    why = "";
    const out: ApiCall[] = [];
    const link = (a: number, b: number): void => { if (!V.edgeRowsOfPair(a, b).length) out.push({ name: "mesh.make_edge_face", args: { asset: layer, points: [a, b] } }); };
    for (let i = 0; i + 1 < pts.length; i++) link(pts[i], pts[i + 1]);
    if (pts.length >= 3) {
      const block = faceBlocker(V, pts);
      if (block) why = block.why;
      else { link(pts[pts.length - 1], pts[0]); out.push({ name: "mesh.make_edge_face", args: { asset: layer, points: [...pts] } }); }
    }
    return out.length ? out : null;
  };
  const say = (c: ToolCtx): void => c.hint(pts.length === 1 ? "面：接着点下一个点" : `面：${pts.length} 个点${pts.length === 2 ? "（现在落定 = 一条线）" : why ? `（围不成面：${why}；现在落定 = 只连线）` : ""}；再点最后那个点 / 点回第一个点 / 回车 = 完成`);
  return {
    label: uiText("面", "Face"),
    keys: (phase) => (phase === "wait" ? [{ keys: uiText("点", "Click"), does: "加一个点" }, { keys: "点回第一个点", does: "合上、完成" }] : []),
    frame(c, s) {
      const last = W(pts[pts.length - 1]), r = s.pf.ray(s.x, s.y, s.vp), d = { x: last.x - r.origin.x, y: last.y - r.origin.y, z: last.z - r.origin.z };
      const t = (d.x * r.dir.x + d.y * r.dir.y + d.z * r.dir.z) / ((r.dir.x * r.dir.x + r.dir.y * r.dir.y + r.dir.z * r.dir.z) || 1);
      const cur = { x: r.origin.x + r.dir.x * t, y: r.origin.y + r.dir.y * t, z: r.origin.z + r.dir.z * t };   // 光标那一点：取在最后那个点的深度上
      c.guides([...pts.slice(1).map((p, i) => ({ a: W(pts[i]), b: W(p), axis: null })), { a: last, b: cur, axis: null }]);
      const h = pointAt(c, V, M, layer, s);
      c.mark(h !== null ? { at: W(h), kind: "endpoint", on: null } : null);
      const out = calls();
      say(c);
      return out;
    },
    press(c, s) {
      const p = pointAt(c, V, M, layer, s);
      if (p === null) { c.hint("面：这一下没点在点上，不算"); return; }
      if (p === pts[0] && pts.length >= 3) { closeNow = true; return; }
      if (pts.includes(p)) { c.hint("面：这个点已经点过了"); return; }
      pts.push(p);
    },
    more: () => !closeNow,
    lift: () => !closeNow,
    /** 等下一个点的时候，最后那个点的右下方挂「完成」「取消」（没键盘的人用；同刀）。 */
    page() { return { pin: { center: W(pts[pts.length - 1]), radius: 0 }, side: "right-below", items: [{ id: "finish", label: uiText("完成", "Finish"), icon: "check", hint: "↵", action: GESTURE_FINISH }, { id: "cancel", label: uiText("取消", "Cancel"), icon: "x", hint: "Esc", action: GESTURE_CANCEL }] }; },
    settled() { return pts.length === 2 ? "连了一条线" : why ? `连了 ${pts.length} 个点的线（围不成面：${why}）` : `造了一张面（${pts.length} 个点）`; },
  };
}
