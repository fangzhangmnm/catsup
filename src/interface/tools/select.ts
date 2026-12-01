// src/interface/tools/select.ts —— 「选」（大刀第三十八刀）：点一下 = 拾取 → src/systems/select 的 clickCalls → 一步。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 按着 Shift / Ctrl = 翻点中的那一个（立场表 src/controller/stance.ts 选区那一行：Shift = 加减；这里只有换和翻两种，加 / 减分开的那两档等 src/systems/select 有）；不按 = 换。
// 双击一个部件 = 进去；双击空处 = 退一层（老规矩）。双击这一层的图元 = 它和挨着的（SketchUp）、三击 = 连着的一整块（2026-11-30，multiClick）。空处拖 = 框选 / 套索（2026-11-28，src/interface/tools/area-select.ts）。
// 2026-11-30（Claude Opus 5.5；user 11-30 手势基座讨论 ai-docs/talks/20261130-gesture-base.md）：按在图元上拖也是框选（「选变换是框」）；
//   点中已经选着的、不按修饰键 = 选区不变，弹选择小窗（第十六轮）；悬停 = 预选（第十三轮定名）。点和拖照点按容差分（TAP_RULES）。选区是看法：锁着也能写（STANDARD_UNSTAMPED）。
// 选成环（2026-11-28 Claude Opus 5.5，上岸表第 14 件剩下的；照 Blender 的键位）：Alt 点 = 选成环（替换），Shift+Alt = 翻（点在选着的边上 = 取消那一圈，不然加上），
//   Ctrl+Alt = 边圈，Ctrl+Shift+Alt = 边圈翻。点中的是这一层的边 = 边环；点 = 那一圈的点；面 = 面环。命令 mesh.selectLoop（src/freeform/commands.ts）。
//   这里只认得命令的名字、不 import 自由建模、不按点边面角读表（模块的边，守卫 test/workpiece-view-imports-guard.test.ts）：点中的不是这一层自己的点 / 边 / 面 = 不做、说一句；
//   新的线里有点线面表的只有自由建模的几何，别的几何类型进来时命令那一头会说读不懂。
//   替换时这一层直接选着的部件（view_layer.selected）也清掉，同普通点一下（clickCalls 空处 replace 那一条里的部件那一半）。
import { clickCalls } from "../../systems/select/index.ts";
import type { PickHit } from "../../systems/pick/index.ts";
import type { Call } from "../../document-model/undo/index.ts";
import type { ContextPopup, ContextWhere, KeyHint, Tool, ToolCtx, ToolGesture, ToolKeys, PointerSample, SelectionWindowItem } from "./tool.ts";
import { DOM_LABEL, SIMILAR_MENU, similarCall } from "./select-extra.ts";
import { deviceOf, multiSelectNow, selectsFirst } from "../../controller/stance.ts";
import { areaSelectGesture } from "./area-select.ts";

/** 「选」的提示表（UX 表第 6 件）：光标停在什么上面时按什么做什么（规矩照 begin / clickOrBox）。 */
const ON_ELEMENT = [{ keys: "点", does: "只选它" }, { keys: "三击", does: "选连着的一整块" }, { keys: "Shift 点", does: "加选 / 去掉" }, { keys: "Ctrl 点", does: "最短路径" }, { keys: "Alt 点", does: "选一圈" }, { keys: "拖", does: "框选" }] as const;
/** 点那一格后面插上双击（双击按图元分：点 / 边 / 面各一样）。 */
export const withDouble = (does: string, el: readonly KeyHint[] = ON_ELEMENT): KeyHint[] => [el[0], { keys: "双击", does }, ...el.slice(1)];
export const SELECT_KEYS: ToolKeys = {
  point: withDouble("选它和相邻的点"), edge: [...withDouble("选一圈"), { keys: "Ctrl Alt 点", does: "选一环" }], face: withDouble("选这一片（到 sharp 边为止）"),
  part: [{ keys: "点", does: "选这个部件" }, { keys: "双击", does: "进到部件里" }, { keys: "拖", does: "框选" }],
  none: [{ keys: "点", does: "清掉选区" }, { keys: "拖", does: "框选" }, { keys: "双击", does: "退一层" }],
};

