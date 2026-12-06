// src/systems/selection-broadcasting/commands.ts —— 四条对 Selection 的指令：变换、多来一份、删除、藏。
// created 2026-12-05 by Claude Fable 5.2（部件引擎工单第 5 刀；提案 ai-docs/20261205-selection-broadcasting-interface-proposal.md）。
//
// 每条命令只做三步：
//   ① 问「选」这一层的 Selection 里有哪些直接部件、哪些图元（../select 的 selectionAt）；
//   ② 部件交给部件引擎的命令，图元照这一层的几何类型交给管那种几何的引擎的命令（哪一条问 API 的登记）；
//   ③ 让「选」把 Selection 改对（删掉的、藏起来的拿掉；多来的那一份选上）。
// 这里没有算术，也没有哪一种几何的知识：选着的点、边、面的行号原样交过去；一块变换原样交过去。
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
import { TRANSFORM_SHAPE, VEC3_SHAPE } from "../api/transform-shape.ts";
import { dropPartsCalls, replacePartsCalls, selectionAt, type LayerSelection } from "../select/index.ts";

type Instruction = "transform" | "duplicate" | "delete" | "hide";
type Rows = { readonly points: readonly number[]; readonly edges: readonly number[]; readonly faces: readonly number[] };

// ---- 路由 ----
// 部件（这一层选着的直接部件）→ 部件引擎 / 文件模型 API 的部件清单那几条，永远有；写在下面各条命令里。
// 图元 → 看这一层摆的那个定义的几何类型的名字，问 API 的登记「这种几何类型的这件事叫哪条命令」（ctx.geometryCommand；管那种几何的那一家在自己的模块上声明的）。
//   没有哪一家声明 = 这种几何没有这条指令。参数怎么拼是定死的（src/systems/api/registry.ts 的 GeometryInstruction）：{ guid, points?, edges?, faces?, …这条指令自己的 }。
// 加一家引擎（硬表面）= 那一家在自己的模块上声明，这里不用改（部件引擎工单第 8 刀，2026-12-06 Claude Fable 5.2：原来这里的一张表搬成了自由建模的声明）。
const INSTRUCTION: { readonly [K in Instruction]: GeometryInstruction } = { transform: "transformElements", duplicate: "duplicateElements", delete: "deleteElements", hide: "hideElements" };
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

const DUPLICATE_CMD: ApiCommandSpec = {
  name: "selection.duplicate",
  doc: "Duplicates what is selected in this layer, in place; afterwards the copies are selected instead of the originals (as in Blender). Selected parts go to part.duplicate, selected points / edges / faces to the duplicate command of the layer's geometry type (mesh.duplicate).",
  params: {
    scene: SCENE, layer: LAYER,
    partGuids: { shape: { kind: "list", of: { kind: "string" }, unique: true, allowEmpty: true }, optional: true, doc: "The guids of the copied parts: one per selected part of this layer, in the order of the owner's parts list. The wrong count = nothing is done (needPartGuids says how many)." },
  },
  run(ctx, a, comment) {
    const C = "selection.duplicate", scene = a.scene as Guid, layer = a.layer as string[], h = held(C, ctx, scene, layer);
    const guids = (a.partGuids as string[] | undefined) ?? [], parts = h.sel.parts;
    if (guids.length !== parts.length) cancel(C, "needPartGuids", { count: parts.length }, `${parts.length} parts are selected, partGuids has ${guids.length}`);
    const el = elementCall(ctx, C, "duplicate", h, {}, comment, parts.length > 0);
    if (el) call(ctx, el);
    if (parts.length) {
      call(ctx, { name: "part.duplicate", args: { owner: h.sel.owner, parts: [...parts], guids: [...guids] } });
      const active = h.sel.activePart === null ? null : guids[parts.indexOf(h.sel.activePart)];
      for (const c of replacePartsCalls(ctx.reader, scene, layer, guids, active)) call(ctx, c);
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

export const SELECTION_COMMANDS: readonly ApiCommandSpec[] = Object.freeze([TRANSFORM_CMD, DUPLICATE_CMD, DELETE_CMD, HIDE_CMD]);
