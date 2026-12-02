// src/freeform/tools/context-menu.ts —— 自由建模在右键弹出下半截（上下文菜单）里挂的命令（UX 表第 5 件，含原上岸表第 119 件）。
// created 2026-11-30 by Claude Opus 5.5。
// UX 表第 42 件（2026-12-02，Claude Opus 5.5）：右键菜单照点中的是什么分三份（ContextTarget），这里只交「这一层自己的点、边、面」那一份；
//   孩子、空处那两份不分引擎，在 src/user-space/tools/context-menu.ts。user 11-30「右键=快捷工具+即时命令」：这一份分两节——
//   快捷工具（和键表里键盘起手的同一个动作名 modal:…，进来照那个工具类型的快捷工具的变体办：移动这一类马上起手，刀、环切等下一下按下）；
//   即时命令（造面、删除、溶解，和下面的合并一组）。
// 先挂白模要用的合并那一组（UX 表第 5 件：「白模要用的至少是合并点」）：合并 › 到中心 / 到点中的这一个 / 塌缩 / 按距离 / 按距离（也并到没选中的点上）。
//   有限溶解、溶解退化的、删松散的、只删不清还没上架（user 11-30「先默认所有命令全部下架」「一个一个上」）。
//   Blender 的「到第一个 / 到最后一个」没上架：那两样按选的先后，我们的选区不记先后，交给命令的就只是行号的先后，名字会骗人。
//   改成「到点中的这一个」：右键点在一个点上时，合到那个点的位置（命令的 target "first"，点中的那一个排在最前面）。
// 菜单的每一项照 FREEFORM_MENU_SHELF 生成，同一张表交给上架清单（scripts/gen-command-shelf.mts），界面和清单不会对不上。
// 选区在点的那一刻从文档现读（扩一圈、缩一圈点完弹出不关，弹出那一刻的选区会旧）。
// 2026-12-02（胶囊退役，Claude Opus 5.5；user「不分哪一种」「点线面编辑合租」）：不再分「快捷工具 / 即时命令」两节，只交项；排在编辑那一栏的哪一格、
//   什么选区下推荐，照 id 查中心表 src/user-space/tools/context-menu.ts。删除不分引擎，挪到那边。「沿法线」改名「膨胀/收缩」（user 12-02；Blender 叫 Shrink/Fatten）。
// 选区 → 点 / 边：点 = 选着的点 + 选着的边的两头 + 选着的面的一圈点（同移动，layer-points.ts pointsOf）；边 = 选着的边 + 选着的面的一圈边。
// 2026-12-02（Claude Opus 5.5，user「合并相关的快捷键好像没做，然后选两个点切线的快捷键和选项也没做」）：
//   ① M = 光标处弹合并那一组（Blender M），J = 连线（键和 Blender 的 J 一样，连法只对齐了一部分，见 ②），键在 src/controller/keymap.ts 自由建模层；键表认出的动作经交互内核问 freeformKeyItems 要项。
//   ② 即时命令那一节加「连线」：每张面上选着的点照圈上的先后，相邻的两个之间切一刀，最后一个连回第一个；圈上挨着的、已经有边的不连。
//      和 Blender 对过源码（2026-12-02，editmesh_tools.cc edbm_vert_connect_path_exec、bmo_connect.cc bm_face_connect_verts）：
//      · 选着两个点、在同一张面上 = 和 Blender J 一样（J 这时调 connect_verts）。
//      · 选着两个点、不在同一张面上：Blender J 调 connect_vert_pair 跨面切一条路；这里没做，提示行说没有两个在同一张面上。
//      · 选着三个以上：Blender J 照选的先后连成一条路（选区里没有先后 = 报错不做）；我们的选区不记先后，做不了。
//        这里用的是 Blender 另一个命令 Connect Vertex Pairs（bmo_connect_verts）的连法，细节没对齐两处：
//        Blender 一串连着选上的点只拿两头（中间的跳过），这里中间的也算；Blender 在凹的面上查切线合不合法（BM_face_splits_check_legal），这里不查。
//      落到 mesh.knife（刀网的刀点都在老点上，刀线说它在哪张面里），不加新命令。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Call } from "../../document-model/undo/index.ts";
import type { ContextTarget, LastStepEdit, PointerSample, SelectionWindowItem, ToolCtx } from "../../user-space/tools/tool.ts";
import type { OptionDef } from "../../controller/tool-options.ts";
import type { ShelfEntry } from "../../user-space/command-shelf.ts";
import { keyTextOf } from "../../controller/keymap.ts";
import { selectedElements } from "../../../lib/editor-scene/index.ts";
import { meshViewOf } from "../kernel/edit-mesh-on-asset.ts";
import { layerGeom, pointsOf } from "./layer-points.ts";

