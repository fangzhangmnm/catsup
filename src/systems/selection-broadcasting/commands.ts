// src/systems/selection-broadcasting/commands.ts —— 对 Selection 的指令：变换、多来一份、删除、藏；做成组件 / 创建父物体、炸开（第 10 刀，2026-12-06 Claude Fable 5.2）。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 5 刀；提案 ai-docs/20261205-selection-broadcasting-interface-proposal.md）。
//
// 每条命令只做三步：
//   ① 问「选」这一层的 Selection 里有哪些直接部件、哪些图元（../select 的 selectionAt）；
//   ② 部件交给部件引擎的命令，图元照这一层的几何类型交给管那种几何的引擎的命令（哪一条问 API 的登记）；
//   ③ 让「选」把 Selection 改对（删掉的、藏起来的拿掉；多来的那一份选上）。
// 这里没有算术，也没有哪一种几何的知识：选着的点、边、面的行号原样交过去；一块变换原样交过去；多来一份带 dest 时，两层之间的路线读出来原样交过去。
// 对别家只照名字叫命令（经 APIRegistry 的 call），不 import 部件引擎和自由建模。它 import 的系统只有 API 的登记和「选」。
//
// 「现在在哪一层」住用户态的工作台，系统层读不到，所以每条命令由叫的人递 scene（编辑器场景）和 active_path（这一层的路径）。
// 一种东西没有这条指令（现在：mesh 的图元不能藏）= 这种东西不动、说一句 notSupported，别的照做；选着的每一种都没有 = 整条不做。
// 被叫的一条没做 = 外面这一条整条不做、说那一句（和部件引擎一样）。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { CommandComment, Json } from "../../document-model/undo/index.ts";
import type { ApiCall } from "../api/index.ts";
import { EMPTY_GEOMETRY_TYPE, standardGeometryTypes } from "../../document-model/geometry-type/index.ts";
import { defineCommand, type CallResult, type CommandContext, type CommandMapOf, type GeometryCommandName, type GeometryElements, type GeometryInstruction, type GeometryInstructionArgsMap } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { PLACEMENT_SCHEMA, TRANSFORM_SCHEMA, VEC3_SCHEMA, type PlacementArg, type RouteArg, type TransformArg } from "../api/transform-schema.ts";
import { HIDDEN, partsOf } from "../../document-model/expansion/index.ts";
import { changeRootCalls, dropPartsCalls, partFlagCalls, replacePartsCalls, replacedParentCalls, rootOf, selectionAt, type LayerSelection } from "../select/index.ts";
import { routeBetween as routeOf } from "../select/route.ts";
import { ARRIVAL_OPTIONS, announceFacesArrived, checkArrivalOptions } from "../api/faces-arrived.ts";

type Instruction = "transform" | "duplicate" | "separate" | "delete" | "hide";
type Rows = { readonly points: readonly number[]; readonly edges: readonly number[]; readonly faces: readonly number[] };

// ---- 路由 ----
// 部件（这一层选着的直接部件）→ 部件引擎 / 文件模型 API 的部件清单那几条，永远有；写在下面各条命令里。
// 图元 → 看这一层摆的那个定义的几何类型的名字，问 API 的登记「这种几何类型的这件事叫哪条命令」（ctx.geometryCommand；管那种几何的那一家在自己的模块上声明的）。
//   没有哪一家声明 = 这种几何没有这条指令。参数怎么拼是定死的（src/systems/api/registry.ts 的 GeometryInstruction）：{ asset, points?, edges?, faces?, …这条指令自己的 }。
// 加一家引擎（硬表面）= 那一家在自己的模块上声明，这里不用改（部件引擎工单第 8 刀，2026-12-06 Claude Fable 5.2：原来这里的一张表搬成了自由建模的声明）。
const INSTRUCTION = { transform: "transformElements", duplicate: "duplicateElements", separate: "separateElements", delete: "deleteElements", hide: "hideElements" } as const satisfies { readonly [K in Instruction]: GeometryInstruction };
const rowArgs = (r: Rows) => ({ ...(r.points.length ? { points: [...r.points] } : {}), ...(r.edges.length ? { edges: [...r.edges] } : {}), ...(r.faces.length ? { faces: [...r.faces] } : {}) });
const GEOMETRY_TYPES = standardGeometryTypes();

