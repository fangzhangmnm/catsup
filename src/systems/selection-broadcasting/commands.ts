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
// 「现在在哪一层」住用户态的工作台，系统层读不到，所以每条命令由叫的人递 scene（编辑器场景）和 layer（这一层的路径）。
// 一种东西没有这条指令（现在：mesh 的图元不能藏）= 这种东西不动、说一句 notSupported，别的照做；选着的每一种都没有 = 整条不做。
// 被叫的一条没做 = 外面这一条整条不做、说那一句（和部件引擎一样）。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Call, CommandComment, Json } from "../../document-model/undo/index.ts";
import { standardGeometryTypes } from "../../document-model/geometry-type/index.ts";
import type { ApiCommandSpec, CallResult, CommandContext, GeometryInstruction } from "../api/registry.ts";
import type { Param } from "../api/shape.ts";
import { TRANSFORM_SHAPE, VEC3_SHAPE, type PlacementArg, type RouteArg } from "../api/transform-shape.ts";
import { partsOf } from "../../document-model/expansion/index.ts";
import { dropPartsCalls, replacePartsCalls, rootOf, selectionAt, type LayerSelection } from "../select/index.ts";
import { routeBetween as routeOf } from "../select/route.ts";

type Instruction = "transform" | "duplicate" | "separate" | "delete" | "hide";
type Rows = { readonly points: readonly number[]; readonly edges: readonly number[]; readonly faces: readonly number[] };

// ---- 路由 ----
// 部件（这一层选着的直接部件）→ 部件引擎 / 文件模型 API 的部件清单那几条，永远有；写在下面各条命令里。
// 图元 → 看这一层摆的那个定义的几何类型的名字，问 API 的登记「这种几何类型的这件事叫哪条命令」（ctx.geometryCommand；管那种几何的那一家在自己的模块上声明的）。
//   没有哪一家声明 = 这种几何没有这条指令。参数怎么拼是定死的（src/systems/api/registry.ts 的 GeometryInstruction）：{ guid, points?, edges?, faces?, …这条指令自己的 }。
// 加一家引擎（硬表面）= 那一家在自己的模块上声明，这里不用改（部件引擎工单第 8 刀，2026-12-06 Claude Fable 5.2：原来这里的一张表搬成了自由建模的声明）。
const INSTRUCTION: { readonly [K in Instruction]: GeometryInstruction } = { transform: "transformElements", duplicate: "duplicateElements", separate: "separateElements", delete: "deleteElements", hide: "hideElements" };
const rowArgs = (r: Rows) => ({ ...(r.points.length ? { points: [...r.points] } : {}), ...(r.edges.length ? { edges: [...r.edges] } : {}), ...(r.faces.length ? { faces: [...r.faces] } : {}) });
const GEOMETRY_TYPES = standardGeometryTypes();

