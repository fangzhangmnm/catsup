// src/interface/tools/select.ts —— 「选」（大刀第三十八刀）：点一下 = 拾取 → src/systems/select 的 clickCalls → 一步。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 按着 Shift / Ctrl = 翻点中的那一个（立场表 src/controller/stance.ts 选区那一行：Shift = 加减；这里只有换和翻两种，加 / 减分开的那两档等 src/systems/select 有）；不按 = 换。
// 双击一个部件 = 进去；双击空处 = 退一层（老规矩）。空处拖 = 框选 / 套索（2026-11-28，src/interface/tools/area-select.ts）。
// 2026-11-30（Claude Opus 5.5；user 11-30 手势基座讨论 ai-docs/talks/20261130-gesture-base.md）：按在图元上拖也是框选（「选变换是框」）；
//   点中已经选着的、不按修饰键 = 选区不变，弹选择小窗（第十六轮）；悬停 = 预选（第十三轮定名）。点和拖照点按容差分（TAP_RULES）。选区是看法：锁着也能写（STANDARD_UNSTAMPED）。
// 选成环（2026-11-28 Claude Opus 5.5，上岸表第 14 件剩下的；照 Blender 的键位）：Alt 点 = 选成环（替换），Shift+Alt = 翻（点在选着的边上 = 取消那一圈，不然加上），
//   Ctrl+Alt = 边圈，Ctrl+Shift+Alt = 边圈翻。点中的是这一层的边 = 边环；点 = 那一圈的点；面 = 面环。命令 mesh.selectLoop（src/freeform/commands.ts）。
//   这里只认得命令的名字、不 import 自由建模、不按点边面角读表（模块的边，守卫 test/workpiece-view-imports-guard.test.ts）：点中的不是这一层自己的点 / 边 / 面 = 不做、说一句；
//   新的线里有点线面表的只有自由建模的几何，别的几何类型进来时命令那一头会说读不懂。
//   替换时这一层直接选着的部件（view_layer.selected）也清掉，同普通点一下（clickCalls 空处 replace 那一条里的部件那一半）。
import { clickCalls, enterCalls, exitCalls } from "../../systems/select/index.ts";
import type { PickHit } from "../../systems/pick/index.ts";
import type { Call } from "../../document-model/undo/index.ts";
import type { Tool, ToolCtx, ToolGesture, PointerSample, SelectionWindowItem } from "./tool.ts";
import { TAP_RULES } from "../../controller/feel.ts";
import { DOM_LABEL, SIMILAR_MENU, extraCalls, similarCall } from "./select-extra.ts";
import { hypot } from "../../utilities/exact-math/index.ts";
import { deviceOf, multiSelectNow, selectsFirst } from "../../controller/stance.ts";
import { areaSelectGesture } from "./area-select.ts";

export const SELECT_TOOL: Tool = {
  id: "select",
  /** 预选（2026-11-30）：光标下这一下按下去会作用在谁。点在这一层自己的图元上 = 那个图元；点在这一层下面的部件上 = 那个直接部件（画外框）；锁了选择的 = 没有。 */
  hover(ctx, at) {
    const hit = ctx.scene ? ctx.pick(at) : null;
    ctx.preselect(hit && !hit.selectLocked ? hit : null);
  },
  begin(ctx, at) {
    if (!ctx.scene) { ctx.hint("这里没有能读的编辑器场景"); return null; }
    const hit = ctx.pick(at), lp = ctx.scene.activePath;
    if (at.clicks >= 2) {
      const deeper = hit && hit.path.length > lp.length && lp.every((x, i) => hit.path[i] === x) ? hit.path.slice(0, lp.length + 1) : null;
      const calls = deeper ? enterCalls(ctx.reader, ctx.sceneGuid, deeper) : hit ? [] : exitCalls(ctx.reader, ctx.sceneGuid);
      if (!calls.length) return null;
      ctx.hint(deeper ? "进到这个部件里" : "退一层");
      return { label: deeper ? "进去" : "退一层", frame: () => calls };
    }
    if (at.mods.alt) { const r = loopCalls(ctx, at, hit, at.mods.shift ? "toggle" : "replace", at.mods.ctrl); if (typeof r === "string") { ctx.hint(r); return null; } return { label: r.label, frame: () => r.calls }; }
    if (!hit) return areaSelectGesture(ctx, at);   // 空处：点 = 清掉这一层的；拖 = 框选 / 套索（配置表「空处拖」）
    return clickOrBox(ctx, at, hit);
  },
};