export const SELECT_TOOL: Tool = {
  id: "select",
  keys: SELECT_KEYS,
  /** 预选（2026-11-30）：光标下这一下按下去会作用在谁。点在这一层自己的图元上 = 那个图元；点在这一层下面的部件上 = 那个直接部件（画外框）；锁了选择的 = 没有。 */
  hover(ctx, at) { ctx.preselect(preselectHit(ctx, at)); },
  /** 右键（user 11-30「以后右键就是上面是胶囊下面是上下文菜单」「选择相关的变成...放在胶囊里面」）：先看点在哪（ContextWhere），再照 CONTEXT_BY_WHERE 那一行弹。
   *  选择那一类全在胶囊里（− 连着的 一圈 一环 … +），下面的菜单留给别的事（现在空着；命令上架 = UX 表第 5 件）。 */
  context(ctx, at) {
    if (!ctx.scene || !ctx.layer) return null;
    const h = ctx.pick(at), hit = h && !h.selectLocked ? h : null;
    const where: ContextWhere = !hit ? "empty" : alreadySelected(ctx, hit) ? "selection" : "unselected";
    return CONTEXT_BY_WHERE[where](ctx, at, hit);
  },
  begin(ctx, at) {
    if (!ctx.scene) { ctx.hint("这里没有能读的编辑器场景"); return null; }
    const hit = ctx.pick(at), lp = ctx.layerPath;
    if (at.clicks >= 2 && at.motion === "tap") {
      if (hit && own(ctx, hit)) return multiClick(ctx, at, hit);   // 这一层自己的图元：双击 = 它和周围，三击 = 连着的一整块
      if (at.clicks > 2) return null;   // 部件上、空处只认双击（三击不再进一层、退一层）
      const deeper = hit && hit.path.length > lp.length && lp.every((x, i) => hit.path[i] === x) ? hit.path.slice(0, lp.length + 1) : null;
      // 进一层 / 退一层 = 写视图（上岸表第 125 件）：不是命令、不起手势、不占撤销步
      if (deeper) { ctx.setLayerPath(deeper); ctx.hint("进到这个部件里"); }
      else if (!hit && lp.length) { ctx.setLayerPath(lp.slice(0, -1)); ctx.hint("退一层"); }
      return null;
    }
    if (at.mods.alt) { const r = loopCalls(ctx, at, hit, at.mods.shift ? "toggle" : "replace", at.mods.ctrl); if (typeof r === "string") { ctx.hint(r); return null; } return { label: r.label, frame: () => r.calls }; }
    if (!hit) return areaSelectGesture(ctx, at);   // 空处：点 = 清掉这一层的；拖 = 框选 / 套索（配置表「空处拖」）
    return clickOrBox(ctx, at, hit);
  },
};

/** 预选的共用规矩（「选」和对图元做事的那几把工具的 hover 都问这一处）：光标下拾取到的、没锁选择的那一样；没有 = null。
 *  2026-11-30 Claude Opus 5.5（user 11-30「鼠标移动到东西上面应该高亮」：原来只有「选」亮，移动 / 旋转 / 缩放 / 推拉 / 插入 / 删除悬停什么都不亮）。 */
export function preselectHit(ctx: ToolCtx, at: PointerSample): PickHit | null {
  const hit = ctx.scene ? ctx.pick(at) : null;
  return hit && !hit.selectLocked ? hit : null;
}

/** 双击、三击这一层自己的图元（user 11-30「各种工具选择的时候恢复双击和三击的功能，双击是选择它和周围。三击是 L」；「周围」= SketchUp 那种，user 随后纠正）：
 *  双击：边 = 选环（同 Alt 点）；点 = 它 + 有边相连的点；面 = 这一片（越过没标 sharp 的边连过去）+ 这些面的边（mesh.selectAround）；三击 = 只选它、再选连着的一整块（mesh.selectLinked，同 L）。
 *  按着 Shift / Ctrl = 不先清选区，加进来。锁了选择的 = 不做。 */
function multiClick(ctx: ToolCtx, at: PointerSample, hit: PickHit): ToolGesture | null {
  if (hit.selectLocked) { ctx.hint("锁定了选择，选不了"); return null; }
  const keep = at.mods.shift || at.mods.ctrl, g = ctx.layer!, linked = at.clicks >= 3;
  const first = keep ? (alreadySelected(ctx, hit) ? [] : clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "toggle")) : clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "replace");
  if (!linked && hit.domain === "edge") {   // 双击边 = 选环（user 11-30「边双击选环」），同 Alt 点；按着 Shift / Ctrl = 翻那一圈（同 Shift Alt 点）
    const r = loopCalls(ctx, at, hit, keep ? "toggle" : "replace", false);
    if (typeof r === "string") { ctx.hint(r); return null; }
    ctx.hint(r.label);
    return { label: r.label, frame: () => r.calls };
  }
  const grow: Call = linked ? { name: "mesh.selectLinked", args: { guid: g, [hit.domain]: hit.row } } : { name: "mesh.selectAround", args: { guid: g, [hit.domain]: hit.row } };
  const label = linked ? "选连着的一整块" : hit.domain === "point" ? "选它和相邻的点" : "选这一片（到 sharp 边为止）";
  ctx.hint(label);
  return { label, frame: () => [...first, grow] };
}