function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never {
  throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` });
}
/** 叫一条命令；那一条没做 = 外面这一条跟着不做。 */
function call(ctx: CommandContext, c: ApiCall): unknown {
  return outOf(ctx.call(c));
}
/** 同 call，叫的是 ctx.geometryCommand 交回的那条命令：参数 = 那件事定死的那一份。 */
function callGeometry<W extends GeometryInstruction>(ctx: CommandContext, name: GeometryCommandName<W>, args: GeometryInstructionArgsMap[W]): unknown {
  return outOf(ctx.call(name, args));
}
function outOf(r: CallResult): unknown {
  if (!r.done) throw new CommandCanceled(r.said);
  return r.out;
}

/** 这一层选着的东西，分好了归谁：部件，和图元（带着它的几何类型的名字）。什么都没选着 = 不做。 */
interface Held { readonly sel: LayerSelection; readonly rows: Rows | null; readonly geometryType: string | null }
function held(cmd: string, ctx: CommandContext, scene: Guid, layer: readonly string[]): Held {
  const sel = selectionAt(ctx.reader, scene, layer);
  if (!sel) cancel(cmd, "layerNotFound", { scene }, `the layer ${JSON.stringify(layer)} of scene ${scene} can't be reached`);
  const any = sel.point.length + sel.edge.length + sel.face.length > 0;
  if (!any && !sel.parts.length) cancel(cmd, "nothingSelected", {}, "nothing is selected in this layer");
  const t = any ? GEOMETRY_TYPES.of(ctx.reader, sel.owner) : undefined;
  return { sel, rows: any ? { points: sel.point, edges: sel.edge, faces: sel.face } : null, geometryType: t && t !== "unknown" ? t.name : any ? "unknown" : null };
}
/** 图元那一边：这种几何有这条指令 = 要叫的命令的名字（带着是哪件事）和点名的图元；没有 = 说一句 notSupported、交回 null。部件那一边也没有东西可做 = 整条不做。
 *  这件事自己的参数（transform、dest、route……）由叫的那一处照 GeometryInstructionArgsMap 补上。 */
function elementCommand<I extends Instruction>(ctx: CommandContext, cmd: string, what: I, h: Held, comment: (c: CommandComment) => void, partsDo: boolean): { readonly name: GeometryCommandName<(typeof INSTRUCTION)[I]>; readonly elements: GeometryElements } | null {
  if (!h.rows) return null;
  const name = ctx.geometryCommand(h.geometryType!, INSTRUCTION[what]);
  if (name) return { name, elements: { asset: h.sel.owner, ...rowArgs(h.rows) } };
  const said: CommandComment = { code: "notSupported", instruction: what, geometryType: h.geometryType!, why: `${cmd}: ${h.geometryType} elements have no ${what}` };
  if (!partsDo) throw new CommandCanceled(said);
  comment(said);
  return null;
}

const SCENE = { schema: { kind: "guid" }, doc: "The editor scene whose view_layer holds the selection." } as const satisfies Param;
const LAYER = { schema: { kind: "list", of: { kind: "string" }, allowEmpty: true }, doc: "The path of the layer being edited (part guids from the scene's root; empty = the root)." } as const satisfies Param;

