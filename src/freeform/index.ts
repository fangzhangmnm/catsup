// src/freeform/index.ts —— 自由建模这个模块对外的全部：一样东西 FREEFORM = { registration, tools }（大刀第四十七刀「几何引擎收窄·下」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
//   · registration：一张普通的注册单，交给 createDocument——只有这个模块自己的东西：命令（和内置列，见下）。
//   · tools：交给工具的底座。
// 上岸表第 96 件（edited 2026-11-29 by Claude Fable 5.2）：注册单上建派生数据的钩子拿掉了。三角形的缓存、吸附对象、交给显示的三角形和线是派生数据，
//   不经注册单，谁要谁问文档拿（src/derived-data/of-document.ts）；不登记这张注册单的文档里，网格照样画得出、吸得到、点得中。
// 全仓只有 boot（和测试的夹具、开发页）import 这里。
import type { AssetWriter } from "../document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../document-model/command-registry/index.ts";
import type { Tool } from "../interface/tools/tool.ts";
import { FREEFORM_REGISTRATION } from "./commands.ts";
import { STRUCTURE } from "./kernel/edit-mesh-on-asset.ts";
import type { Rule } from "../document-model/asset-workpiece/index.ts";
import { MOVE_TOOL, ROTATE_TOOL, SCALE_TOOL } from "./tools/transform.ts";
import { ERASE_TOOL } from "./tools/erase.ts";
import { CREATE_TOOL } from "./tools/create.ts";
import { INSET_TOOL } from "./tools/inset.ts";
import { EXTRUDE_TOOL } from "./tools/extrude.ts";
import { KNIFE_TOOL } from "./tools/knife.ts";

// 注册单的形状照 document 的注册单写（新的线里别处不许 import src/document-model/document，类型也不许）。
export interface FreeformRegistration {
  readonly name: string;
  /** 内置列（2026-11-28）：真相六列（上岸表第 95 件加了 corner.edge），按类型。工件照它拒删。 */
  readonly builtinColumns: Readonly<Record<string, readonly string[]>>;
  commands(reg: CommandRegistry<AssetWriter>): void;
  /** 第 64 刀：几何规矩不拦落定（user 1.920），交回空的；网格认不认得出由 lib/mesh 的 readMesh 说，开发时乱走对账。 */
  rules(): readonly Rule[];
}

export const FREEFORM: { readonly registration: FreeformRegistration; readonly tools: readonly Tool[] } = Object.freeze({
  registration: Object.freeze({
    name: FREEFORM_REGISTRATION.name,
    builtinColumns: Object.freeze({ definitions: Object.freeze(Object.entries(STRUCTURE).flatMap(([d, cs]) => cs.map((c) => `${d}.${c}`))) }),
    commands: FREEFORM_REGISTRATION.commands,
    rules: () => [],
  }),
  tools: Object.freeze([MOVE_TOOL, ROTATE_TOOL, SCALE_TOOL, ERASE_TOOL, CREATE_TOOL, INSET_TOOL, EXTRUDE_TOOL, KNIFE_TOOL] as Tool[]),
});