function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never {
  throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` });
}
/** 叫一条命令；那一条没做 = 外面这一条跟着不做。 */
function call(ctx: CommandContext, c: Call): unknown {
  const r: CallResult = ctx.call(c.name, c.args);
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
/** 图元那一边：这种几何有这条指令 = 要叫的命令；没有 = 说一句 notSupported、交回 null。部件那一边也没有东西可做 = 整条不做。 */
function elementCall(ctx: CommandContext, cmd: string, what: Instruction, h: Held, more: { readonly [k: string]: Json }, comment: (c: CommandComment) => void, partsDo: boolean): Call | null {
  if (!h.rows) return null;
  const name = ctx.geometryCommand(h.geometryType!, INSTRUCTION[what]);
  if (name) return { name, args: { guid: h.sel.owner, ...rowArgs(h.rows), ...more } };
  const said: CommandComment = { code: "notSupported", instruction: what, geometryType: h.geometryType!, why: `${cmd}: ${h.geometryType} elements have no ${what}` };
  if (!partsDo) throw new CommandCanceled(said);
  comment(said);
  return null;
}

const SCENE: Param = { shape: { kind: "guid" }, doc: "The editor scene whose view_layer holds the selection." };
const LAYER: Param = { shape: { kind: "list", of: { kind: "string" }, allowEmpty: true }, doc: "The path of the layer being edited (part guids from the scene's root; empty = the root)." };

const TRANSFORM_CMD: ApiCommandSpec = {
  name: "selection.transform",
  doc: "Moves, rotates and scales what is selected in this layer: the selected parts go to part.transform, the selected points / edges / faces to the transform command of the layer's geometry type (mesh.transform). First scale, then rotate, then move, all about pivot, in the layer's coordinates.",
  params: {
    scene: SCENE, layer: LAYER,
    transform: { shape: TRANSFORM_SHAPE, doc: "What to do; a key left out is not done." },
    pivot: { shape: VEC3_SHAPE, optional: true, doc: "The center for the scale and the rotation, in the layer's coordinates (default: the layer's origin)." },
  },
  run(ctx, a, comment) {
    const C = "selection.transform", h = held(C, ctx, a.scene as Guid, a.layer as string[]);
    const more = { transform: a.transform as Json, ...(a.pivot !== undefined ? { pivot: a.pivot as Json } : {}) };
    const el = elementCall(ctx, C, "transform", h, more, comment, h.sel.parts.length > 0);
    if (el) call(ctx, el);
    if (h.sel.parts.length) call(ctx, { name: "part.transform", args: { owner: h.sel.owner, parts: [...h.sel.parts], ...more } });
  },
};

// 多来一份；给了 dest = 抄到同一个编辑器场景里的另一层（部件引擎工单第 9 刀，2026-12-06 Claude Fable 5.2；user 12-06：不立拷贝系统，duplicate 加 dest）。
//   这里照旧只统筹：部件交给 part.duplicate、图元交给管那种几何的那一家的 duplicateElements，两边拿到同一个 dest 和同一条路线。
//   路线 = 两条路径分岔之后各自经过的每一层的摆放，照文件里写的读出来、原样交下去（这里不乘、不折）。
//   目标那一层放不下这种图元（它摆的那个定义不是同一种几何类型）= 在目标那一层新建一个那种几何类型的子物体装着（part.addChild），不换类型、不弹窗（user 12-06「可以」）。
//   选区：源那一层的不动；目标那一层选上抄过去的部件（图元那一边由管几何的那一家在 dest 里选上）。
/** 从 from 这一层到 to 这一层的路线：读法在「选」（src/systems/select/route.ts）；有一层的摆放读不懂 = 这一条不做、说是哪个部件。 */
function routeBetween(cmd: string, ctx: CommandContext, root: Guid, from: readonly string[], to: readonly string[]): RouteArg {
  const r = routeOf(ctx.reader, root, from, to);
  if ("unreadable" in r) cancel(cmd, "transformUnreadable", { part: r.unreadable }, `the transform of part ${r.unreadable} can't be read`);
  return r;
}