/** 按在图元 / 部件上：没走出点按容差 = 点（选区那一档照旧）；走出了 = 框选 / 套索（user 11-30「选变换是框」：「选」里按在图元上拖也是框）。
 *  点中已经选着的、不按修饰键 = 选区不变，抬起时弹选择小窗（user 11-30 定；点和拖分清靠点按容差 TAP_RULES，笔的容差大一些）。 */
function clickOrBox(ctx: ToolCtx, at: PointerSample, hit: PickHit): ToolGesture | null {
  const multi = multiSelectNow(deviceOf(at.device), String(ctx.config.options.mode));
  const plain = !at.mods.shift && !at.mods.ctrl && !at.mods.alt;
  const onSel = plain && !hit.selectLocked && alreadySelected(ctx, hit);
  const path = at.mods.ctrl && !at.mods.shift && !at.mods.alt && own(ctx, hit) ? pathCalls(ctx, hit) : null;   // Ctrl+点 = 最短路径（Blender 的发起键）
  const click = onSel ? [] : path ?? clickCalls(ctx.reader, ctx.sceneGuid, hit, multi || at.mods.shift || at.mods.ctrl ? "toggle" : "replace");
  const slop = TAP_RULES[at.device]?.slop ?? TAP_RULES.mouse.slop;
  let box: ToolGesture | null | undefined;   // 走出容差那一刻才开（undefined = 还没走出）
  return {
    label: path ? "最短路径" : "选",
    frame(c, s) {
      if (box === undefined && hypot(s.x - at.x, s.y - at.y) > slop) box = areaSelectGesture(ctx, at);
      if (box !== undefined) return box ? box.frame(c, s) : null;
      return click.length ? click : null;
    },
    lift(c, s) {
      if (box === undefined && onSel) c.selectionWindow({ x: s.x, y: s.y, items: windowItems(c, at, hit) });
      return false;
    },
  };
}
/** Ctrl+点 = 最短路径（mesh.selectShortestPath）。Blender 从「活动的那一个」连过来；我们没有活动元素，工具也不留跨两次手势的东西，
 *  所以起点 = 选区里同一种图元中离点中的那一个最近的（这份几何自己的空间里比位置）；那一种没有选着的 = 起点就是它自己（命令只翻它）。 */