/** 按在图元 / 部件上：点 = 点选（选区那一档照旧）；拖 = 框选 / 套索（user 11-30「选变换是框」：「选」里按在图元上拖也是框）。
 *  点中已经选着的、不按修饰键 = 选区不变（user 11-30 定）。点和拖由输入抽象层分（at.motion；UX 表第 2 件）。胶囊同日先改双击、又改到右键（见 context）。 */
function clickOrBox(ctx: ToolCtx, at: PointerSample, hit: PickHit): ToolGesture | null {
  if (at.motion === "drag") return areaSelectGesture(ctx, at);
  const multi = multiSelectNow(deviceOf(at.device), String(ctx.config.options.mode));
  const plain = !at.mods.shift && !at.mods.ctrl && !at.mods.alt;
  const onSel = plain && !hit.selectLocked && alreadySelected(ctx, hit);
  const path = at.mods.ctrl && !at.mods.shift && !at.mods.alt && own(ctx, hit) ? pathCalls(ctx, hit) : null;   // Ctrl+点 = 最短路径（Blender 的发起键）
  const click = onSel ? [] : path ?? clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, multi || at.mods.shift || at.mods.ctrl ? "toggle" : "replace");
  return { label: path ? "最短路径" : "选", frame: () => (click.length ? click : null) };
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
  const sc = ctx.scene!, lp = ctx.layerPath;
  if (own(ctx, hit)) return (hit.domain === "point" ? ctx.selection.point : hit.domain === "edge" ? ctx.selection.edge : ctx.selection.face).includes(hit.row);
  if (hit.path.length > lp.length && lp.every((x, i) => hit.path[i] === x)) { const part = hit.path.slice(0, lp.length + 1); return sc.selected.some((p) => p.length === part.length && p.every((x, i) => x === part[i])); }
  return false;
}
const own = (ctx: ToolCtx, hit: PickHit): boolean => { const sc = ctx.scene!; return ctx.layer !== null && hit.asset === ctx.layer && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]); };
/** 右键按点在哪分（UX 表第 4 件；手势基座讨论第三节「倾向」，unselected 那一行 user 11-30 定「甲」，empty 选区不动是 AI 定的）：
 *  selection  = 点在选着的东西上：对选区；胶囊、「…」里对点中的那一个的几条拿它当起点。
 *  unselected = 点在没选着的图元 / 部件上：先只选它（一步，能撤销），然后同 selection。
 *  empty      = 点在空处：对这一层；胶囊只剩 − … +（要点中一个图元才有意思的几颗不出），「…」里只有对整份的几条。
 *  加东西、粘贴（讨论里写在 empty 那一行）新程序里还没有命令，等命令上架（UX 表第 5 件）。 */
const CONTEXT_BY_WHERE: Record<ContextWhere, (ctx: ToolCtx, at: PointerSample, hit: PickHit | null) => ContextPopup> = {
  selection: (ctx, at, hit) => onElement(ctx, at, hit, "selection", []),
  unselected: (ctx, at, hit) => onElement(ctx, at, hit, "unselected", clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, hit, "replace")),
  empty: (ctx, at) => ({ where: "empty", capsule: capsuleItems(ctx, at, null), more: selectMenu(ctx, null), menu: [] }),
};
/** 点在东西上（选着的 / 没选着的）：点中的是这一层自己的图元 = 胶囊和「…」里对它的那几条都出；是部件 = 同空处的那几颗（部件上没有一圈、一环可选）。 */
function onElement(ctx: ToolCtx, at: PointerSample, hit: PickHit | null, where: ContextWhere, first: readonly Call[]): ContextPopup {
  const mine = hit && own(ctx, hit) ? hit : null;
  return { where, first, capsule: capsuleItems(ctx, at, mine), more: selectMenu(ctx, mine), menu: [] };
}
/** 选择胶囊（user 11-30「- connected loop ring +」「扩一圈、缩一圈 就用+-」「胶囊最左边最右边是-+」）：
 *  缩一圈（钉在头）、连着的一整块、一圈、一环、扩一圈（钉在尾）；「…」是胶囊自带的，不在这里。每一颗的调用在点它的那一刻才算。
 *  hit = 点中的这一层自己的图元；没有 = 要点中一个图元的那三颗不出。一环对面不起作用（命令那一头照 Blender 不管面）= 点在面上时灰着。 */