const TRANSFORM_CMD = defineCommand({
  name: "selection.transform",
  doc: "Moves, rotates and scales what is selected in this layer: the selected parts go to part.transform, the selected points / edges / faces to the transform command of the layer's geometry type (mesh.transform). First scale, then rotate, then move, all about pivot, in the layer's coordinates.",
  params: {
    scene: SCENE, active_path: LAYER,
    transform: { schema: TRANSFORM_SCHEMA, doc: "What to do; a key left out is not done." },
    pivot: { schema: VEC3_SCHEMA, optional: true, doc: "The center for the scale and the rotation, in the layer's coordinates (default: the layer's origin)." },
    correct_face_attributes: { schema: { kind: "boolean" }, optional: true, doc: "Correct Face Attributes (as in Blender), passed to the geometry's transform command for the selected points / edges / faces: corner values declared linear follow where the moved points now lie. Parts are not affected. Default: the geometry's own default." },
  },
  run(ctx, a, comment) {
    const C = "selection.transform", h = held(C, ctx, a.scene, a.active_path);
    const more = { transform: a.transform, ...(a.pivot !== undefined ? { pivot: a.pivot } : {}) };
    const el = elementCommand(ctx, C, "transform", h, comment, h.sel.parts.length > 0);
    if (el) callGeometry(ctx, el.name, { ...el.elements, ...more, ...(a.correct_face_attributes !== undefined ? { correct_face_attributes: a.correct_face_attributes } : {}) });
    if (h.sel.parts.length) call(ctx, { name: "part.transform", args: { owner: h.sel.owner, parts: [...h.sel.parts], ...more } });
  },
});

// 多来一份；给了 dest = 抄到同一个编辑器场景里的另一层（部件引擎工单第 9 刀，2026-12-06 Claude Fable 5.2；user 12-06：不立拷贝系统，duplicate 加 dest）。
//   这里照旧只统筹：部件交给 part.duplicate、图元交给管那种几何的那一家的 duplicateElements，两边拿到同一个 dest 和同一条路线。
//   路线 = 两条路径分岔之后各自经过的每一层的摆放，照文件里写的读出来、原样交下去（这里不乘、不折）。
//   目标那一层放不下这种图元（它摆的那个定义不是同一种几何类型）= 在目标那一层新建一个那种几何类型的子物体装着（part.add_child），不换类型、不弹窗（user 12-06「可以」）。
//   选区：源那一层的不动；目标那一层选上抄过去的部件（图元那一边由管几何的那一家在 dest 里选上）。
/** 从 from 这一层到 to 这一层的路线：读法在「选」（src/systems/select/route.ts）；有一层的摆放读不懂 = 这一条不做、说是哪个部件。 */
function routeBetween(cmd: string, ctx: CommandContext, root: Guid, from: readonly string[], to: readonly string[]): RouteArg {
  const r = routeOf(ctx.reader, root, from, to);
  if ("unreadable" in r) cancel(cmd, "transformUnreadable", { part: r.unreadable }, `the transform of part ${r.unreadable} can't be read`);
  return r;
}