const DUPLICATE_CMD: ApiCommandSpec = {
  name: "selection.duplicate",
  doc: "Duplicates what is selected in this layer. Selected parts go to part.duplicate, selected points / edges / faces to the duplicate command of the layer's geometry type (mesh.duplicate). Without dest: in place; afterwards the copies are selected instead of the originals (as in Blender). With dest (another layer of the same scene): the copies go into that layer and stay where the originals are in the world; this layer's selection stays, in dest the copies are selected. When dest's definition is not of the same geometry type as the selected elements, a new child of that geometry type is made in dest (part.addChild, with childAsset / childPart) and the elements go into it.",
  params: {
    scene: SCENE, layer: LAYER,
    partGuids: { shape: { kind: "list", of: { kind: "string" }, unique: true, allowEmpty: true }, optional: true, doc: "The guids of the copied parts: one per selected part of this layer, in the order of the owner's parts list. The wrong count = nothing is done (needPartGuids says how many)." },
    dest: { shape: { kind: "list", of: { kind: "string" }, allowEmpty: true }, optional: true, doc: "The path of the layer that gets the copies (part guids from the scene's root; empty = the root). Default: this layer, in place." },
    childAsset: { shape: { kind: "guid" }, optional: true, doc: "Only with dest: the guid for the new child's definition, used when dest can't hold the selected elements itself. Needed and missing = nothing is done (needChildGuids)." },
    childPart: { shape: { kind: "string" }, optional: true, doc: "Only with dest: the guid for the new child's part in dest (goes with childAsset)." },
  },
  run(ctx, a, comment) {
    const C = "selection.duplicate", scene = a.scene as Guid, layer = a.layer as string[], h = held(C, ctx, scene, layer);
    const guids = (a.partGuids as string[] | undefined) ?? [], parts = h.sel.parts;
    if (guids.length !== parts.length) cancel(C, "needPartGuids", { count: parts.length }, `${parts.length} parts are selected, partGuids has ${guids.length}`);
    const dest = a.dest as string[] | undefined;
    if (dest === undefined) {
      if (a.childAsset !== undefined || a.childPart !== undefined) cancel(C, "badArgs", {}, "childAsset and childPart are only for dest");
      const el = elementCall(ctx, C, "duplicate", h, {}, comment, parts.length > 0);
      if (el) call(ctx, el);
      if (parts.length) {
        call(ctx, { name: "part.duplicate", args: { owner: h.sel.owner, parts: [...parts], guids: [...guids] } });
        const active = h.sel.activePart === null ? null : guids[parts.indexOf(h.sel.activePart)];
        for (const c of replacePartsCalls(ctx.reader, scene, layer, guids, active)) call(ctx, c);
      }
      return;
    }
    const to = selectionAt(ctx.reader, scene, dest);
    if (!to) cancel(C, "layerNotFound", { scene }, `the layer ${JSON.stringify(dest)} of scene ${scene} can't be reached`);
    const route = routeBetween(C, ctx, rootOf(ctx.reader, scene), layer, dest), more: { readonly [k: string]: Json } = Object.keys(route).length ? { route: route as unknown as Json } : {};
    // 图元：目标那一层摆的定义是同一种几何类型 = 直接抄进它；不是 = 新建一个子物体装着
    const el = elementCall(ctx, C, "duplicate", h, {}, comment, parts.length > 0);
    const child = { asset: a.childAsset as Guid | undefined, part: a.childPart as string | undefined };
    let childUsed = false;
    if (el) {
      const t = GEOMETRY_TYPES.of(ctx.reader, to.owner), fits = !!t && t !== "unknown" && t.name === h.geometryType;
      if (!fits) {
        if (child.asset === undefined || child.part === undefined) cancel(C, "needChildGuids", { geometryType: h.geometryType! }, `the layer ${JSON.stringify(dest)} can't hold ${h.geometryType} elements itself; give childAsset and childPart for a new child that can`);
        call(ctx, { name: "part.addChild", args: { owner: to.owner, geometryType: h.geometryType!, asset: child.asset, part: child.part } });
        childUsed = true;
      }
      call(ctx, { name: el.name, args: { ...(el.args as { readonly [k: string]: Json }), dest: fits ? to.owner : child.asset!, ...more } });
    }
    if (!childUsed && (child.asset !== undefined || child.part !== undefined)) comment({ code: "childNotNeeded", why: `${C}: no new child was made; childAsset / childPart were not used` });
    if (parts.length) {
      call(ctx, { name: "part.duplicate", args: { owner: h.sel.owner, parts: [...parts], guids: [...guids], dest: to.owner, ...more } });
      for (const c of replacePartsCalls(ctx.reader, scene, dest, guids, null)) call(ctx, c);
    }
  },
};

