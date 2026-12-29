// src/freeform/tools/extrude.ts —— 新页面的「挤出」（左柱「挤出」那一格，id = extrude；E 键盘起手；操纵手柄「pull」那一家）。交出去的命令 = mesh.extrude_region（照 Blender，src/freeform/ops/extrude.ts），一步撤销。
// created 2026-11-28 by Claude Opus 5.5（上岸表第 12 件）。手感照老页面的 src/editor/tools/mesh-pull.ts，只重写碰数据的那一半：
//   · 和选区的关系 = ②b 立即选择指令式（UX 表第 38 件，2026-12-02）：哪一下归默认选择行为由底座判，这里没有选的代码；这里不认的（交回 null）底座接着交给默认选择行为。
//   · 按下作用在什么上（同移动的三分法）：按在把手上 = 挤选区；按在选区外的东西上 = 挤它（落定那一步里选区先换成它，挤完新长的选着，照 Blender；2026-12-02 以前没选区 = 做完不留选区）；
//     按在选区上或空处 = 挤选区；都没有 = 起不了。没有选区时只认面（老的：点和边不挡路；挤边 / 点先选中）。
//   · 挤什么：选区里的面、边、点一起交给命令（Blender 的挤出区域吃的就是整个选区）。
//   · 怎么拖：有面 = 沿面的法向（平均）拖多少走多少；只有边 / 点 = 屏幕平面随手拖（Blender 手感，user 10-28 晚）。
//     把手（2026-12-02，user「挤出应该是一个法向的箭头」「一个圆点任意拖动，一个法向的箭头是建议拖动方向」）：拖法向的箭头 = 沿法向；拖圆点 = 任意拖。锁：X / Y / Z 键 > 这一下按着的箭头 > 不锁。
//   · 吸附（右上角锁钮开着；2026-11-30 前是 Shift XOR 吸附的底）：抓住的那个点落到光标下的点 > 线 > 面（同移动，被挤的点不算），再按锁 / 法向投影。
//   · Shift = 微调：拖的量 × 0.1（照 Blender；2026-11-30 user「shift变成微调」）。
//   · 打数 = 挤多长：锁着轴 = 沿轴；有面 = 沿法向；边 / 点 = 沿各自的法向。右键 = 原地留下（挤出 0，新长的接着 G 挪）。落定后的小窗改距离。
//     「量 /N」= 一共挤这么长、平分成 N 节；「量 *N」= 每节这么长、挤 N 节（UX 表第 44 件，user 12-02 照提案定）；只打「/N」「*N」= 量照鼠标。
//     交给命令的 steps（照 Blender 的 Extrude Repeat）。落定后的小窗里多一格「节数」，量那几格是打的时候那个意思（/ = 一共，* = 每节）。
//   · 挤法（工具条，2026-11-29 Claude Opus 5.5 照 Blender 的 E 和 Alt+E 补）：挤出（E）/ 沿各自法向（mesh.extrude_region along，等厚 = Blender 收缩 / 膨胀的 Offset Even）/
//     各自的面（mesh.extrude_faces）/ 流形（mesh.extrude_region dissolve_ortho，拖法同挤出）。后三样只在选了面时有分别；没有面 = 照挤出做、提示行说一句。
//     沿各自法向、各自的面拖的是「沿法向走多远」，锁轴和手柄中心不管用（Blender 的收缩 / 膨胀也没有轴）。落定后的小窗多一个「翻法向」（Blender 的 Flip Normals）。
import { englishUI, uiText } from "../../controller/ui-language.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { selectedElements } from "../../../lib/editor-scene/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import { faceNormal as newellOf } from "../kernel/face-geometry.ts";
import { pointPositionPerMeterOf } from "../../../lib/mesh/index.ts";   // 一米是多少格：照点的位置那一列写的单位查（上岸表第 97 件）
import { type M34, applyM, invM, layerGeom, pointsOf } from "./layer-points.ts";
import { freeformGizmo } from "./handle-gizmo.ts";
import { type Pt3, add3, dot3, len3, normalize3, scale3, sub3 } from "../../utilities/exact-math/vec3.ts";
import { worldPerPx } from "../../view/camera.ts";
import { clickCalls } from "../../systems/select/index.ts";
import { preselectHit } from "../../user-space/tools/preselect.ts";
import { dragDelta, dragMaxLen } from "../../controller/lock-drag.ts";
import { moveLock } from "../../controller/axis-apply.ts";
import { fmtLen, parseQuantity } from "../../controller/units.ts";
import { fineCursor } from "../../controller/fine-cursor.ts";
import type { OptionDef, OptionValue } from "../../controller/tool-options.ts";
import { perStep, repeatSay, splitTypedRepeat, type TypedRepeat } from "../../user-space/tools/typed-repeat.ts";
import { axisNameOf, type LastStepEdit, type PointerSample, type ToolClass, type ToolCtx, type ToolGesture, type ToolKeys } from "../../user-space/tools/tool.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { snapWins } from "../../systems/snap/increments.ts";

