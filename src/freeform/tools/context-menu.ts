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
// 选区在点的那一刻从文档现读（胶囊里扩一圈、缩一圈点完弹出不关，弹出那一刻的选区会旧）。
// 选区 → 点 / 边：点 = 选着的点 + 选着的边的两头 + 选着的面的一圈点（同移动，layer-points.ts pointsOf）；边 = 选着的边 + 选着的面的一圈边。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Call } from "../../document-model/undo/index.ts";
import type { ContextTarget, PointerSample, SelectionWindowItem, ToolCtx } from "../../user-space/tools/tool.ts";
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
}

/** 合并那一组（Blender 的 Merge 菜单 M）。 */
const MERGE: readonly MenuDef[] = [
  { id: "merge:center", label: "到中心", command: "mesh.mergePoints", calls: (g, ctx, s) => [{ name: "mesh.mergePoints", args: { guid: g, points: pointsOf(ctx, g, s), target: "center" } }] },
  { id: "merge:here", label: "到点中的这一个", command: "mesh.mergePoints", needsPointHit: true,
    calls: (g, ctx, s, h) => [{ name: "mesh.mergePoints", args: { guid: g, points: [h!, ...pointsOf(ctx, g, s).filter((p) => p !== h)], target: "first" } }] },
  { id: "merge:collapse", label: "塌缩", command: "mesh.collapseEdges", calls: (g, ctx, s) => [{ name: "mesh.collapseEdges", args: { guid: g, edges: edgesOf(ctx, g, s) } }] },
  { id: "merge:distance", label: "按距离", command: "mesh.mergeByDistance", calls: (g, ctx, s) => [{ name: "mesh.mergeByDistance", args: { guid: g, points: pointsOf(ctx, g, s) } }] },
  { id: "merge:distanceUnselected", label: "按距离（也并到没选中的点上）", command: "mesh.mergeByDistance", calls: (g, ctx, s) => [{ name: "mesh.mergeByDistance", args: { guid: g, points: pointsOf(ctx, g, s), unselected: true } }] },
];
const GROUP = { id: "merge", label: "合并" };

/** 交给上架清单的（菜单就是照这张表生成的）。 */
export const FREEFORM_MENU_SHELF: readonly ShelfEntry[] = MERGE.map((m) => ({ command: m.command, surface: "右键菜单", path: `右键点在这一层的点、边、面上 › ${GROUP.label} › ${m.label}`, file: "src/freeform/tools/context-menu.ts" }));

/** 快捷工具那一节：动作名和键表里键盘起手的那一条相同（src/controller/keymap.ts FREEFORM 层），hint = 键表里那个键（keyTextOf，不手抄）。 */
const SHORTCUT_TOOLS: readonly SelectionWindowItem[] = [
  { id: "move", label: "移动", hint: keyTextOf("modal:move"), action: "modal:move" },
  { id: "rotate", label: "旋转", hint: keyTextOf("modal:rotate"), action: "modal:rotate" },
  { id: "scale", label: "缩放", hint: keyTextOf("modal:scale"), action: "modal:scale" },
  { id: "extrude", label: "挤出", hint: keyTextOf("modal:pp"), action: "modal:pp" },
  { id: "inset", label: "插入", hint: keyTextOf("modal:offset"), action: "modal:offset" },
  { id: "bevel", label: "倒角", hint: keyTextOf("modal:offset:bevel"), action: "modal:offset:bevel" },
  { id: "shrink", label: "沿法线", hint: keyTextOf("modal:shrink"), action: "modal:shrink" },
  { id: "knife", label: "切割", hint: keyTextOf("modal:knife"), action: "modal:knife" },
  { id: "loopCut", label: "环切", hint: keyTextOf("modal:loopCut"), action: "modal:loopCut" },
];
/** 即时命令那一节里合并之前的几行（动作名进交互内核的同一个门 actions.ts）。 */
const INSTANT: readonly SelectionWindowItem[] = [
  { id: "makeFace", label: "造面", hint: keyTextOf("mesh.makeFace"), action: "mesh.makeFace" },
  { id: "delete", label: "删除", hint: keyTextOf("delete"), action: "delete" },
  { id: "dissolve", label: "溶解", action: "dissolve" },
];

/** 这一层是自由建模的几何、右键点在这一层自己的点、边、面上：下面的上下文菜单里加的那几行。别的情况 = 空。 */
export function freeformContextMenu(ctx: ToolCtx, at: PointerSample, on: ContextTarget): SelectionWindowItem[] {
  if (on !== "element") return [];
  const G = layerGeom(ctx);
  if (!G) return [];
  const g = G.layer, sc = ctx.scene!;
  const hit = ctx.pick(at);
  const hitPoint = hit && hit.domain === "point" && hit.asset === g && hit.path.length === ctx.layerPath.length && hit.path.every((x, i) => x === ctx.layerPath[i]) ? hit.row : null;
  const live = (): Sel => ({ point: selectedElements(ctx.reader, g, "point"), edge: selectedElements(ctx.reader, g, "edge"), face: selectedElements(ctx.reader, g, "face") });
  const children = MERGE.filter((m) => !m.needsPointHit || hitPoint !== null).map((m): SelectionWindowItem => ({ id: m.id, label: m.label, calls: () => m.calls(g, ctx, live(), hitPoint) }));
  return [
    ...SHORTCUT_TOOLS.map((t, i) => (i === 0 ? { ...t, sectionBefore: "快捷工具" } : t)),
    ...INSTANT.map((t, i) => (i === 0 ? { ...t, sectionBefore: "即时命令" } : t)),
    { ...GROUP, children },
  ];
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