function pathCalls(ctx: ToolCtx, hit: PickHit): readonly Call[] {
  const d = hit.domain, rows = d === "point" ? ctx.selection.point : d === "edge" ? ctx.selection.edge : ctx.selection.face;
  let from = hit.row;
  const k = ctx.world().find(hit.path);
  if (rows.length && k >= 0) {
    const sh = ctx.world().shape(k), P = sh.points.position, centre = new Map<number, number[]>();
    const avg = (idx: number[]) => { const c = [0, 0, 0]; for (const i of idx) for (let j = 0; j < 3; j++) c[j] += P[3 * i + j] / idx.length; return c; };
    if (d === "point") for (let i = 0; i < sh.points.count; i++) centre.set(sh.points.row[i], avg([i]));
    else if (d === "edge") for (let s = 0; s < sh.segments.count; s++) centre.set(sh.segments.row[s], avg([sh.segments.ends[2 * s], sh.segments.ends[2 * s + 1]]));
    else for (let f = 0; f < sh.faces.count; f++) { const idx: number[] = []; for (let j = sh.faces.loopStart[f]; j < sh.faces.loopStart[f + 1]; j++) idx.push(sh.faces.loop[j]); centre.set(sh.faces.row[f], avg(idx)); }
    const c0 = centre.get(hit.row);
    if (c0) { let bd = Infinity; for (const r of rows) { const c = centre.get(r); if (!c || r === hit.row) continue; const dx = c[0] - c0[0], dy = c[1] - c0[1], dz = c[2] - c0[2], dd = dx * dx + dy * dy + dz * dz; if (dd < bd) { bd = dd; from = r; } } }
  }
  return [{ name: "mesh.selectShortestPath", args: { guid: ctx.layer!, kind: d, from, to: hit.row } }];
}
/** 点中的是不是已经选着：这一层自己的图元 = 选中那一列有它；这一层的直接部件 = view_layer.selected 里有它。 */
function alreadySelected(ctx: ToolCtx, hit: PickHit): boolean {
  const sc = ctx.scene!, lp = sc.activePath;
  if (own(ctx, hit)) return (hit.domain === "point" ? ctx.selection.point : hit.domain === "edge" ? ctx.selection.edge : ctx.selection.face).includes(hit.row);
  if (hit.path.length > lp.length && lp.every((x, i) => hit.path[i] === x)) { const part = hit.path.slice(0, lp.length + 1); return sc.selected.some((p) => p.length === part.length && p.every((x, i) => x === part[i])); }
  return false;
}
const own = (ctx: ToolCtx, hit: PickHit): boolean => { const sc = ctx.scene!; return ctx.layer !== null && hit.asset === ctx.layer && hit.path.length === sc.activePath.length && hit.path.every((x, i) => x === sc.activePath[i]); };
/** 选择小窗里的项（user 11-30：扩一圈、缩一圈、连着的一整块、一圈、只留这一个、取消这一个）。每一项的调用在点它的那一刻才算。点的是部件 = 只有后两项。 */
function windowItems(ctx: ToolCtx, at: PointerSample, hit: PickHit): SelectionWindowItem[] {
  const { reader, sceneGuid } = ctx, items: SelectionWindowItem[] = [];
  if (own(ctx, hit)) {
    const g = ctx.layer!, loop = loopCalls(ctx, at, hit, "replace", false);
    items.push(
      { id: "more", label: "扩一圈", hint: "Ctrl +", keep: true, calls: () => [{ name: "mesh.selectMore", args: { guid: g } }] },
      { id: "less", label: "缩一圈", hint: "Ctrl −", keep: true, calls: () => [{ name: "mesh.selectLess", args: { guid: g } }] },
      { id: "linked", label: "连着的一整块", hint: "L", calls: () => [{ name: "mesh.selectLinked", args: { guid: g, [hit.domain]: hit.row } }] },
    );
    if (typeof loop !== "string") items.push({ id: "loop", label: hit.domain === "face" ? "一圈（面环）" : "一圈", hint: "Alt 点", calls: () => loop.calls });
    const none = () => [] as readonly Call[];
    items.push({ id: "more-menu", label: "更多", calls: none, children: [
      { id: "similar", label: `选相似的${DOM_LABEL[hit.domain]}`, hint: "Shift G", calls: none, children: SIMILAR_MENU[hit.domain].map((m) => ({ id: `similar:${m.type}`, label: m.label, calls: () => [similarCall(g, m.type)] })) },
      { id: "nth-here", label: "隔一个取消（从这一个起）", calls: () => [{ name: "mesh.selectNth", args: { guid: g, [hit.domain]: hit.row } }] },
      ...extraCalls(g, hit.domain).filter((x) => x.id !== "nth"),
    ] });
  }
  items.push(
    { id: "only", label: "只留这一个", calls: () => clickCalls(reader, sceneGuid, hit, "replace") },
    { id: "drop", label: "取消这一个", hint: "Shift 点", calls: () => clickCalls(reader, sceneGuid, hit, "toggle") },
  );
  return items;
}
/** 会选的工具按下的那一刻先问（立场表 selectsFirst，键鼠「先选、再快捷键、再拖」）：该交给「选」= 交回「选」的这一下（标 selecting，底座不按手柄那一套解释点一下）；
 *  「选」起不了 = null；不归「选」= undefined（工具照自己的做）。notGrabbable = 按下处没有这把工具抓得到的东西。 */
