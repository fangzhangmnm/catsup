// src/freeform/tools/shrink-fatten.ts —— 「膨胀」（Blender 的 Shrink / Fatten；左栏第二组「膨胀」那一格，id = shrink；Alt+S / Alt+W 键盘起手；把手 = 法向的箭头那一家 arrow）。
// created 2026-12-08 by Claude Opus 5.5（user 12-08「alt s没有做……左栏的那种工具模式也要，叫做膨胀？」）。交出去的命令 = mesh.shrinkFatten（../ops/shrink-fatten.ts，照 Blender），一步撤销。
// 照挤出（./extrude.ts）那一份的样子写，只换了「做什么」：
//   · 和选区的关系 = ②b 立即选择指令式：点一下归默认选择行为（底座判）；按住拖 = 这把工具。按在选区外的点、边、面上 = 膨胀它（落定那一步里选区先换成它，同挤出）；
//     按在选区上、空处、把手上 = 膨胀选区；没有选区又没按在东西上 = 起不了。快捷工具的变体（Alt+S）= 对选区马上起手，跟着光标拖（Blender 的手感）。
//   · 拖多少：拖动在选区平均法向的屏幕投影上的分量（法向正对着看 / 算不出 = 屏幕往上 = 膨胀），同挤出「沿各自法向」那一种的量法。往外 = 膨胀，往里 = 收缩。
//     每个点各自沿自己的法向走同样远（给了面的点只看选着的面，命令里算）；锁轴不管用（Blender 的收缩 / 膨胀没有轴）。
//   · 吸附（总开关开着）：取整 = 距离取吸附长度的整数倍；吸到几何 = 抓住的那一点落到吸到的点在法向上的投影。Shift = 微调（× 0.1）。
//   · 打数 = 走多远（带单位；负数 = 收缩）。不认份数（/N、*N）：膨胀没有「几份」的意思。
//   · 等厚（Blender 的 Offset Even，默认关）：工具仪表盘上的一格、马后炮里也能改；拖着时按一下 Alt = 这一下切等厚（2026-12-08，user「那么做」；底座的 altToggles）。
import { englishUI, uiText } from "../../controller/ui-language.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { selectedElements } from "../../../lib/editor-scene/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { faceNormal } from "../kernel/face-geometry.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";
import { type M34, applyM, invM, layerGeom, pointsOf } from "./layer-points.ts";
import { freeformGizmo } from "./handle-gizmo.ts";
import { type Pt3, add3, dot3, len3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import { worldPerPx } from "../../view/camera.ts";
import { clickCalls } from "../../systems/select/index.ts";
import { preselectHit } from "../../user-space/tools/preselect.ts";
import { fmtLen, parseQuantity } from "../../controller/units.ts";
import { fineCursor } from "../../controller/fine-cursor.ts";
import type { OptionDef } from "../../controller/tool-options.ts";
import type { LastStepEdit, PointerSample, ToolClass, ToolCtx, ToolGesture, ToolKeys } from "../../user-space/tools/tool.ts";
import { hypot } from "../../utilities/exact-math/index.ts";

type Target = { readonly faces: readonly number[]; readonly edges: readonly number[]; readonly points: readonly number[] };

/** 提示表（规矩照 start：按在选区外的东西上 = 膨胀它）。归默认选择行为的那几格由底座拼。 */
const SHRINK_KEYS: ToolKeys = {
  face: [{ keys: uiText("拖", "Drag"), does: "膨胀 / 收缩它（选着的 = 整个选区）" }], edge: [{ keys: uiText("拖", "Drag"), does: "膨胀 / 收缩它（选着的 = 整个选区）" }], point: [{ keys: uiText("拖", "Drag"), does: "膨胀 / 收缩它（选着的 = 整个选区）" }],
};
export const SHRINK_FATTEN_TOOL: ToolClass = {
  id: "shrink",
  mode: {
    kind: "immediate-selection-command",
    movedRows: true,   // 交给命令的是行号和量（修改器工单第 4 刀）
    keys: SHRINK_KEYS,
    handles: { family: "arrow", gizmo: (ctx) => freeformGizmo(ctx, "normal", "center") },   // 一根法向的箭头（选区的平均法向，只是建议的拖动方向）；点、边、面都支持
    hover(ctx, at) { ctx.preselect(preselectHit(ctx, at)); },
    begin(ctx, at) { return start(ctx, at, false); },
  },
  shortcut: {
    kind: "selection-based",
    movedRows: true,   // 同模式工具的变体：键盘起手跟着点中的那一半（2026-12-09）
    start(ctx, at) { return start(ctx, at, true); },
  },
};

function start(ctx: ToolCtx, at: PointerSample, keyboard: boolean): ToolGesture | null {
  const G = layerGeom(ctx), view = G ? meshViewOf(ctx.reader, G.layer) : null;
  if (!G || !view) { ctx.hint("这一层不是自由建模的几何"); return null; }
  const { layer, M } = G, sel = ctx.selection;
  const hasSel = sel.point.length + sel.edge.length + sel.face.length > 0;
  const hit = keyboard || ctx.grip ? null : ctx.pick(at);
  const own = hit !== null && hit.asset === layer && !hit.locked && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]);
  const inSel = own && (hit.domain === "point" ? sel.point : hit.domain === "edge" ? sel.edge : sel.face).includes(hit.row);
  let t: Target, adopt: readonly ApiCall[] = [];
  if (own && !inSel) {   // 按在选区外的东西上 = 膨胀它，选区先换成它（同挤出）
    t = { faces: hit.domain === "face" ? [hit.row] : [], edges: hit.domain === "edge" ? [hit.row] : [], points: hit.domain === "point" ? [hit.row] : [] };
    adopt = clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "replace");
  } else if (hasSel) t = { faces: [...sel.face], edges: [...sel.edge], points: [...sel.point] };
  else { ctx.hint(keyboard ? "膨胀 / 收缩：先选点、边、面" : "膨胀 / 收缩：直接在点、边、面上按下拖，或者先选好再拖箭头"); return null; }

  const rows = pointsOf(ctx, layer, { point: t.points, edge: t.edges, face: t.faces });
  if (!rows.length) return null;
  const P = ctx.reader.table(layer, "point")!.column("position"), PER = pointPositionPerMeterOf(ctx.reader, layer);
  const baseW = rows.map((r) => applyM(M, { x: P[3 * r] / PER, y: P[3 * r + 1] / PER, z: P[3 * r + 2] / PER }));
  let c0: Pt3 = { x: 0, y: 0, z: 0 }; for (const p of baseW) c0 = add3(c0, p);
  const pivot = freeformGizmo(Object.assign(Object.create(ctx) as ToolCtx, { selection: { point: t.points, edge: t.edges, face: t.faces, parts: [] } }), "normal", "center")?.origin ?? scale3(c0, 1 / baseW.length);
  const Minv = invM(M), moving = new Set(rows);
  const lin = (m: M34, v: Pt3): Pt3 => ({ x: m[0] * v.x + m[1] * v.y + m[2] * v.z, y: m[4] * v.x + m[5] * v.y + m[6] * v.z, z: m[8] * v.x + m[9] * v.y + m[10] * v.z });
  const toWorldN = (n: Pt3): Pt3 => normalize3({ x: Minv[0] * n.x + Minv[4] * n.y + Minv[8] * n.z, y: Minv[1] * n.x + Minv[5] * n.y + Minv[9] * n.z, z: Minv[2] * n.x + Minv[6] * n.y + Minv[10] * n.z });   // 法向 = 逆的转置
  // 平均法向（世界）：只拿来在屏幕上量拖了多少；每个点真正走的方向在命令里算
  let nSum: Pt3 = { x: 0, y: 0, z: 0 };
  if (t.faces.length) for (const f of t.faces) { const v = faceNormal(view, f); nSum = add3(nSum, toWorldN({ x: v[0], y: v[1], z: v[2] })); }
  else for (const r of rows) { let d: Pt3 = { x: 0, y: 0, z: 0 }; for (const f of new Set(view.facesOfPoint(r))) { const v = faceNormal(view, f); d = add3(d, { x: v[0], y: v[1], z: v[2] }); } if (len3(d) > 1e-12) nSum = add3(nSum, toWorldN(normalize3(d))); }
  const nW = len3(nSum) > 1e-9 ? normalize3(nSum) : null;
  const alongScale = nW ? 1 / (len3(lin(Minv, nW)) || 1) : len3(lin(M, { x: 0, y: 0, z: 1 })) || 1;   // 世界长度 / 本地长度（沿这个方向量）
  const what = t.faces.length ? (englishUI ? `${t.faces.length} faces` : `${t.faces.length} 张面`) : t.edges.length ? (englishUI ? `${t.edges.length} edges` : `${t.edges.length} 条边`) : (englishUI ? `${t.points.length} vertices` : `${t.points.length} 个点`);

  /** 沿 nW 拖了多少（世界）：nW 在屏幕上够长 = 拖动在它上面的分量；正对着 / 没有 = 屏幕往上 = 正。 */
  const amountAlong = (s: PointerSample): number => {
    const a = s.pf.project?.(pivot, s.vp), ds = { x: s.x - at.x, y: s.y - at.y };
    if (nW && a) { const b = s.pf.project?.(add3(pivot, nW), s.vp); if (b) { const u = { x: b.x - a.x, y: b.y - a.y }, uu = u.x * u.x + u.y * u.y; if (Math.sqrt(uu) >= 8) return (ds.x * u.x + ds.y * u.y) / uu; } }
    return -ds.y * (worldPerPx(s.pf, s.vp, pivot) || 0);
  };
  let done: number | null = null, even = ctx.config.options.even === true;   // 每一帧照配置读（Alt 切的那一下在 ctx.config.options 里，底座管）；落定之后马后炮改它
  const fine = fineCursor(at);   // Shift 微调（× 0.1，照 Blender）
  const solve = (c: ToolCtx, raw: PointerSample, typed: number | null): number => {
    if (typed !== null) return typed;
    const s = { ...raw, ...fine.at(raw) }, so = c.config.options, snapOn = c.snaps(raw), Ls = Number(so.snapLength) > 0 ? Number(so.snapLength) : 0.2;
    const snapT = snapOn && so.snapToGeometry !== false && nW ? c.snapFreeform(raw, { has: (e) => e.asset === layer && e.domain === "point" && moving.has(e.row) }) : null;
    c.mark(snapT ? { at: snapT.p, kind: snapT.kind, on: snapT.on ?? null } : null);
    if (snapT && nW) return dot3(sub3(snapT.p, pivot), nW);
    const v = amountAlong(s);
    return snapOn && so.snapToGrid === true ? Math.round(v / Ls) * Ls || 0 : v;
  };
  const callsFor = (d: number, on: { readonly t: Target; readonly adopt: readonly ApiCall[] } = { t, adopt }): readonly ApiCall[] => {
    const geom = { ...(on.t.faces.length ? { faces: on.t.faces } : {}), ...(on.t.edges.length ? { edges: on.t.edges } : {}), ...(on.t.points.length ? { points: on.t.points } : {}) };
    return [...on.adopt, { name: "mesh.shrink_fatten", args: { asset: layer, ...geom, distance: d / alongScale, ...(even ? { even: true } : {}) } }];
  };
  const say = (c: ToolCtx, s: PointerSample, d: number): void => {
    c.hint(`${d < 0 ? "收缩" : uiText("膨胀", "Inflate")} ${what} ${fmtLen(Math.abs(d))}（每个点沿自己的法向${even ? "、等厚" : ""}）${c.snaps(s) ? "" : "；吸附关着（右上角的钮）"}`);
  };
  const run = (c: ToolCtx, s: PointerSample, typed: number | null): readonly ApiCall[] | null => {
    even = c.config.options.even === true;
    const d = solve(c, s, typed);
    say(c, s, d); done = d;
    return Math.abs(d) > 1e-9 ? callsFor(d) : null;   // 走 0 = 不动数据
  };
  return {
    label: "膨胀 / 收缩",
    keys: [{ keys: "往外拖 / 往里拖", does: "膨胀 / 收缩" }, { keys: uiText("按住 Shift", "Hold Shift"), does: uiText("微调", "Fine control") }, { keys: "Alt", does: "切等厚（这一下）" }],
    altToggles: "even",   // 照 Blender：拖着时按一下 Alt 切等厚，只管这一下
    frame: (c, s) => run(c, s, null),
    typed(c, text, s) {
      const v = parseQuantity(text, { q: "length" });
      if (typeof v !== "number") { const r = run(c, s, null); c.hint(`打的数读不懂：${v.error}`); return r; }
      return run(c, s, v);
    },
    settled() { return done === null ? "" : `${done < 0 ? "收缩" : uiText("膨胀", "Inflate")}了 ${what} ${fmtLen(Math.abs(done))}${even ? "（等厚）" : ""}`; },
    lastStepEdit(): LastStepEdit | null {
      if (done === null || Math.abs(done) <= 1e-9) return null;
      const fields = [
        { key: "distance", def: { kind: "number", label: uiText("距离", "Distance"), def: done, min: -10000, max: 10000, step: 0.001, quantity: { q: "length" }, scope: "session", pinned: "bar" } as OptionDef },
        { key: "even", def: { kind: "bool", label: uiText("等厚", "Even thickness"), def: even, scope: "session" } as OptionDef },
      ];
      /** 再做一次上一步（Shift+R）：对现在的选区（读活的）照这些参数再做一次。换了一层、没有选区 = null。 */
      const again = (now: Guid, d: number): readonly ApiCall[] | null => {
        if (now !== layer) return null;
        const live: Target = { faces: selectedElements(ctx.reader, layer, "face"), edges: selectedElements(ctx.reader, layer, "edge"), points: selectedElements(ctx.reader, layer, "point") };
        return live.faces.length + live.edges.length + live.points.length ? callsFor(d, { t: live, adopt: [] }) : null;
      };
      return {
        title: "膨胀 / 收缩", fields, values: { distance: done, even },
        changed(v) { const d = Number(v.distance); even = v.even === true; return Number.isFinite(d) ? callsFor(d) : null; },
        repeat(v, now) { const d = Number(v.distance); even = v.even === true; return Number.isFinite(d) ? again(now, d) : null; },
      };
    },
  };
}
