// src/freeform/index.ts —— 自由建模这个模块对外的全部：一样东西 FREEFORM = { registration, tools }（大刀第四十七刀「几何引擎收窄·下」，施工单 ai-docs/20261121-big-knife-workorder.md 那一节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。形状统筹 20:4x 定的（第二次；元婴补了两处，0890fd1b）：
//   · registration：一张普通的注册单，交给 createDocument——命令 + derived 钩子里登记读的那一份索引（名单上 MeshRead；第六十一刀丙之前是切好的网格）、能吸的样子（名单上 SnapShape），
//     交回两个照名字拿的东西："ShapeDisplay"（显示那一层用，形状 = scene-source.ts 的 ShapeDisplay）、"SnapShapes"（吸附用，形状 = src/snap/cache.ts 的 SnapShapes）。
//   · tools：交给工具的底座（这一刀第 ④ 步搬进来之前是空的）。
// 全仓只有 boot（和测试的夹具、开发页）import 这里；显示那一层、吸附不 import 模块，照名字从 document.derived.get 拿，类型在用的人那一头。
import type { AssetReader, AssetWriter } from "../../lib/asset-workpiece/index.ts";
import type { CommandRegistry } from "../../lib/command-registry/index.ts";
import type { Tool } from "../tools/tool.ts";
import { FREEFORM_REGISTRATION } from "./commands.ts";
import { openMeshReads } from "./mesh-read.ts";
import { ADJACENCY_RULE, ADJACENCY_RUNTIME } from "./adjacency.ts";
import type { RuntimeSpec } from "../../lib/asset-workpiece/index.ts";
import { openShapeDisplay } from "./display.ts";
import { openSnapShapes } from "./snap-shape.ts";
import { MOVE_TOOL, ROTATE_TOOL, SCALE_TOOL } from "./tools/transform.ts";
import { ERASE_TOOL } from "./tools/erase.ts";
import { CREATE_TOOL } from "./tools/create.ts";

// 注册单的形状照 document 的注册单写（新的线里别处不许 import lib/document，类型也不许）：命令 + derived 钩子（钩子拿到的 src 有 reader 和 addPerAsset）。
type AddPerAsset = Parameters<typeof openMeshReads>[0]["addPerAsset"];
export interface FreeformRegistration {
  readonly name: string;
  /** 第 62 刀：运行时的列（网格体的三圈；不进文件，打开时从真相建）。按类型。 */
  readonly runtime: Readonly<Record<string, RuntimeSpec>>;
  commands(reg: CommandRegistry<AssetWriter>): void;
  rules(): readonly (typeof ADJACENCY_RULE)[];
  derived(src: { readonly reader: AssetReader; readonly addPerAsset: AddPerAsset }): { readonly ShapeDisplay: ReturnType<typeof openShapeDisplay>; readonly SnapShapes: ReturnType<typeof openSnapShapes> };
}

export const FREEFORM: { readonly registration: FreeformRegistration; readonly tools: readonly Tool[] } = Object.freeze({
  registration: Object.freeze({
    name: FREEFORM_REGISTRATION.name,
    runtime: Object.freeze({ definitions: ADJACENCY_RUNTIME }),
    commands: FREEFORM_REGISTRATION.commands,
    rules: () => [ADJACENCY_RULE],
    derived(src: { readonly reader: AssetReader; readonly addPerAsset: AddPerAsset }) {
      const reads = openMeshReads(src);   // 第六十一刀丙：名单上的 MeshRead，读的人共用（写的一侧不用：障碍①，等 user 定）
      return { ShapeDisplay: openShapeDisplay(src.reader, reads), SnapShapes: openSnapShapes(src, reads) };
    },
  }),
  tools: Object.freeze([MOVE_TOOL, ROTATE_TOOL, SCALE_TOOL, ERASE_TOOL, CREATE_TOOL] as Tool[]),
});