const DUPLICATE_CMD = defineCommand({
  name: "selection.duplicate",
  doc: "Duplicates what is selected in this layer. Selected parts go to part.duplicate, selected points / edges / faces to the duplicate command of the layer's geometry type (mesh.duplicate). Without dest_path: in place; afterwards the copies are selected instead of the originals (as in Blender). With dest_path (another layer of the same scene): the copies go into that layer and stay where the originals are in the world; this layer's selection stays, in dest_path the copies are selected. When dest_path's definition is not of the same geometry type as the selected elements, a new child of that geometry type is made in dest_path (part.add_child, with new_child_asset / new_child_part) and the elements go into it.",
  params: {
    scene: SCENE, active_path: LAYER,
    new_parts: { schema: { kind: "list", of: { kind: "string" }, unique: true, allowEmpty: true }, optional: true, doc: "The guids of the copied parts: one per selected part of this layer, in the order of the owner's parts list. The wrong count = nothing is done (needPartGuids says how many)." },
    dest_path: { schema: { kind: "list", of: { kind: "string" }, allowEmpty: true }, optional: true, doc: "The path of the layer that gets the copies (part guids from the scene's root; empty = the root). Default: this layer, in place." },
    new_child_asset: { schema: { kind: "guid" }, optional: true, doc: "Only with dest_path: the guid for the new child's definition, used when dest_path can't hold the selected elements itself. Needed and missing = nothing is done (needChildGuids)." },
    new_child_part: { schema: { kind: "string" }, optional: true, doc: "Only with dest_path: the guid for the new child's part in dest_path (goes with new_child_asset)." },
    arrival_options: ARRIVAL_OPTIONS,
  },
  run(ctx, a, comment) {
    const C = "selection.duplicate", scene = a.scene, layer = a.active_path, h = held(C, ctx, scene, layer);
    const guids = a.new_parts ?? [], parts = h.sel.parts;
    if (guids.length !== parts.length) cancel(C, "needPartGuids", { count: parts.length }, `${parts.length} parts are selected, new_parts has ${guids.length}`);
    const dest = a.dest_path;
    checkArrivalOptions(ctx, C, a.arrival_options);
    if (dest === undefined) {
      if (a.new_child_asset !== undefined || a.new_child_part !== undefined || a.arrival_options !== undefined) cancel(C, "badArgs", {}, "new_child_asset, new_child_part and arrival_options are only for dest_path");
      const el = elementCommand(ctx, C, "duplicate", h, comment, parts.length > 0);
      if (el) callGeometry(ctx, el.name, el.elements);
      if (parts.length) {
        call(ctx, { name: "part.duplicate", args: { owner: h.sel.owner, parts: [...parts], new_parts: [...guids] } });
        const active = h.sel.activePart === null ? null : guids[parts.indexOf(h.sel.activePart)];
        for (const c of replacePartsCalls(ctx.reader, scene, layer, guids, active)) call(ctx, c);
      }
      return;
    }
    const to = selectionAt(ctx.reader, scene, dest);
    if (!to) cancel(C, "layerNotFound", { scene }, `the layer ${JSON.stringify(dest)} of scene ${scene} can't be reached`);
    const route = routeBetween(C, ctx, rootOf(ctx.reader, scene), layer, dest), more: { readonly route?: RouteArg } = Object.keys(route).length ? { route } : {};
    // 图元：目标那一层摆的定义是同一种几何类型 = 直接抄进它；不是 = 新建一个子物体装着
    const el = elementCommand(ctx, C, "duplicate", h, comment, parts.length > 0);
    const child = { asset: a.new_child_asset, part: a.new_child_part };
    let childUsed = false;
    if (el) {
      const t = GEOMETRY_TYPES.of(ctx.reader, to.owner), fits = !!t && t !== "unknown" && t.name === h.geometryType;
      if (!fits) {
        if (child.asset === undefined || child.part === undefined) cancel(C, "needChildGuids", { geometryType: h.geometryType! }, `the layer ${JSON.stringify(dest)} can't hold ${h.geometryType} elements itself; give new_child_asset and new_child_part for a new child that can`);
        call(ctx, { name: "part.add_child", args: { owner: to.owner, geometry_type: h.geometryType!, new_asset: child.asset, new_part: child.part } });
        childUsed = true;
      }
      const into = fits ? to.owner : child.asset!;
      const rows = callGeometry(ctx, el.name, { ...el.elements, dest: into, ...more }) as { readonly faces?: readonly number[] } | undefined;
      // face 到了另一个定义：在 face 上挂着东西的各家照声明被叫（绘制工单第 30 刀）
      announceFacesArrived(ctx, { from: h.sel.owner, dest: into, faces: rows?.faces, moved: false }, a.arrival_options);
    }
    if (!childUsed && (child.asset !== undefined || child.part !== undefined)) comment({ code: "childNotNeeded", why: `${C}: no new child was made; new_child_asset / new_child_part were not used` });
    if (parts.length) {
      call(ctx, { name: "part.duplicate", args: { owner: h.sel.owner, parts: [...parts], new_parts: [...guids], dest: to.owner, ...more } });
      for (const c of replacePartsCalls(ctx.reader, scene, dest, guids, null)) call(ctx, c);
    }
  },
});

const DELETE_CMD = defineCommand({
  name: "selection.delete",
  doc: "Deletes what is selected in this layer: selected points / edges / faces go to the delete command of the layer's geometry type (mesh.delete_elements); selected parts are taken out of the selection and deleted from the owner's parts.",
  params: { scene: SCENE, active_path: LAYER },
  run(ctx, a, comment) {
    const C = "selection.delete", scene = a.scene, layer = a.active_path, h = held(C, ctx, scene, layer), parts = h.sel.parts;
    const el = elementCommand(ctx, C, "delete", h, comment, parts.length > 0);
    if (el) callGeometry(ctx, el.name, el.elements);
    if (parts.length) {
      for (const c of dropPartsCalls(ctx.reader, scene, layer, parts)) call(ctx, c);
      call(ctx, { name: "document.part.delete", args: { owner: h.sel.owner, parts: [...parts] } });
    }
  },
});