const DELETE_CMD: ApiCommandSpec = {
  name: "selection.delete",
  doc: "Deletes what is selected in this layer: selected points / edges / faces go to the delete command of the layer's geometry type (mesh.deleteElements); selected parts are taken out of the selection and deleted from the owner's parts.",
  params: { scene: SCENE, layer: LAYER },
  run(ctx, a, comment) {
    const C = "selection.delete", scene = a.scene as Guid, layer = a.layer as string[], h = held(C, ctx, scene, layer), parts = h.sel.parts;
    const el = elementCall(ctx, C, "delete", h, {}, comment, parts.length > 0);
    if (el) call(ctx, el);
    if (parts.length) {
      for (const c of dropPartsCalls(ctx.reader, scene, layer, parts)) call(ctx, c);
      call(ctx, { name: "document.part.delete", args: { owner: h.sel.owner, parts: [...parts] } });
    }
  },
};

const HIDE_CMD: ApiCommandSpec = {
  name: "selection.hide",
  doc: "Hides what is selected in this layer: selected parts are taken out of the selection and get hidden = true. Mesh points / edges / faces cannot be hidden yet: they stay, and the command says notSupported.",
  params: { scene: SCENE, layer: LAYER },
  run(ctx, a, comment) {
    const C = "selection.hide", scene = a.scene as Guid, layer = a.layer as string[], h = held(C, ctx, scene, layer), parts = h.sel.parts;
    const el = elementCall(ctx, C, "hide", h, {}, comment, parts.length > 0);
    if (el) call(ctx, el);
    if (parts.length) {
      for (const c of dropPartsCalls(ctx.reader, scene, layer, parts)) call(ctx, c);
      call(ctx, { name: "document.part.setProperty", args: { owner: h.sel.owner, parts: [...parts], name: "hidden", value: { value: true } } });
    }
  },
};