export function selectFirstGesture(ctx: ToolCtx, at: PointerSample, notGrabbable: boolean): ToolGesture | null | undefined {
  if (ctx.grip || !selectsFirst(deviceOf(at.device), notGrabbable, at.mods)) return undefined;
  const g = SELECT_TOOL.begin(ctx, at);
  return g ? { ...g, selecting: true } : null;
}

/** 这一层摆在世界里的矩阵的逆（3 × 4 行优先）：把视线换到这份几何自己的空间。奇异 = null。 */
function invert(m: Float64Array): number[] | null {
  const [a, b, c, , d, e, f, , g, h, i] = m, A = e * i - f * h, B = f * g - d * i, Cc = d * h - e * g, det = a * A + b * B + c * Cc;
  if (!(Math.abs(det) > 0)) return null;
  const r = [A / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, B / det, (a * i - c * g) / det, (c * d - a * f) / det, 0, Cc / det, (b * g - a * h) / det, (a * e - b * d) / det, 0];
  const tx = m[3], ty = m[7], tz = m[11];
  r[3] = -(r[0] * tx + r[1] * ty + r[2] * tz); r[7] = -(r[4] * tx + r[5] * ty + r[6] * tz); r[11] = -(r[8] * tx + r[9] * ty + r[10] * tz);
  return r;
}
/** 选成环要跑的调用（Alt 点、选择小窗的「一圈」）：mode = replace / toggle，ring = 边圈。点中的不是这一层自己的图元 = 交回一句为什么。 */
function loopCalls(ctx: ToolCtx, at: PointerSample, hit: PickHit | null, mode: "replace" | "toggle", ring: boolean): { label: string; calls: readonly Call[] } | string {
  const layer = ctx.layer;
  if (!hit || !own(ctx, hit)) return "选成环：要点在这一层的点、边或面上";
  const args: Record<string, unknown> = { guid: layer, [hit.domain]: hit.row, mode };
  if (ring) args.ring = true;
  if (hit.domain !== "edge") {
    const M = ctx.activeMatrix(), inv = M ? invert(M) : null;
    if (!inv) return "选成环：这一层的矩阵是奇异的";
    const ray = at.pf.ray(at.x, at.y, at.vp), o = ray.origin, d = ray.dir;
    args.ray = [inv[0] * o.x + inv[1] * o.y + inv[2] * o.z + inv[3], inv[4] * o.x + inv[5] * o.y + inv[6] * o.z + inv[7], inv[8] * o.x + inv[9] * o.y + inv[10] * o.z + inv[11],
      inv[0] * d.x + inv[1] * d.y + inv[2] * d.z, inv[4] * d.x + inv[5] * d.y + inv[6] * d.z, inv[8] * d.x + inv[9] * d.y + inv[10] * d.z];
  }
  // 替换时这一层直接选着的部件也清（clickCalls 空处 replace 的部件那一半；网格自己的选区由命令清，清之前它要数「已经选着没有」）
  const parts = mode === "replace" ? clickCalls(ctx.reader, ctx.sceneGuid, null, "replace").filter((c) => c.name === "asset.setPropertyValues") : [];
  const what = hit.domain === "face" ? "面环" : ring ? "边圈" : "边环";
  return { label: `选${what}`, calls: [...parts, { name: "mesh.selectLoop", args: args as Call["args"] }] };
}
