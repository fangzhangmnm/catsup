// src/user-space/tools/select-extra.ts —— 选相似的菜单表：每种图元能比的、叫什么、跑哪条命令（Shift+G 用）。
// created 2026-11-30 by Claude Opus 5.5（命令 = select-commands 分支合进来的，参数见 api/commands.md）。入口 = Shift+G 和右键菜单（default-selection.ts defaultSelectionContext）。
// 这里只认命令的名字和参数，不 import 自由建模（模块的边，同 default-selection.ts）。名字照 Blender 的菜单，中文是这边先起的说法。
import { uiText } from "../../controller/ui-language.ts";
import type { ApiCall } from "../../systems/api/index.ts";

type Dom = "point" | "edge" | "face";
/** 选相似：每种图元能比的（type = 命令那一头的名字）。 */
export const SIMILAR_MENU: Readonly<Record<Dom, readonly { readonly type: string; readonly label: string }[]>> = {
  point: [{ type: "point_normal", label: "法线" }, { type: "point_faces", label: "挨着的面数" }, { type: "point_edges", label: "连着的边数" }],
  edge: [{ type: "edge_length", label: "长度" }, { type: "edge_direction", label: "方向" }, { type: "edge_faces", label: "挨着的面数" }, { type: "edge_face_angle", label: "两面夹角" }, { type: "edge_seam", label: "接缝" }, { type: "edge_sharp", label: "棱" }],
  face: [{ type: "face_area", label: "面积" }, { type: "face_sides", label: "边数" }, { type: "face_perimeter", label: "周长" }, { type: "face_normal", label: "法线" }, { type: "face_coplanar", label: "共面" }],
};
export const DOM_LABEL: Readonly<Record<Dom, string>> = { point: uiText("点", "Vertex"), edge: uiText("边", "Edge"), face: uiText("面", "Face") };
export const similarCall = (guid: string, type: string): ApiCall => ({ name: "mesh.select_similar", args: { asset: guid, type } });