// 做成组件 / 创建父物体（部件引擎工单第 10 刀，2026-12-06 Claude Fable 5.2）：这一层选着的东西收进一个新的定义、原地摆一份。照旧只统筹，拼的都是现成的命令：
//   · 新的定义：选着图元 = 和这一层同一种几何类型（图元才放得进去）；只选着部件 = empty（和 part.createParent 原来一样）。
//   · 部件 → part.createParent（挪进去，GUID 不变，世界里不动）；一个部件都没选着 = part.addChild 建新的那一份。
//   · 图元 → 管那种几何的那一家的 separateElements（dest = 新的定义，route.down = 新的那一份的摆放）：哪些跟着走、原处留下什么由那一家定
//     （2026-12-06 Claude Fable 5.2；user：「整张被围住才带上」。原来是 duplicateElements 再 deleteElements：删除菜单的删法删边会带走旁边没选着的面，只选着边、点时面就没了）。
//   · 选区：这一层选着的直接部件换成新的那一份（图元在新的定义里选着，是管几何的那一家在 dest 里选上的）。
// 这种几何没有 separateElements = 图元不动、说一句 notSupported；部件也没选着 = 整条不做。
const CREATE_PARENT_CMD: ApiCommandSpec = {
  name: "selection.createParent",
  doc: "Makes what is selected in this layer a component (SketchUp's Make Component; with only parts selected: Unity's create empty parent): a new definition is made and placed in this layer; the selected parts are moved into it (part.createParent: they keep their guids and stay where they are in the world); the selected points / edges / faces are separated into it (the separate command of the layer's geometry type: what comes along and what stays is that geometry's rule; for a mesh, Blender's Separate). With elements selected the new definition is of the layer's geometry type, otherwise empty. Afterwards the new part is the layer's selected part.",
  params: {
    scene: SCENE, layer: LAYER,
    asset: { shape: { kind: "guid" }, doc: "The new definition's guid (not in this file yet)." },
    part: { shape: { kind: "string" }, doc: "The new part's guid (not in the layer's parts yet)." },
    name: { shape: { kind: "string" }, optional: true, doc: "The new definition's name (default: it has no name property)." },
    transform: { shape: TRANSFORM_SHAPE, optional: true, doc: "Where the new part is placed in this layer (default: at the layer's origin, not rotated or scaled). What goes into it stays where it was in the world." },
    dest: { shape: { kind: "list", of: { kind: "string" }, allowEmpty: true }, optional: true, doc: "The path of the layer that gets the new part instead of this layer (part guids from the scene's root; empty = the root); the new part stays where it is in the world (part.setParent). With the layer's own owner as dest: Blender's Separate (the new part is a sibling of the object being edited). Afterwards the new part is selected in dest and this layer has no selected parts. Default: this layer." },
    before: { shape: { kind: "string" }, optional: true, doc: "Only with dest: the part of dest the new part is put in front of (default: last)." },
  },
  run(ctx, a, comment) {
    const C = "selection.createParent", scene = a.scene as Guid, layer = a.layer as string[], h = held(C, ctx, scene, layer), parts = h.sel.parts;
    const dest = a.dest as string[] | undefined;
    if (dest === undefined && a.before !== undefined) cancel(C, "badArgs", {}, "before is only for dest");
    const to = dest === undefined ? null : selectionAt(ctx.reader, scene, dest);
    if (dest !== undefined && !to) cancel(C, "layerNotFound", { scene }, `the layer ${JSON.stringify(dest)} of scene ${scene} can't be reached`);
    // 路线在动手之前读（新的那一份还没有；它摆在这一层里，所以它到 dest 的路线 = 这一层到 dest 的路线）
    const route = dest === undefined ? null : routeBetween(C, ctx, rootOf(ctx.reader, scene), layer, dest);
    const asset = a.asset as Guid, part = a.part as string, t = a.transform as PlacementArg | undefined;
    const sep = elementCall(ctx, C, "separate", h, {}, comment, parts.length > 0);
    const elements = !!sep;
    const made = { asset, part, ...(a.name !== undefined ? { name: a.name as string } : {}), ...(t ? { transform: t as unknown as Json } : {}) };
    if (parts.length) call(ctx, { name: "part.createParent", args: { owner: h.sel.owner, parts: [...parts], ...made, ...(elements ? { geometryType: h.geometryType! } : {}) } });
    else call(ctx, { name: "part.addChild", args: { owner: h.sel.owner, geometryType: h.geometryType!, ...made } });
    if (elements) {
      const down: PlacementArg = { ...(t?.position ? { position: t.position } : {}), ...(t?.rotation ? { rotation: t.rotation } : {}), ...(t?.scale ? { scale: t.scale } : {}) };
      call(ctx, { name: sep.name, args: { ...(sep.args as { readonly [k: string]: Json }), dest: asset, ...(Object.keys(down).length ? { route: { down: [down] } as unknown as Json } : {}) } });
    }
    if (dest === undefined || !to || !route) { for (const c of replacePartsCalls(ctx.reader, scene, layer, [part], part)) call(ctx, c); return; }
    // 给了 dest（分离成同级的物体，2026-12-07 Claude Fable 5.2；user：「就是做组件，但是放在同层次而不是儿子」）：新的那一份换主人、世界里不动（part.setParent）；
    //   选区：这一层的直接部件清空，dest 那一层选上新的那一份。
    call(ctx, { name: "part.setParent", args: { owner: h.sel.owner, parts: [part], to: to.owner, ...(Object.keys(route).length ? { route: route as unknown as Json } : {}), ...(a.before !== undefined ? { before: a.before as string } : {}) } });
    for (const c of replacePartsCalls(ctx.reader, scene, layer, [], null)) call(ctx, c);
    for (const c of replacePartsCalls(ctx.reader, scene, dest, [part], part)) call(ctx, c);
  },
};