const HIDE_CMD = defineCommand({
  name: "selection.hide",
  doc: "Hides what is selected in this layer: selected parts are taken out of the selection and get hidden = true. Mesh points / edges / faces cannot be hidden yet: they stay, and the command says notSupported.",
  params: { scene: SCENE, active_path: LAYER },
  run(ctx, a, comment) {
    const C = "selection.hide", scene = a.scene, layer = a.active_path, h = held(C, ctx, scene, layer), parts = h.sel.parts;
    const el = elementCommand(ctx, C, "hide", h, comment, parts.length > 0);
    if (el) callGeometry(ctx, el.name, el.elements);
    if (parts.length) {
      for (const c of partFlagCalls(ctx.reader, scene, layer, h.sel.owner, parts, HIDDEN, true)) call(ctx, c);
    }
  },
});

// 做成组件 / 创建父物体（部件引擎工单第 10 刀，2026-12-06 Claude Fable 5.2）：这一层选着的东西收进一个新的定义、原地摆一份。照旧只统筹，拼的都是现成的命令：
//   · 新的定义：选着图元 = 和这一层同一种几何类型（图元才放得进去）；只选着部件 = empty（和 part.create_parent 原来一样）。
//   · 部件 → part.create_parent（挪进去，GUID 不变，世界里不动）；一个部件都没选着 = part.add_child 建新的那一份。
//   · 图元 → 管那种几何的那一家的 separateElements（dest = 新的定义，route.down = 新的那一份的摆放）：哪些跟着走、原处留下什么由那一家定
//     （2026-12-06 Claude Fable 5.2；user：「整张被围住才带上」。原来是 duplicateElements 再 deleteElements：删除菜单的删法删边会带走旁边没选着的面，只选着边、点时面就没了）。
//   · 选区：这一层选着的直接部件换成新的那一份（图元在新的定义里选着，是管几何的那一家在 dest 里选上的）。
// 这种几何没有 separateElements = 图元不动、说一句 notSupported；部件也没选着 = 整条不做。
// 对根（顶替父物体工单第 2 刀，2026-12-17 Claude Opus 5.5；user：「给根包一层 这个就是创建父物体啊」）：在根这一层、什么都没选着 = 根外面包一层：
//   新建一个 empty 的定义，它的清单里一行摆着旧的根，场景的 root 改指到它（changeRootCalls）；Selection 里每条路前面加上新的那一行。
//   新的那一行不写摆放：旧的根自己有 transform 的话照旧用它自己的，世界里不动。再顶替父物体 = 回到原来的根。
function wrapRoot(cmd: string, ctx: CommandContext, scene: Guid, root: Guid, a: { readonly new_asset: Guid; readonly new_part: string; readonly name?: string }): void {
  const { new_asset: asset, new_part: part, name } = a;
  if (ctx.reader.has(asset)) cancel(cmd, "guidAlreadyUsed", { guid: asset }, `guid ${asset} is already there`);
  const view = changeRootCalls(ctx.reader, scene, asset, (p) => [part, ...p]);
  call(ctx, { name: "document.asset.add", args: { asset, type: "definitions", properties: { geometry_type: { value: EMPTY_GEOMETRY_TYPE.name }, ...(name !== undefined ? { name: { value: name } } : {}) } } });
  call(ctx, { name: "document.part.add", args: { owner: asset, entry: { guid: part, asset: root } } });
  for (const c of view) call(ctx, c);
}
const CREATE_PARENT_CMD = defineCommand({
  name: "selection.create_parent",
  doc: "Makes what is selected in this layer a component (SketchUp's Make Component; with only parts selected: Unity's create empty parent): a new definition is made and placed in this layer; the selected parts are moved into it (part.create_parent: they keep their guids and stay where they are in the world); the selected points / edges / faces are separated into it (the separate command of the layer's geometry type: what comes along and what stays is that geometry's rule; for a mesh, Blender's Separate). With elements selected the new definition is of the layer's geometry type, otherwise empty. Afterwards the new part is the layer's selected part. With nothing selected and active_path the root: the root itself gets a parent. A new empty definition becomes the scene's root and new_part is the part in it that places the old root; nothing moves in the world, and what is selected in other layers stays selected (placement, dest_path, before and arrival_options are not for this). selection.replace_parent on that part goes back to the old root.",
  params: {
    scene: SCENE, active_path: LAYER,
    new_asset: { schema: { kind: "guid" }, doc: "The new definition's guid (not in this file yet)." },
    new_part: { schema: { kind: "string" }, doc: "The new part's guid (not in the layer's parts yet). When the root gets a parent: the part that places the old root." },
    name: { schema: { kind: "string" }, optional: true, doc: "The new definition's name (default: it has no name property)." },
    placement: { schema: PLACEMENT_SCHEMA, optional: true, doc: "Where the new part is placed in this layer (default: at the layer's origin, not rotated or scaled). What goes into it stays where it was in the world." },
    dest_path: { schema: { kind: "list", of: { kind: "string" }, allowEmpty: true }, optional: true, doc: "The path of the layer that gets the new part instead of this layer (part guids from the scene's root; empty = the root); the new part stays where it is in the world (part.set_parent). With the layer's own owner as dest_path: Blender's Separate (the new part is a sibling of the object being edited). Afterwards the new part is selected in dest_path and this layer has no selected parts. Default: this layer." },
    before: { schema: { kind: "string" }, optional: true, doc: "Only with dest_path: the part of dest_path the new part is put in front of (default: last)." },
    arrival_options: { ...ARRIVAL_OPTIONS, doc: `Only when points / edges / faces are separated. ${ARRIVAL_OPTIONS.doc} Here: modifier: { new_modifiers } = the new definition gets copies of this layer's definition's modifiers (Blender's Separate keeps the modifiers); paint: { new_images } = the paint of the separated faces goes into new images of the new definition, and this layer's definition is repacked.` },
  },
  run(ctx, a, comment) {
    const C = "selection.create_parent", scene = a.scene, layer = a.active_path;
    const top = layer.length ? null : selectionAt(ctx.reader, scene, layer);
    if (top && !top.parts.length && !(top.point.length + top.edge.length + top.face.length)) {
      if (a.placement !== undefined || a.dest_path !== undefined || a.before !== undefined || a.arrival_options !== undefined) cancel(C, "badArgs", {}, "nothing is selected in the root layer, so the root itself gets a parent; placement, dest_path, before and arrival_options are not for that");
      wrapRoot(C, ctx, scene, top.owner, a);
      return;
    }
    const h = held(C, ctx, scene, layer), parts = h.sel.parts;
    const dest = a.dest_path;
    checkArrivalOptions(ctx, C, a.arrival_options);
    if (dest === undefined && a.before !== undefined) cancel(C, "badArgs", {}, "before is only for dest_path");
    const to = dest === undefined ? null : selectionAt(ctx.reader, scene, dest);
    if (dest !== undefined && !to) cancel(C, "layerNotFound", { scene }, `the layer ${JSON.stringify(dest)} of scene ${scene} can't be reached`);
    // 路线在动手之前读（新的那一份还没有；它摆在这一层里，所以它到 dest 的路线 = 这一层到 dest 的路线）
    const route = dest === undefined ? null : routeBetween(C, ctx, rootOf(ctx.reader, scene), layer, dest);
    const asset = a.new_asset, part = a.new_part, t = a.placement;
    const sep = elementCommand(ctx, C, "separate", h, comment, parts.length > 0);
    const elements = !!sep;
    const made = { new_asset: asset, new_part: part, ...(a.name !== undefined ? { name: a.name } : {}), ...(t ? { placement: t } : {}) };
    if (parts.length) call(ctx, { name: "part.create_parent", args: { owner: h.sel.owner, parts: [...parts], ...made, ...(elements ? { geometry_type: h.geometryType! } : {}) } });
    else call(ctx, { name: "part.add_child", args: { owner: h.sel.owner, geometry_type: h.geometryType!, ...made } });
    if (elements) {
      const down: PlacementArg = t ?? {};
      const rows = callGeometry(ctx, sep.name, { ...sep.elements, dest: asset, ...(Object.keys(down).length ? { route: { down: [down] } } : {}) }) as { readonly faces?: readonly number[] } | undefined;
      // face 到了新的定义：在 face 上挂着东西的各家照声明被叫（绘制工单第 30 刀，2026-12-13）——画跟过去、原来那个定义重排压紧；修改器跟着分出来的几何走
      //   （2026-12-11，user：「分出去的时候修改器抄，blender也是这样的」；以前这里点名叫 modifier.copy_all，现在这里不写任何一家的名字）。
      //   分出来的只有点、边、没有 face = 没有 face 到，不叫（修改器也不跟）。
      announceFacesArrived(ctx, { from: h.sel.owner, dest: asset, faces: rows?.faces, moved: true }, a.arrival_options);
    } else if (a.arrival_options !== undefined) cancel(C, "badArgs", {}, "arrival_options is only for separating points / edges / faces");
    if (dest === undefined || !to || !route) { for (const c of replacePartsCalls(ctx.reader, scene, layer, [part], part)) call(ctx, c); return; }
    // 给了 dest（分离成同级的物体，2026-12-07 Claude Fable 5.2；user：「就是做组件，但是放在同层次而不是儿子」）：新的那一份换主人、世界里不动（part.set_parent）；
    //   选区：这一层的直接部件清空，dest 那一层选上新的那一份。
    call(ctx, { name: "part.set_parent", args: { owner: h.sel.owner, parts: [part], new_owner: to.owner, ...(Object.keys(route).length ? { route } : {}), ...(a.before !== undefined ? { before: a.before } : {}) } });
    for (const c of replacePartsCalls(ctx.reader, scene, layer, [], null)) call(ctx, c);
    for (const c of replacePartsCalls(ctx.reader, scene, dest, [part], part)) call(ctx, c);
  },
});