type Sel = { point: number[]; edge: number[]; face: number[] };
interface MenuDef {
  readonly id: string;
  readonly label: string;
  readonly command: string;
  /** 点中的是这一层自己的点才出。 */
  readonly needsPointHit?: true;
  calls(g: Guid, ctx: ToolCtx, sel: Sel, hitPoint: number | null): readonly Call[];
  /** 马后炮（UX 表第 43 件，2026-12-02）：照刚跑过的那串调用交能回头改的参数；没有 = 不出。 */
  edit?(g: Guid, ran: readonly Call[]): LastStepEdit | null;
}
/** 按距离合并的马后炮：距离（Blender Merge by Distance 的 Merge Distance）、也并到没选中的点上（Unselected）。点 = 跑的时候那一组，不变。 */
const mergeDistanceEdit = (g: Guid, ran: readonly Call[]): LastStepEdit | null => {
  const a = ran.find((c) => c.name === "mesh.mergeByDistance")?.args as { points: readonly number[]; distance?: number; unselected?: boolean } | undefined;
  if (!a) return null;
  const S = "session" as const;
  const fields: { key: string; def: OptionDef }[] = [
    { key: "distance", def: { kind: "number", label: "距离", def: MERGE_DISTANCE, min: 0, max: 10000, step: 0.0001, quantity: { q: "length" }, scope: S, onBar: true } },
    { key: "unselected", def: { kind: "bool", label: "也并到没选中的点上", def: false, scope: S } },
  ];
  return { title: "按距离合并", fields, values: { distance: a.distance ?? MERGE_DISTANCE, unselected: a.unselected === true },
    changed: (v) => { const d = Number(v.distance); return d >= 0 ? [{ name: "mesh.mergeByDistance", args: { guid: g, points: [...a.points], distance: d, ...(v.unselected === true ? { unselected: true } : {}) } }] : null; } };
};
/** 按距离合并的出厂距离 = 命令的默认（mesh.mergeByDistance：0.0001 m，同 Blender）。 */
const MERGE_DISTANCE = 0.0001;

/** 合并那一组（Blender 的 Merge 菜单 M）。 */
const MERGE: readonly MenuDef[] = [
  { id: "merge:center", label: "到中心", command: "mesh.mergePoints", calls: (g, ctx, s) => [{ name: "mesh.mergePoints", args: { guid: g, points: pointsOf(ctx, g, s), target: "center" } }] },
  { id: "merge:here", label: "到点中的这一个", command: "mesh.mergePoints", needsPointHit: true,
    calls: (g, ctx, s, h) => [{ name: "mesh.mergePoints", args: { guid: g, points: [h!, ...pointsOf(ctx, g, s).filter((p) => p !== h)], target: "first" } }] },
  { id: "merge:collapse", label: "塌缩", command: "mesh.collapseEdges", calls: (g, ctx, s) => [{ name: "mesh.collapseEdges", args: { guid: g, edges: edgesOf(ctx, g, s) } }] },
  { id: "merge:distance", label: "按距离", command: "mesh.mergeByDistance", calls: (g, ctx, s) => [{ name: "mesh.mergeByDistance", args: { guid: g, points: pointsOf(ctx, g, s) } }], edit: mergeDistanceEdit },
  { id: "merge:distanceUnselected", label: "按距离（也并到没选中的点上）", command: "mesh.mergeByDistance", calls: (g, ctx, s) => [{ name: "mesh.mergeByDistance", args: { guid: g, points: pointsOf(ctx, g, s), unselected: true } }], edit: mergeDistanceEdit },
];
const GROUP = { id: "merge", label: "合并", hint: keyTextOf("merge.menu") };
/** 连线（两点同面 = Blender J；三个以上 = Connect Vertex Pairs 的连法，细节没对齐，见文件头 ②）。 */
const CONNECT: MenuDef = { id: "connect", label: "连线", command: "mesh.knife", calls: (g, ctx, s) => connectCalls(ctx, g, s) };