// 炸开（部件引擎工单第 10 刀）：只有部件有这条指令（part.explode）；选着的点、边、面不动、说一句 notSupported。这里多做的只有选区：
//   炸开的那几份从 Selection 里拿掉，换成炸出来的（出来的部件、装着几何的新子物体；抄进这一层自己的几何的图元由管几何的那一家选上）。
const EXPLODE_CMD: ApiCommandSpec = {
  name: "selection.explode",
  doc: "Explodes the parts selected in this layer (part.explode): what each one shows is put into this layer and the part is deleted. Selected points / edges / faces have no explode: they stay, and the command says notSupported. Afterwards what came out is selected instead of the exploded parts.",
  params: {
    scene: SCENE, layer: LAYER,
    partGuids: { shape: { kind: "list", of: { kind: "string" }, unique: true, allowEmpty: true }, doc: "The guids for the parts that come out (part.explode's guids): for each selected part in the order of the owner's parts list, one per part of the definition it places. The wrong count = nothing is done (needPartGuids says how many)." },
    childAssets: { shape: { kind: "list", of: { kind: "guid" }, unique: true }, optional: true, doc: "One per selected part (part.explode's childAssets): the guid for the new child that holds the geometry when this layer can't." },
    childParts: { shape: { kind: "list", of: { kind: "string" }, unique: true }, optional: true, doc: "One per selected part (goes with childAssets)." },
    weld: { shape: { kind: "number" }, optional: true, doc: "Weld distance, meters: afterwards the geometry that came out into this layer is welded onto the geometry that was already here (the weld command of the layer's geometry type; for a mesh, mesh.weldOnto): what came out is not welded with itself, what was here stays where it is. Not done (weldSkipped) when points / edges / faces of this layer were selected before, or when this geometry type has no weld. Default: no weld." },
  },
  run(ctx, a, comment) {
    const C = "selection.explode", scene = a.scene as Guid, layer = a.layer as string[], h = held(C, ctx, scene, layer), parts = h.sel.parts;
    if (h.rows) {
      const said: CommandComment = { code: "notSupported", instruction: "explode", geometryType: h.geometryType!, why: `${C}: ${h.geometryType} elements have no explode` };
      if (!parts.length) throw new CommandCanceled(said);
      comment(said);
    }
    const guids = a.partGuids as string[], childParts = (a.childParts as string[] | undefined) ?? [];
    call(ctx, { name: "part.explode", args: { owner: h.sel.owner, parts: [...parts], guids: [...guids], ...(a.childAssets !== undefined ? { childAssets: a.childAssets as Json } : {}), ...(a.childParts !== undefined ? { childParts: a.childParts as Json } : {}) } });
    const now = partsOf(ctx.reader, h.sel.owner), there = new Set(now === "unreadable" ? [] : now.map((x) => x.guid));
    for (const c of replacePartsCalls(ctx.reader, scene, layer, [...guids, ...childParts].filter((g) => there.has(g)), null)) call(ctx, c);
    // 自动焊接（2026-12-07 Claude Fable 5.2；user：「炸开的时候加一个马后炮就是自动焊接」「只焊接两个被合并物体之间的」）：炸出来、抄进这一层自己的几何的图元
    //   = 现在这一层选着的图元（管几何的那一家选上的）。炸开之前这一层就选着图元 = 分不出哪些是炸出来的，不焊、说一句。
    if (a.weld !== undefined) {
      const sel = selectionAt(ctx.reader, scene, layer), any = !!sel && sel.point.length + sel.edge.length + sel.face.length > 0;
      const t = any ? GEOMETRY_TYPES.of(ctx.reader, sel!.owner) : undefined, name = t && t !== "unknown" ? ctx.geometryCommand(t.name, "weldElements") : undefined;
      if (h.rows || (any && !name)) comment({ code: "weldSkipped", why: h.rows ? `${C}: points / edges / faces were selected before, what came out can't be told apart` : `${C}: this geometry type has no weld` });
      else if (any && name) call(ctx, { name, args: { guid: sel!.owner, ...rowArgs({ points: sel!.point, edges: sel!.edge, faces: sel!.face }), distance: a.weld as number } });
    }
  },
};

export const SELECTION_COMMANDS: readonly ApiCommandSpec[] = Object.freeze([TRANSFORM_CMD, DUPLICATE_CMD, DELETE_CMD, HIDE_CMD, CREATE_PARENT_CMD, EXPLODE_CMD]);
