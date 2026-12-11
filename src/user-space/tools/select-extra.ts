// src/user-space/tools/select-extra.ts —— 选相似的菜单表：每种图元能比的、叫什么、跑哪条命令（Shift+G 用）。
// created 2026-11-30 by Claude Opus 5.5（命令 = select-commands 分支合进来的，参数见 api/commands.md）。入口 = Shift+G 和右键菜单（default-selection.ts defaultSelectionContext）。
// 这里只认命令的名字和参数，不 import 自由建模（模块的边，同 default-selection.ts）。名字照 Blender 的菜单，中文是这边先起的说法。
import type { Call } from "../../document-model/undo/index.ts";

type Dom = "point" | "edge" | "face";
/** 选相似：每种图元能比的（type = 命令那一头的名字）。 */
export const SIMILAR_MENU: Readonly<Record<Dom, readonly { readonly type: string; readonly label: string }[]>> = {
  point: [{ type: "pointNormal", label: "法线" }, { type: "pointFaces", label: "挨着的面数" }, { type: "pointEdges", label: "连着的边数" }],
  edge: [{ type: "edgeLength", label: "长度" }, { type: "edgeDirection", label: "方向" }, { type: "edgeFaces", label: "挨着的面数" }, { type: "edgeFaceAngle", label: "两面夹角" }, { type: "edgeSeam", label: "接缝" }, { type: "edgeSharp", label: "棱" }],
  face: [{ type: "faceArea", label: "面积" }, { type: "faceSides", label: "边数" }, { type: "facePerimeter", label: "周长" }, { type: "faceNormal", label: "法线" }, { type: "faceCoplanar", label: "共面" }],
};
export const DOM_LABEL: Readonly<Record<Dom, string>> = { point: "点", edge: "边", face: "面" };
export const similarCall = (guid: string, type: string): Call => ({ name: "mesh.select_similar", args: { asset: guid, type } });