/** 交给上架清单的（菜单就是照这张表生成的）。 */
export const FREEFORM_MENU_SHELF: readonly ShelfEntry[] = [
  { command: CONNECT.command, surface: "右键菜单" as const, path: `右键点在这一层的点、边、面上 › ${CONNECT.label}`, file: "src/freeform/tools/context-menu.ts" },
  ...MERGE.map((m) => ({ command: m.command, surface: "右键菜单" as const, path: `右键点在这一层的点、边、面上 › ${GROUP.label} › ${m.label}`, file: "src/freeform/tools/context-menu.ts" })),
];

/** 快捷工具：动作名和键表里键盘起手的那一条相同（src/controller/keymap.ts FREEFORM 层），hint = 键表里那个键（keyTextOf，不手抄）。 */
const SHORTCUT_TOOLS: readonly SelectionWindowItem[] = [
  { id: "move", label: "移动", hint: keyTextOf("modal:move"), action: "modal:move" },
  { id: "rotate", label: "旋转", hint: keyTextOf("modal:rotate"), action: "modal:rotate" },
  { id: "scale", label: "缩放", hint: keyTextOf("modal:scale"), action: "modal:scale" },
  { id: "extrude", label: "挤出", hint: keyTextOf("modal:pp"), action: "modal:pp" },
  { id: "inset", label: "插入", hint: keyTextOf("modal:offset"), action: "modal:offset" },
  { id: "bevel", label: "倒角", hint: keyTextOf("modal:offset:bevel"), action: "modal:offset:bevel" },
  { id: "shrink", label: "膨胀/收缩", hint: keyTextOf("modal:shrink"), action: "modal:shrink" },
  { id: "knife", label: "切割", hint: keyTextOf("modal:knife"), action: "modal:knife" },
  { id: "loopCut", label: "环切", hint: keyTextOf("modal:loopCut"), action: "modal:loopCut" },
];
/** 即时命令（动作名进交互内核的同一个门 actions.ts）。删除不分引擎，在 src/user-space/tools/context-menu.ts。 */
const INSTANT: readonly SelectionWindowItem[] = [
  { id: "makeFace", label: "造面", hint: keyTextOf("mesh.makeFace"), action: "mesh.makeFace" },
  { id: "dissolve", label: "溶解", action: "dissolve" },
];

/** 这一层是自由建模的几何、右键点在这一层自己的点、边、面上：交的那几项。排在哪一栏、什么选区下推荐，照 id 查中心表（src/user-space/tools/context-menu.ts，2026-12-02）。别的情况 = 空。 */
export function freeformContextMenu(ctx: ToolCtx, at: PointerSample, on: ContextTarget): SelectionWindowItem[] {
  if (on !== "element") return [];
  const G = layerGeom(ctx);
  if (!G) return [];
  return [
    ...SHORTCUT_TOOLS,
    ...INSTANT,
    connectItem(ctx, G.layer),
    { ...GROUP, children: mergeItems(ctx, G.layer, at) },
  ];
}

/** 键表认出的动作里归自由建模的那几个（M = merge.menu → 合并那一组；J = mesh.connect → 连线那一项）：交回的项和右键菜单里的是同一份。
 *  这一层不是自由建模的几何、或者不是这几个动作 = null。 */
export function freeformKeyItems(ctx: ToolCtx, at: PointerSample, action: string): SelectionWindowItem[] | null {
  const G = layerGeom(ctx);
  if (!G) return null;
  if (action === "merge.menu") return mergeItems(ctx, G.layer, at);
  if (action === "mesh.connect") return [connectItem(ctx, G.layer)];
  return null;
}