// 炸开（部件引擎工单第 10 刀）：只有部件有这条指令（part.explode）；选着的点、边、面不动、说一句 notSupported。这里多做的只有选区：
//   炸开的那几份从 Selection 里拿掉，换成炸出来的（出来的部件、装着几何的新子物体；抄进这一层自己的几何的图元由管几何的那一家选上）。
const EXPLODE_CMD = defineCommand({
  name: "selection.explode",
  doc: "Explodes the parts selected in this layer (part.explode): what each one shows is put into this layer and the part is deleted. Selected points / edges / faces have no explode: they stay, and the command says notSupported. Afterwards what came out is selected instead of the exploded parts.",
  params: {
    scene: SCENE, active_path: LAYER,
    new_parts: { schema: { kind: "list", of: { kind: "string" }, unique: true, allowEmpty: true }, doc: "The guids for the parts that come out (part.explode's guids): for each selected part in the order of the owner's parts list, one per part of the definition it places. The wrong count = nothing is done (needPartGuids says how many)." },
    new_child_assets: { schema: { kind: "list", of: { kind: "guid" }, unique: true }, optional: true, doc: "One per selected part (part.explode's new_child_assets): the guid for the new child that holds the geometry when this layer can't." },
    new_child_parts: { schema: { kind: "list", of: { kind: "string" }, unique: true }, optional: true, doc: "One per selected part (goes with new_child_assets)." },
    weld: { schema: { kind: "number" }, optional: true, doc: "Weld distance, meters: passed to part.explode (its weld: the geometry that comes out into this layer is welded onto what is already here; one part's own points are not welded together). Default: no weld." },
    arrival_options: { ...ARRIVAL_OPTIONS, doc: `Passed to part.explode. ${ARRIVAL_OPTIONS.doc}` },
  },
  run(ctx, a, comment) {
    const C = "selection.explode", scene = a.scene, layer = a.active_path, h = held(C, ctx, scene, layer), parts = h.sel.parts;
    if (h.rows) {
      const said: CommandComment = { code: "notSupported", instruction: "explode", geometryType: h.geometryType!, why: `${C}: ${h.geometryType} elements have no explode` };
      if (!parts.length) throw new CommandCanceled(said);
      comment(said);
    }
    const guids = a.new_parts, childParts = a.new_child_parts ?? [];
    call(ctx, { name: "part.explode", args: { owner: h.sel.owner, parts: [...parts], new_parts: [...guids], ...(a.new_child_assets !== undefined ? { new_child_assets: a.new_child_assets } : {}), ...(a.new_child_parts !== undefined ? { new_child_parts: a.new_child_parts } : {}), ...(a.weld !== undefined ? { weld: a.weld } : {}), ...(a.arrival_options !== undefined ? { arrival_options: a.arrival_options } : {}) } });   // 自动焊接在 part.explode 里（2026-12-07：炸开、合并进这个共用一条）
    const now = partsOf(ctx.reader, h.sel.owner), there = new Set(now === "unreadable" ? [] : now.map((x) => x.guid));
    for (const c of replacePartsCalls(ctx.reader, scene, layer, [...guids, ...childParts].filter((g) => there.has(g)), null)) call(ctx, c);
  },
});