function capsuleItems(ctx: ToolCtx, at: PointerSample, hit: PickHit | null): SelectionWindowItem[] {
  const g = ctx.layer!, none = (): readonly Call[] => [];
  const less: SelectionWindowItem = { id: "less", label: "缩一圈", icon: "minus", hint: "Ctrl −", pin: "start", calls: () => [{ name: "mesh.selectLess", args: { guid: g } }] };
  const more: SelectionWindowItem = { id: "more", label: "扩一圈", icon: "new", hint: "Ctrl +", pin: "end", calls: () => [{ name: "mesh.selectMore", args: { guid: g } }] };
  if (!hit) return [less, more];
  const loop = loopCalls(ctx, at, hit, "replace", false), ring = loopCalls(ctx, at, hit, "replace", true);
  return [
    less,
    { id: "linked", label: "连着的一整块", icon: "select-linked", hint: "L", calls: () => [{ name: "mesh.selectLinked", args: { guid: g, [hit.domain]: hit.row } }] },
    { id: "loop", label: "一圈", icon: "select-loop", hint: "Alt 点", disabled: typeof loop === "string", calls: typeof loop === "string" ? none : () => loop.calls },
    { id: "ring", label: "一环", icon: "select-ring", hint: "Ctrl Alt 点", disabled: typeof ring === "string" || hit.domain === "face", calls: typeof ring === "string" ? none : () => ring.calls },
    more,
  ];
}
/** 胶囊「…」里的选择那一类：点在图元上时先是对它的几条，再是对整份的。 */
function selectMenu(ctx: ToolCtx, hit: PickHit | null): SelectionWindowItem[] {
  const { reader, sceneGuid } = ctx, g = ctx.layer!;
  const seed = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;   // seed 在点的那一刻定（每点一次换一个；只取种子，照 exact-math/random.ts 头注释用 crypto）
  const out: SelectionWindowItem[] = [];
  if (hit) {
    const d = hit.domain;
    out.push(
      { id: "drop", label: "取消这一个", hint: "Shift 点", calls: () => clickCalls(reader, sceneGuid, ctx.layerPath, hit, "toggle") },
      { id: "similar", label: `选相似的${DOM_LABEL[d]}`, hint: "Shift G", children: SIMILAR_MENU[d].map((m) => ({ id: `similar:${m.type}`, label: m.label, calls: () => [similarCall(g, m.type)] })) },
      { id: "nth", label: "隔一个取消（从这一个起）", calls: () => [{ name: "mesh.selectNth", args: { guid: g, [d]: hit.row } }] },
    );
  }
  out.push(
    { id: "all", label: "全选", hint: "A", action: "select.all" },
    { id: "none", label: "全不选", hint: "Alt A", action: "select.none" },
    { id: "invert", label: "反选", hint: "Ctrl I", action: "select.invert" },
    { id: "sharp", label: "尖锐边（30°）", calls: () => [{ name: "mesh.selectSharpEdges", args: { guid: g } }] },
    { id: "nonManifold", label: "非流形", hint: "Ctrl Shift Alt M", calls: () => [{ name: "mesh.selectNonManifold", args: { guid: g } }] },
    { id: "mirror", label: "镜像（X）", hint: "Ctrl Shift M", calls: () => [{ name: "mesh.selectMirror", args: { guid: g } }] },
    { id: "random", label: "随机选一半", children: (["point", "edge", "face"] as const).map((k) => ({ id: `random:${k}`, label: DOM_LABEL[k], calls: () => [{ name: "mesh.selectRandom", args: { guid: g, kind: k, seed: seed() } }] })) },
  );
  return out;
}
/** 会选的工具按下的那一刻先问（立场表 selectsFirst，键鼠「先选、再快捷键、再拖」）：该交给「选」= 交回「选」的这一下（标 selecting，底座不按手柄那一套解释点一下）；
 *  「选」起不了 = null；不归「选」= undefined（工具照自己的做）。notGrabbable = 按下处没有这把工具抓得到的东西。 */
export function selectFirstGesture(ctx: ToolCtx, at: PointerSample, notGrabbable: boolean): ToolGesture | null | undefined {
  if (ctx.grip) return undefined;
  const multi = at.clicks >= 2 && at.motion === "tap";   // 双击、三击（点，不是第二下按下去拖）一律交给「选」（user 11-30：各种工具选择的时候都有）
  if (!multi && !selectsFirst(deviceOf(at.device), notGrabbable, at.mods)) return undefined;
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
  const parts = mode === "replace" ? clickCalls(ctx.reader, ctx.sceneGuid, ctx.layerPath, null, "replace").filter((c) => c.name === "asset.setPropertyValues") : [];
  const what = hit.domain === "face" ? "面环" : ring ? "边圈" : "边环";
  return { label: `选${what}`, calls: [...parts, { name: "mesh.selectLoop", args: args as Call["args"] }] };
}
