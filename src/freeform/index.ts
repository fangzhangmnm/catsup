// src/freeform/index.ts —— 自由建模这个模块对外的全部：一样东西 FREEFORM = { registration, tools }（大刀第四十七刀「几何引擎收窄·下」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
//   · registration：一张普通的注册单，交给 createDocument——只有这个模块自己的东西：命令。
// 上岸表第 99 件（edited 2026-11-29 by Claude Fable 5.2）：注册单上的「内置列」拿掉了；真相六列是什么、在不在，归元婴里的几何类型（src/document-model/geometry-type）。
//   · tools：交给工具的底座。
//   · contextMenu：右键弹出下半截（上下文菜单）里自由建模挂的命令（UX 表第 5 件，2026-11-30 Claude Opus 5.5）；boot 拼在工具交的那一份后面；shelf = 这几项的上架登记（scripts/gen-command-shelf.mts 读）。
// 上岸表第 96 件（edited 2026-11-29 by Claude Fable 5.2）：注册单上建派生数据的钩子拿掉了。三角形的缓存、吸附对象、交给显示的三角形和线是派生数据，
//   不经注册单，谁要谁问文档拿（src/derived-data/of-document.ts）；不登记这张注册单的文档里，网格照样画得出、吸得到、点得中。
// 全仓只有 boot（和测试的夹具、开发页）import 这里。
import type { NewChildType } from "../user-space/tools/hierarchy-items.ts";
import type { AssetWriter } from "../document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../document-model/command-registry/index.ts";
import type { ToolClass } from "../user-space/tools/tool.ts";
import { FREEFORM_API_MODULE, FREEFORM_REGISTRATION, freeformRegistration, type ClipSource } from "./commands.ts";
import type { ApiModule } from "../systems/api/index.ts";
import type { Rule } from "../document-model/asset-workpiece/index.ts";
import { FREEFORM_TRANSFORM_ELEMENTS } from "./tools/transform-elements.ts";
import type { TransformElements } from "../user-space/tools/transform-elements.ts";
import { freeformFaceRegion } from "./tools/face-region.ts";
import type { FaceRegion } from "../user-space/tools/face-region.ts";
import { DISSOLVE_ERASE_TOOL, ERASE_TOOL } from "./tools/erase.ts";
import { SOFT_ERASE_TOOL } from "./tools/soft-erase.ts";
import { BEVEL_TOOL } from "./tools/bevel.ts";
import { POLY_BUILD_TOOL } from "./tools/poly-build.ts";
import { TARGET_WELD_TOOL } from "./tools/target-weld.ts";
import { BRIDGE_TOOL } from "./tools/bridge.ts";
import { CREATE_TOOL } from "./tools/create.ts";
import { INSET_TOOL } from "./tools/inset.ts";
import { EXTRUDE_TOOL } from "./tools/extrude.ts";
import { SHRINK_FATTEN_TOOL } from "./tools/shrink-fatten.ts";
import { KNIFE_TOOL, LOOP_CUT_TOOL } from "./tools/knife.ts";
import { freeformContextMenu, freeformKeyItems, FREEFORM_MENU_SHELF } from "./tools/context-menu.ts";
import type { ShelfEntry } from "../user-space/command-shelf.ts";

// 注册单的形状照 document 的注册单写（新的线里别处不许 import src/document-model/document，类型也不许）。
export interface FreeformRegistration {
  readonly name: string;
  commands(reg: CommandRegistry<AssetWriter>): void;
  /** 交回空的：网格的规矩（真相六列、圈、角的边、边）归元婴里的几何类型，落定前它查（上岸表第 99 件）；自由建模自己没有规矩。 */
  rules(): readonly Rule[];
}

export const FREEFORM: { readonly registration: FreeformRegistration; /** 同一张注册单，带上「挪点时夹在哪几个坐标面上」从哪来（2026-12-08；总接线递修改器系统的 modifierClipPlanes，自由建模不认识它）。 */ readonly registrationWith: (clip: ClipSource) => FreeformRegistration; /** 这一家的命令在 API 里的登记（模块 mesh，adapter 这一层；部件引擎工单第 2 刀）。 */ readonly api: typeof FREEFORM_API_MODULE; readonly tools: readonly ToolClass[]; /** 交给变换这一族工具（用户态的 src/user-space/tools/transform.ts）的那一半：选着的点、边、面带着哪些点动、法向、软选择、沿边滑（部件引擎工单第 6 刀）。 */ readonly transformElements: TransformElements; /** 从一张面出发的一片面（绘制工单第 65 刀：油漆桶的「范围」）。 */ readonly faceRegion: FaceRegion; readonly contextMenu: typeof freeformContextMenu; readonly keyItems: typeof freeformKeyItems; readonly shelf: readonly ShelfEntry[]; /** 右键「新建子物体 ›」里这一家交的那一种（部件引擎工单第 7 刀）：新建一个空的网格。 */ readonly newChild: NewChildType } = Object.freeze({
  registration: Object.freeze({
    name: FREEFORM_REGISTRATION.name,
    commands: FREEFORM_REGISTRATION.commands,
    rules: () => [],
  }),
  registrationWith: (clip: ClipSource): FreeformRegistration => { const r = freeformRegistration(clip); return Object.freeze({ name: r.name, commands: r.commands, rules: () => [] }); },
  api: FREEFORM_API_MODULE,
  transformElements: FREEFORM_TRANSFORM_ELEMENTS,
  faceRegion: freeformFaceRegion,
  tools: Object.freeze([BEVEL_TOOL, POLY_BUILD_TOOL, TARGET_WELD_TOOL, BRIDGE_TOOL, ERASE_TOOL, DISSOLVE_ERASE_TOOL, SOFT_ERASE_TOOL, CREATE_TOOL, INSET_TOOL, EXTRUDE_TOOL, SHRINK_FATTEN_TOOL, KNIFE_TOOL, LOOP_CUT_TOOL] as ToolClass[]),
  contextMenu: freeformContextMenu,
  keyItems: freeformKeyItems,
  newChild: Object.freeze({ geometryType: "mesh", label: "网格", icon: "kind-mesh" }),
  shelf: FREEFORM_MENU_SHELF,
});