// 顶替父物体（顶替父物体工单第 1 刀，2026-12-17 Claude Opus 5.5；user：「创建父物体和顶替父物体（父物体变成你的孩子）…然后对父物体是根的时候也应该生效」）：
//   这一层选着的那一个部件和这一层的定义（父物体）换位置。部件清单和摆放 = part.replace_parent；这里多做的是编辑器场景那一半：
//   这一层是根 = 场景的 root 改指到那个孩子（世界里整个换一次坐标系，相对位置不变），Selection 的路照新的根重写；不是根 = 世界里不动，Selection 的路跟着换。
const REPLACE_PARENT_CMD = defineCommand({
  name: "selection.replace_parent",
  doc: "The one part selected in this layer takes the place of its parent (the definition of this layer), and the parent becomes its child (part.replace_parent: no geometry is moved, the parent keeps its geometry and its other parts). When this layer is not the root, nothing moves in the world. When it is the root of the scene, the scene's root becomes the asset the part places, with no placement: everything keeps its relative place, and the whole scene is seen in the new root's coordinates. What was selected stays selected, except the new root itself. The path of this layer no longer exists afterwards (unless it is the root). Selected points / edges / faces are not affected.",
  params: {
    scene: SCENE, active_path: LAYER,
    new_part: { schema: { kind: "string" }, optional: true, doc: "The guid of the new part that places the old root in the new one. Only used when this layer is the root; needed and missing = nothing is done (needPartGuids)." },
  },
  run(ctx, a) {
    const C = "selection.replace_parent", scene = a.scene, layer = a.active_path, h = held(C, ctx, scene, layer), P = h.sel.owner;
    if (h.sel.parts.length !== 1) cancel(C, "needOnePart", { count: h.sel.parts.length }, `${h.sel.parts.length} parts are selected in this layer, one is needed`);
    const part = h.sel.parts[0];
    if (layer.length) {
      const owner = selectionAt(ctx.reader, scene, layer.slice(0, -1))!.owner, view = replacedParentCalls(ctx.reader, scene, layer, part);
      call(ctx, { name: "part.replace_parent", args: { parent: P, part, owner, parent_part: layer[layer.length - 1] } });
      for (const c of view) call(ctx, c);
      return;
    }
    const fresh = a.new_part, list = partsOf(ctx.reader, P), child = list === "unreadable" ? undefined : list.find((x) => x.guid === part)?.asset.ref;
    if (fresh === undefined) cancel(C, "needPartGuids", { count: 1 }, "this layer is the root; give new_part for the part that will place the old root");
    if (child === undefined) cancel(C, "partsUnreadable", { owner: P }, `the parts of ${P} can't be read`);
    const view = changeRootCalls(ctx.reader, scene, child, (p) => (p[0] === part ? p.slice(1) : [fresh, ...p]));
    call(ctx, { name: "part.replace_parent", args: { parent: P, part, new_parent_part: fresh } });
    for (const c of view) call(ctx, c);
  },
});

export const SELECTION_COMMANDS = Object.freeze([TRANSFORM_CMD, DUPLICATE_CMD, DELETE_CMD, HIDE_CMD, CREATE_PARENT_CMD, EXPLODE_CMD, REPLACE_PARENT_CMD] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof SELECTION_COMMANDS> {} }
