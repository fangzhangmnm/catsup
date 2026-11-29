// src/freeform/index.ts —— 自由建模这个模块对外的全部：一样东西 FREEFORM = { registration, tools }（大刀第四十七刀「几何引擎收窄·下」，施工单 ai-docs/20261121-big-knife-workorder.md 那一节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。形状统筹 20:4x 定的（第二次；元婴补了两处，0890fd1b）：
//   · registration：一张普通的注册单，交给 createDocument——命令 + derived 钩子里登记能吸的样子（读的那一份索引 MeshRead 第 62 刀退了）（名单上 SnapShape），
//     交回两个照名字拿的东西："ShapeDisplay"（显示那一层用，形状 = scene-source.ts 的 ShapeDisplay）、"SnapShapes"（吸附、拾取用，形状 = src/derived-data/snap-shape 的 SnapShapes）。
//   · tools：交给工具的底座（这一刀第 ④ 步搬进来之前是空的）。
// 全仓只有 boot（和测试的夹具、开发页）import 这里；显示那一层、吸附不 import 模块，照名字从 document.derived.get 拿，类型在用的人那一头。
import type { AssetReader, AssetWriter } from "../document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../document-model/command-registry/index.ts";
import type { Tool } from "../interface/tools/tool.ts";
import { FREEFORM_REGISTRATION } from "./commands.ts";
import { ADJACENCY_DERIVED_EDIT_TIME } from "./adjacency.ts";
import { STRUCTURE } from "./kernel/edit-mesh-on-asset.ts";
import type { DerivedEditTimeSpec, Rule } from "../document-model/asset-workpiece/index.ts";
import { openShapeDisplay } from "./display.ts";
import { openSnapShapes } from "../derived-data/snap-shape/index.ts";
import { MESH_SNAP_SHAPE } from "../derived-data/snap-shape/from-mesh.ts";
import { openDerivedTriMeshes } from "../derived-data/tri-mesh/index.ts";
import { MESH_TRI_MESH } from "../derived-data/tri-mesh/from-mesh.ts";
import { MOVE_TOOL, ROTATE_TOOL, SCALE_TOOL } from "./tools/transform.ts";
import { ERASE_TOOL } from "./tools/erase.ts";
import { CREATE_TOOL } from "./tools/create.ts";
import { INSET_TOOL } from "./tools/inset.ts";
import { EXTRUDE_TOOL } from "./tools/extrude.ts";
import { KNIFE_TOOL } from "./tools/knife.ts";

// 注册单的形状照 document 的注册单写（新的线里别处不许 import src/document-model/document，类型也不许）：命令 + derived 钩子（钩子拿到的 src 有 reader 和 addPerAsset）。
type AddPerAsset = Parameters<typeof openSnapShapes>[0]["addPerAsset"];
/** derived 钩子拿到的 src 里这个模块用的那几样：读的面、照戳留一份、开账、名单（三角形的缓存 src/derived-data/tri-mesh 用后两样；上岸表第 10 件，edited 2026-11-28 by Claude Fable 5.2）。 */
type DerivedSrc = { readonly reader: AssetReader; readonly addPerAsset: AddPerAsset } & Parameters<typeof openDerivedTriMeshes>[0];
export interface FreeformRegistration {
  readonly name: string;
  /** 第 62 刀：derivedEditTime 列（网格体的三圈；不进文件，打开时从真相建）。按类型。 */
  readonly derivedEditTime: Readonly<Record<string, DerivedEditTimeSpec>>;
  /** 内置列（2026-11-28）：真相五列，按类型。工件照它拒删。 */
  readonly builtinColumns: Readonly<Record<string, readonly string[]>>;
  commands(reg: CommandRegistry<AssetWriter>): void;
  /** 第 64 刀：几何规矩不拦落定（user 1.920），交回空的；三圈对不对只在开发时由名单那一行查。 */
  rules(): readonly Rule[];
  derived(src: DerivedSrc): { readonly ShapeDisplay: ReturnType<typeof openShapeDisplay>; readonly SnapShapes: ReturnType<typeof openSnapShapes> };
}

export const FREEFORM: { readonly registration: FreeformRegistration; readonly tools: readonly Tool[] } = Object.freeze({
  registration: Object.freeze({
    name: FREEFORM_REGISTRATION.name,
    derivedEditTime: Object.freeze({ definitions: ADJACENCY_DERIVED_EDIT_TIME }),
    builtinColumns: Object.freeze({ definitions: Object.freeze(Object.entries(STRUCTURE).flatMap(([d, cs]) => cs.map((c) => `${d}.${c}`))) }),
    commands: FREEFORM_REGISTRATION.commands,
    rules: () => [],
    derived(src: DerivedSrc) {
      const tris = openDerivedTriMeshes(src, "mesh", MESH_TRI_MESH);   // 三角形的缓存和「多边形网格怎么切」的做法都在 src/derived-data/tri-mesh（上岸表第 63 件搬出编辑引擎；登记先留在这张注册单，第 65 件挪）：名单上 DerivedTriMesh:mesh；显示和能吸的样子读同一份
      return { ShapeDisplay: openShapeDisplay(src.reader, tris), SnapShapes: openSnapShapes(src, { mesh: { tris, from: MESH_SNAP_SHAPE } }) };   // 能吸的样子和「多边形网格怎么变成它」的做法都在 src/derived-data/snap-shape（上岸表第 64 件搬出编辑引擎；登记同样第 65 件挪）
    },
  }),
  tools: Object.freeze([MOVE_TOOL, ROTATE_TOOL, SCALE_TOOL, ERASE_TOOL, CREATE_TOOL, INSET_TOOL, EXTRUDE_TOOL, KNIFE_TOOL] as Tool[]),
});