const liveSel = (ctx: ToolCtx, g: Guid): Sel => ({ point: selectedElements(ctx.reader, g, "point"), edge: selectedElements(ctx.reader, g, "edge"), face: selectedElements(ctx.reader, g, "face") });
/** 合并那一组的项：「到点中的这一个」只在 at 落在这一层的一个点上时出。 */
function mergeItems(ctx: ToolCtx, g: Guid, at: PointerSample): SelectionWindowItem[] {
  const hit = ctx.pick(at);
  const hitPoint = hit && hit.domain === "point" && hit.asset === g && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]) ? hit.row : null;
  return MERGE.filter((m) => !m.needsPointHit || hitPoint !== null).map((m): SelectionWindowItem => {
    let ran: readonly Call[] = [];   // 点的那一刻算出来的调用（马后炮照它起头）
    return { id: m.id, label: m.label, calls: () => (ran = m.calls(g, ctx, liveSel(ctx, g), hitPoint)), ...(m.edit ? { lastStepEdit: () => m.edit!(g, ran) } : {}) };
  });
}
/** 连线那一项：现在的选区连不出一刀 = 灰着。 */
function connectItem(ctx: ToolCtx, g: Guid): SelectionWindowItem {
  const none = connectCalls(ctx, g, liveSel(ctx, g)).length === 0;
  return { id: CONNECT.id, label: CONNECT.label, hint: keyTextOf("mesh.connect"), ...(none ? { disabled: true } : {}), calls: () => CONNECT.calls(g, ctx, liveSel(ctx, g), null) };
}

/** 连线（照 Blender bmo_connect_verts 的大意，没对齐的两处见文件头 ②）：选着的点（同 pointsOf）落在哪几张面上；每张面上选着的点照圈上的先后排，两个 = 连这两个，
 *  三个以上 = 首尾相接两两连；圈上挨着的、已经有边的不连。连不出任何一刀 = 空。 */
function connectCalls(ctx: ToolCtx, g: Guid, sel: Sel): Call[] {
  const view = meshViewOf(ctx.reader, g);
  if (!view) return [];
  const pts = new Set(pointsOf(ctx, g, sel));
  if (pts.size < 2) return [];
  const faces = new Set<number>();
  for (const p of pts) if (view.pointAlive(p)) for (const f of view.facesOfPoint(p)) faces.add(f);
  const verts: { point: number }[] = [], slot = new Map<number, number>(), edges: { a: number; b: number; face: number }[] = [];
  const vertOf = (p: number): number => { let k = slot.get(p); if (k === undefined) { k = verts.length; verts.push({ point: p }); slot.set(p, k); } return k; };
  for (const f of [...faces].sort((a, b) => a - b)) {
    if (!view.faceAlive(f)) continue;
    const ring = view.ringPoints(f), n = ring.length, at = ring.flatMap((p, i) => (pts.has(p) ? [i] : []));
    if (at.length < 2) continue;
    const pairs = at.length === 2 ? [[at[0], at[1]]] : at.map((i, k) => [i, at[(k + 1) % at.length]]);
    for (const [i, j] of pairs) {
      if ((j - i + n) % n === 1 || (i - j + n) % n === 1) continue;   // 圈上挨着 = 已经是这张面的边
      if (view.edgeRowsOfPair(ring[i], ring[j]).length) continue;
      edges.push({ a: vertOf(ring[i]), b: vertOf(ring[j]), face: f });
    }
  }
  return edges.length ? [{ name: "mesh.knife", args: { guid: g, verts, edges } }] : [];
}

/** 选区 → 边的行号（升序、不重）：选着的边 + 选着的面的一圈边。 */
function edgesOf(ctx: ToolCtx, g: Guid, sel: Sel): number[] {
  const out = new Set<number>(sel.edge);
  if (sel.face.length) {
    const view = meshViewOf(ctx.reader, g);
    if (view) for (const f of sel.face) {
      if (!view.faceAlive(f)) continue;
      const ring = view.ringPoints(f);
      for (let i = 0; i < ring.length; i++) for (const e of view.edgeRowsOfPair(ring[i], ring[(i + 1) % ring.length])) out.add(e);
    }
  }
  return [...out].sort((a, b) => a - b);
}