type Target = { readonly faces: readonly number[]; readonly edges: readonly number[]; readonly points: readonly number[] };
/** 一帧的结果：沿各自法向走多远（世界）或者整体平移（世界）。 */
type Motion = { readonly along: number } | { readonly off: Pt3 };

/** 提示表（UX 表第 6 件；规矩照 start：按在选区外的东西上 = 挤它，没选区只认面）。归默认选择行为的那几格由底座拼。 */
const EXTRUDE_KEYS: ToolKeys = {
  face: [{ keys: uiText("拖", "Drag"), does: uiText("挤出它（选着的 = 挤出选区）", "Extrude face or selection") }], point: [{ keys: uiText("拖", "Drag"), does: "有选区 = 挤它" }], edge: [{ keys: uiText("拖", "Drag"), does: "有选区 = 挤它" }],
};
export const EXTRUDE_TOOL: ToolClass = {
  id: "extrude",
  pickPriority: "face",   // 优先面（user 2026-12-11「extrude, insert优先面（现在小面点不到）」；比例见 feel.ts PICK_SHARES）
  mode: {
    kind: "immediate-selection-command",
    movedRows: true,   // 交给命令的是行号和量（修改器工单第 4 刀）
    keys: EXTRUDE_KEYS,
    handles: { family: "pull", gizmo: (ctx) => freeformGizmo(ctx, "normal", "center") },   // 永远朝法向（Z = 选区的法向）：一根法向的箭头 + 圆点，不看手柄的朝向那一格
    /** 预选（2026-11-30）：光标下的那一样都亮（这一层的点 / 边、又没有选区时按下去 = 这里不认，归默认选择行为：选它）。 */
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
  if (own && !inSel && (hasSel || hit.domain === "face")) {   // 按在选区外的东西上 = 挤它（没选区只认面）
    t = { faces: hit.domain === "face" ? [hit.row] : [], edges: hit.domain === "edge" ? [hit.row] : [], points: hit.domain === "point" ? [hit.row] : [] };
    adopt = clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "replace");   // 没有选区时也先选上它：挤完新长的选着，照 Blender（2026-12-02，user「三个和blender对齐」；以前没选区 = 做完不留选区）
  } else if (hasSel) t = { faces: [...sel.face], edges: [...sel.edge], points: [...sel.point] };
  else { ctx.hint(keyboard ? "挤出：先选要挤的面、边、点" : "挤出：直接在面上按下拖；要挤边 / 点，先选中它们"); return null; }

  // 被挤的点（世界）、中心、抓住的点、量拖动量的方向
  const rows = pointsOf(ctx, layer, { point: t.points, edge: t.edges, face: t.faces });
  if (!rows.length) return null;
  const P = ctx.reader.table(layer, "point")!.column("position");
  const MICRO = pointPositionPerMeterOf(ctx.reader, layer);
  const local = (p: number): Pt3 => ({ x: P[3 * p] / MICRO, y: P[3 * p + 1] / MICRO, z: P[3 * p + 2] / MICRO });
  const baseW = rows.map((r) => applyM(M, local(r)));
  let c0: Pt3 = { x: 0, y: 0, z: 0 }; for (const p of baseW) c0 = add3(c0, p);
  // 中心 = 把手画的那一点（圆点、箭头的起点；freeformGizmo 一个口），没有把手（算不出）= 点的平均。2026-12-04：以前一律用点的平均，选区不对称时和画出来的圆点不在一处。
  const pivot = freeformGizmo(Object.assign(Object.create(ctx) as ToolCtx, { selection: { point: t.points, edge: t.edges, face: t.faces, parts: [] } }), "normal", "center")?.origin ?? scale3(c0, 1 / baseW.length), r0 = at.pf.ray(at.x, at.y, at.vp);
  const grab = own && hit ? hit.at : pivot;
  let handle = baseW[0], bd = Infinity;   // 吸附时落到目标上的那一点 = 离按下处最近的被挤的点
  for (const p of baseW) { const q = at.pf.project?.(p, at.vp); const d = q ? hypot(q.x - at.x, q.y - at.y) : Infinity; if (d < bd) { bd = d; handle = p; } }
  /** 落到吸附目标上的那一点（2026-12-04，同变换：user「拖把手和键盘起手时用变换中心，直接拖几何时用最近的点」）：按在把手上、键盘起手 = 中心（和 grab 同一点）；直接按在几何上拖 = 最近的点。 */
  const snapBase = keyboard || ctx.grip ? pivot : handle;
  const moving = new Set(rows), Minv = invM(M);
  const lin = (m: M34, v: Pt3): Pt3 => ({ x: m[0] * v.x + m[1] * v.y + m[2] * v.z, y: m[4] * v.x + m[5] * v.y + m[6] * v.z, z: m[8] * v.x + m[9] * v.y + m[10] * v.z });
  const toWorldN = (n: Pt3): Pt3 => normalize3({ x: Minv[0] * n.x + Minv[4] * n.y + Minv[8] * n.z, y: Minv[1] * n.x + Minv[5] * n.y + Minv[9] * n.z, z: Minv[2] * n.x + Minv[6] * n.y + Minv[10] * n.z });   // 法向 = 逆的转置
  // 面：法向平均（世界）；边 / 点：各点法向的平均，只拿来把「沿各自法向」那一种的拖动量在屏幕上量出来
  let nSum: Pt3 = { x: 0, y: 0, z: 0 };
  if (t.faces.length) for (const f of t.faces) { const v = newellOf(view, f); if (v[0] || v[1] || v[2]) nSum = add3(nSum, toWorldN({ x: v[0], y: v[1], z: v[2] })); }
  else for (const r of rows) { let d: Pt3 = { x: 0, y: 0, z: 0 }; for (const f of new Set(view.facesOfPoint(r))) { const v = newellOf(view, f); d = add3(d, { x: v[0], y: v[1], z: v[2] }); } if (len3(d) > 1e-12) nSum = add3(nSum, toWorldN(normalize3(d))); }
  const nW = len3(nSum) > 1e-9 ? normalize3(nSum) : null;
  const alongScale = nW ? 1 / (len3(lin(Minv, nW)) || 1) : len3(lin(M, { x: 0, y: 0, z: 1 })) || 1;   // 世界长度 / 本地长度（沿这个方向量）

  const what = t.faces.length ? (englishUI ? `${t.faces.length} ${t.faces.length === 1 ? "face" : "faces"}` : `${t.faces.length} 张面`) : t.edges.length ? (englishUI ? `${t.edges.length} ${t.edges.length === 1 ? "edge" : "edges"}` : `${t.edges.length} 条边`) : (englishUI ? `${t.points.length} ${t.points.length === 1 ? "vertex" : "vertices"}` : `${t.points.length} 个点`);
  const opt = ctx.config.options, askMode = String(opt.extrudeMode ?? "region");
  const mode = t.faces.length || askMode === "region" || askMode === "manifold" ? askMode : "region";   // 沿各自法向 / 各自的面 只对面
  const modeNote = mode !== askMode ? "（没选面，照挤出做）" : "";
  const perNormal = mode === "normals" || mode === "individual";
  let even = opt.extrudeEven === true, flipN = false;
  /** 沿 nW 拖了多少（世界）：nW 在屏幕上够长 = 拖动在它上面的分量；正对着 / 没有 = 屏幕往上 = 正。 */
  const amountAlong = (s: PointerSample): number => {
    const a = s.pf.project?.(pivot, s.vp), ds = { x: s.x - at.x, y: s.y - at.y };
    if (nW && a) { const b = s.pf.project?.(add3(pivot, nW), s.vp); if (b) { const u = { x: b.x - a.x, y: b.y - a.y }, uu = u.x * u.x + u.y * u.y; if (Math.sqrt(uu) >= 8) return (ds.x * u.x + ds.y * u.y) / uu; } }
    return -ds.y * (worldPerPx(s.pf, s.vp, pivot) || 0);
  };
  let last = at, done: Motion | null = null, rep: TypedRepeat | null = null;
  const fine = fineCursor(at);   // Shift 微调的虚光标（× 0.1，照 Blender；controller/fine-cursor.ts，2026-11-30）
  const solve = (c: ToolCtx, raw: PointerSample, typed: number | null): Motion => {
    const kk = moveLock(c.lock), keyed = !!(kk.axis || kk.plane), ax = keyed ? kk.axis : c.grip?.axis ?? null, pn = keyed ? kk.plane : c.grip?.plane ?? null;
    const s = { ...raw, ...fine.at(raw) };   // 拖了多少量虚光标；吸到哪照真的光标
    // 吸附（UX 表第 86 件）：总开关开着时照勾着的那几种——吸到几何 = 落到吸到的点上；取整 = 挤出的距离取吸附长度的整数倍（吸到了具体的东西就不再取整）。
    const snapOn = c.snaps(raw) && typed === null, so = c.config.options, Ls = Number(so.snapLength) > 0 ? Number(so.snapLength) : 0.2;
    const snap0 = snapOn && so.snapToGeometry !== false ? c.snapFreeform(raw, { has: (e) => e.asset === layer && e.domain === "point" && moving.has(e.row) }) : null;
    const snapT = snap0 && snapWins(snap0.kind, so.snapToGrid === true, !!(ax || pn)) ? snap0 : null;   // 取整开着时落在面上不盖过取整；锁着时吸到坐标轴的线不算（systems/snap/increments.ts snapWins；2026-12-04）
    c.mark(snapT ? { at: snapT.p, kind: snapT.kind, on: snapT.on ?? null } : null);
    const top = s.pf.ray(s.x, 0, s.vp), bot = s.pf.ray(s.x, s.vp.h, s.vp);
    const d = snapT ? sub3(snapT.p, snapBase) : dragDelta(r0, s.pf.ray(s.x, s.y, s.vp), grab, { axis: ax, plane: pn }, dragMaxLen(r0, top, bot, grab)).d;
    if (kk.axis) c.guides([{ a: add3(grab, scale3(kk.axis, -1000)), b: add3(grab, scale3(kk.axis, 1000)), axis: axisNameOf(kk.axis, c.world().frame) }]);
    const rq = (v: number): number => (snapOn && !snapT && so.snapToGrid === true ? Math.round(v / Ls) * Ls || 0 : v);
    if (perNormal) return { along: typed ?? (snapT && nW ? dot3(d, nW) : rq(amountAlong(s))) };
    if (typed !== null) {
      if (ax) return { off: scale3(ax, typed) };
      return t.faces.length ? { off: scale3(nW ?? { x: 0, y: 0, z: 1 }, typed) } : { along: typed };
    }
    if (ax) return { off: scale3(ax, snapT ? dot3(d, ax) : rq(dot3(d, ax))) };
    if (pn) return { off: snapT ? sub3(d, scale3(pn, dot3(d, pn))) : d };
    const free = c.grip ? c.grip.id === "mc" : !t.faces.length;   // 拖圆点 = 任意拖（面、边、点都是）；直接拖图元：面 = 沿法向、边 / 点 = 屏幕平面随手拖
    if (free) return { off: d };
    const amt = snapT && nW ? dot3(d, nW) : rq(amountAlong(s));
    return t.faces.length ? { off: nW ? scale3(nW, amt) : { x: 0, y: 0, z: 0 } } : { along: amt };
  };
  const amountOf = (m: Motion): number => ("along" in m ? Math.abs(m.along) : len3(m.off));
  /** m = 打的 / 拖的那个量；份数照 rep 拆成每节多少、几节（/N = 一共 m，*N = 每节 m）。 */
  const callsFor = (m: Motion, r: TypedRepeat | null = rep, on: { readonly t: Target; readonly adopt: readonly ApiCall[] } = { t, adopt }): readonly ApiCall[] => {
    const { t, adopt } = on;   // 再做一次上一步（UX 表第 68 件）= 换成现在的选区、不带换选区的那几条
    const { each, steps } = perStep(1, r), k = each;
    m = "along" in m ? { along: m.along * k } : { off: scale3(m.off, k) };
    const st: { steps?: number } = steps > 1 ? { steps } : {};
    const geom = { ...(t.faces.length ? { faces: t.faces } : {}), ...(t.edges.length ? { edges: t.edges } : {}), ...(t.points.length ? { points: t.points } : {}) };
    const how = "along" in m ? { along: m.along / alongScale } : (() => { const o = lin(Minv, m.off); return { offset: [o.x, o.y, o.z] as const }; })();
    if (mode === "individual") return [...adopt, { name: "mesh.extrude_faces", args: { asset: layer, faces: t.faces, ...("along" in how ? how : {}), ...st } }];
    const extra = { ...(flipN ? { normal_flip: true } : {}), ...(mode === "manifold" ? { dissolve_ortho: true } : {}), ...(mode === "normals" && even ? { even: true } : {}) };
    return [...adopt, { name: "mesh.extrude_region", args: { asset: layer, ...geom, ...how, ...extra, ...st } }];
  };
  const say = (c: ToolCtx, s: PointerSample, m: Motion): void => {
    const how = mode === "normals" ? `沿各自法向${even ? "、等厚" : ""}` : mode === "individual" ? "各自的面，沿各自法向" : c.grip ? `手柄：${c.grip.say}` : t.faces.length ? uiText("沿法向拖", "Along normal") : "屏幕平面随手拖";
    if (englishUI) c.hint(`Extrude ${what} · ${fmtLen(amountOf(m))} · ${mode === "normals" || mode === "individual" ? "Individual normals" : c.grip ? "Handle" : t.faces.length ? "Along normal" : "Free"}${c.snaps(s) ? "" : " · Snapping off"}`);
    else c.hint(`${mode === "manifold" ? uiText("流形挤出", "Extrude manifold") : uiText("挤出", "Extrude")} ${what}${modeNote} ${fmtLen(amountOf(m))}${repeatSay(rep, "节")}（${how}）${c.snaps(s) ? "" : "；吸附关着（右上角的钮）"}`);
  };
  const run = (c: ToolCtx, s: PointerSample, typed: number | null): readonly ApiCall[] | null => {
    last = s;
    const m = solve(c, s, typed);
    say(c, s, m); done = m;
    return amountOf(m) > 1e-9 ? callsFor(m) : null;   // 挤出 0 = 不动数据（叠在一起的面）；要原地留下用右键
  };
  return {
    label: uiText("挤出", "Extrude"),
    keys: [{ keys: uiText("按住 Shift", "Hold Shift"), does: uiText("微调", "Fine control") }, { keys: uiText("右键", "Right click"), does: uiText("原地留下（接着按 G 挪开）", "Extrude in place (G to move)") }],
    frame: (c, s) => { rep = null; return run(c, s, null); },
    typedRepeats: true,   // 认「量 /N」「量 *N」（提示行照这一项说）
    typed(c, text, s) {
      const sp = splitTypedRepeat(text);
      if ("error" in sp) { rep = null; const r = run(c, s, null); c.hint(sp.error); return r; }
      rep = sp.repeat;
      if (sp.amount === null) return run(c, s, null);   // 只打了份数：量照鼠标
      const v = parseQuantity(sp.amount, { q: "length" });
      if (typeof v !== "number") { rep = null; const r = run(c, s, null); c.hint(`打的数读不懂：${v.error}`); return r; }
      return run(c, s, v);
    },
    secondary() { done = { off: { x: 0, y: 0, z: 0 } }; rep = null; return callsFor(done); },   // 右键 = 原地留下（Blender E 然后右键）
    settled() {
      if (englishUI) return done && amountOf(done) <= 1e-9 ? `Extruded ${what} in place. Press G to move.` : `Extruded ${what}`;
      return done && amountOf(done) <= 1e-9 ? `原地挤出了 ${what}（叠在原来的位置上，新长出来的在选区里）：按 G 挪开` : `挤出了 ${what}${repeatSay(rep, "节")}`; },
    lastStepEdit(): LastStepEdit | null {
      if (!done || amountOf(done) <= 1e-9) return null;
      const d = done, r0 = rep, len = (label: string, def: number): OptionDef => ({ kind: "number", label, def, min: -10000, max: 10000, step: 0.001, quantity: { q: "length" }, scope: "session" });
      const bool = (label: string, def: boolean): OptionDef => ({ kind: "bool", label, def, scope: "session" });
      const title = mode === "individual" ? uiText("挤出各自的面", "Extrude individual faces") : mode === "normals" ? uiText("沿各自法向挤出", "Extrude along normals") : mode === "manifold" ? uiText("流形挤出", "Extrude manifold") : uiText("挤出", "Extrude");
      const flags = mode === "individual" ? [] : [{ key: "normal_flip", def: bool("翻法向", flipN) }, ...(mode === "normals" ? [{ key: "even", def: bool(uiText("等厚", "Even thickness"), even) }] : [])];
      const setFlags = (v: Readonly<Record<string, OptionValue>>): void => { if (mode !== "individual") flipN = v.normal_flip === true; if (mode === "normals") even = v.even === true; };
      const flagValues = mode === "individual" ? {} : { normal_flip: flipN, ...(mode === "normals" ? { even } : {}) };
      // 节数（UX 表第 44 件）：量那几格照打的时候的意思（/ = 一共，* = 每节；没打份数 = 每节）；改节数 = 照同一个意思重挤
      const per = r0?.op ?? "*", stepsField = [{ key: "steps", def: { kind: "number", label: per === "/" ? "节数（平分）" : "节数", def: r0?.n ?? 1, min: 1, max: 1000, step: 1, scope: "session" } as OptionDef }];
      const repOf = (v: Readonly<Record<string, OptionValue>>): TypedRepeat | null => { const n = Math.round(Number(v.steps)); return n >= 1 && n <= 1000 ? { op: per, n } : null; };
      /** 再做一次上一步（UX 表第 68 件；Blender 的 Repeat Last）：对现在的选区（读活的）照这些参数再挤一次。换了一层、没有选区（各自的面：没选着面）= null。 */
      const again = (now: Guid, m: Motion, r: TypedRepeat | null): readonly ApiCall[] | null => {
        if (now !== layer || !r) return null;
        const live: Target = { faces: selectedElements(ctx.reader, layer, "face"), edges: selectedElements(ctx.reader, layer, "edge"), points: selectedElements(ctx.reader, layer, "point") };
        if (!(mode === "individual" ? live.faces.length : live.faces.length + live.edges.length + live.points.length)) return null;
        return callsFor(m, r, { t: live, adopt: [] });
      };
      if ("along" in d) return { title, fields: [{ key: "along", def: len("沿法向", d.along) }, ...stepsField, ...flags], values: { along: d.along, steps: r0?.n ?? 1, ...flagValues }, changed: (v) => { const x = Number(v.along), r = repOf(v); setFlags(v); return Number.isFinite(x) && r ? callsFor({ along: x }, r) : null; },
        repeat: (v, now) => { const x = Number(v.along); setFlags(v); return Number.isFinite(x) ? again(now, { along: x }, repOf(v)) : null; } };
      return {
        title,
        fields: [{ key: "x", def: { ...len("X", d.off.x), pinned: "bar" } as OptionDef }, { key: "y", def: { ...len("Y", d.off.y), pinned: "bar" } as OptionDef }, { key: "z", def: { ...len("Z", d.off.z), pinned: "bar" } as OptionDef }, ...stepsField, ...flags],   // 三个轴都露在马后炮的条上（UX 表第 43 件）
        values: { x: d.off.x, y: d.off.y, z: d.off.z, steps: r0?.n ?? 1, ...flagValues },
        changed(v) { const o = { x: Number(v.x), y: Number(v.y), z: Number(v.z) }, r = repOf(v); setFlags(v); return [o.x, o.y, o.z].every(Number.isFinite) && r ? callsFor({ off: o }, r) : null; },
        repeat(v, now) { const o = { x: Number(v.x), y: Number(v.y), z: Number(v.z) }; setFlags(v); return [o.x, o.y, o.z].every(Number.isFinite) ? again(now, { off: o }, repOf(v)) : null; },
      };
    },
  };
}
