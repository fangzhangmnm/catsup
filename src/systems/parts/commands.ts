// src/systems/parts/commands.ts —— 部件引擎的十条命令（第九、十条 = 原点复位 part.reset_origin、应用缩放 part.apply_scale，2026-12-06 Claude Opus 5.5；第八条 = 合并进这一个 part.join，2026-12-06 Claude Opus 5.5；第七条 = 炸开 part.explode，第 10 刀，2026-12-06 Claude Fable 5.2；第六条 = 改原点 part.set_origin，第 8 刀，2026-12-06 Claude Fable 5.2）；前五条：挪转缩（part.transform；会让部件带切变的缩放拒，第 6 刀）、多摆一份（part.duplicate；给了 dest = 摆进另一个主人，第 9 刀）、创建父物体（part.create_parent）、做成唯一（part.make_unique）、
//   新建子物体（part.add_child；第 7 刀，2026-12-06 Claude Opus 5.5）；顶替父物体（part.replace_parent，2026-12-17 Claude Opus 5.5）。
// created 2026-12-05 by Claude Opus 5.5（部件引擎工单第 3 刀；工单 ai-docs/20261204-part-engine-workorder.md）。
// 系统层的命令：登记在 APIRegistry（src/systems/api/），拿到的只有读的入口和「叫一条已登记的命令」，写只经文件模型 API（document.*）。
// 不碰浏览器、不 import 用户态、不拿元婴的写入口（守卫在 test/part-engine.test.ts）。
//
// 每条命令先把要用到的全部查一遍（主人在、部件在主人的清单里、新的 GUID 没人用、摆放读得懂），查不过 = 抛 CommandCanceled（一格没写，说一句）；
//   查过了才开始叫文件模型 API。先查是为了说得出是哪一样不对；被叫的那一条还是说了「做不了」= 外面这一条跟着整条不做（下面的 call）。
// 摆放只改 transform 这个块里认识的三个键（position、rotation、scale），块里别的键原样留着（rotation 里面同样只动 axis、angle）。
//   部件没有自己的摆放（用的是它摆的那个定义自己的）= 照定义自己的那一块改，写成这个部件的覆盖。
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import type { AssetDoc, Guid } from "../../document-model/asset-workpiece/index.ts";
import { copyJson, type Json } from "../../document-model/undo/index.ts";
import { partsOf, type PartItem } from "../../document-model/expansion/index.ts";
import { TRANSFORM, parseTransform, placementValue } from "../../document-model/expansion/placement.ts";
import { defineCommand, type ApiCommandMap, type CallResult, type CommandContext, type CommandMapOf, type GeometryCommandName, type GeometryInstruction, type GeometryInstructionArgsMap } from "../api/registry.ts";
import type { Param } from "../api/parameter-schema.ts";
import { PLACEMENT_SCHEMA, ROUTE_SCHEMA, TRANSFORM_SCHEMA, VEC3_SCHEMA, type PlacementArg, type RouteArg, type TransformArg, type Vec3Arg } from "../api/transform-schema.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";
import { ARRIVAL_OPTIONS, announceFacesArrived, checkArrivalOptions } from "../api/faces-arrived.ts";
import { IDENTITY, axisAngleOf, fold, originMoved, overParent, rotationOf, underParent, type Fold, type Mat3, type Placement, type Vec3 } from "./placement-math.ts";

type Dict = { readonly [k: string]: Json };
const isObj = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);

function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never {
  throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` });
}

/** 叫一条命令；那一条没做 = 外面这一条跟着不做（抛它说的那一句：APIRegistry 把这一条退回去、说那一句）。 */
function call<N extends keyof ApiCommandMap>(ctx: CommandContext, name: N, args: ApiCommandMap[N]): unknown {
  return outOf(ctx.call(name, args));
}
function outOf(r: CallResult): unknown {
  if (!r.done) throw new CommandCanceled(r.said);
  return r.out;
}
/** 同 call，叫的是 ctx.geometryCommand 交回的那条命令：参数 = 那件事定死的那一份。 */
function callGeometry<W extends GeometryInstruction>(ctx: CommandContext, name: GeometryCommandName<W>, args: GeometryInstructionArgsMap[W]): unknown {
  return outOf(ctx.call(name, args));
}

// ---- 读 ----
/** 主人的部件清单；主人不在 = assetNotFound；清单读不懂 = partsUnreadable。 */
function listOf(cmd: string, ctx: CommandContext, owner: Guid, what = "owner"): readonly PartItem[] {
  if (!ctx.reader.has(owner)) cancel(cmd, "assetNotFound", { guid: owner }, `${what} ${owner} is not there`);
  const L = partsOf(ctx.reader, owner);
  if (L === "unreadable") cancel(cmd, "partsUnreadable", { owner }, `the parts of ${what} ${owner} can't be read`);
  return L;
}
/** 给的几个部件在主人清单里的样子，照给的先后；有一个不在 = partNotInOwner；清单里同一个 guid 两次 = partsUnreadable。 */
function itemsOf(cmd: string, L: readonly PartItem[], owner: Guid, ids: readonly string[]): PartItem[] {
  const at = new Map<string, PartItem>();
  for (const it of L) { if (at.has(it.guid)) cancel(cmd, "partsUnreadable", { owner }, `part ${it.guid} is in the parts of ${owner} twice`); at.set(it.guid, it); }
  return ids.map((id) => at.get(id) ?? cancel(cmd, "partNotInOwner", { part: id, owner }, `part ${id} is not in the parts of ${owner}`));
}
/** 一个部件现在用的那一块摆放（它自己的覆盖，没有 = 它摆的那个定义自己的；都没有 = undefined）。 */
function blockOf(ctx: CommandContext, it: PartItem): Json | undefined {
  const own = (ctx.reader.find(it.asset.ref, []) as AssetDoc | undefined)?.[TRANSFORM];
  return placementValue(it.override, own);
}
/** 一块摆放 → 算术用的样子。读不懂 = transformUnreadable（不当成没写：不替人修）。 */
function placementOf(cmd: string, part: string, block: Json | undefined): Placement {
  if (block === undefined) return { p: [0, 0, 0], R: IDENTITY, S: [1, 1, 1] };
  const t = parseTransform(block);
  if (!t) cancel(cmd, "transformUnreadable", { part }, `the transform of part ${part} can't be read`);
  if (t.rotation && t.rotation.axis.every((x) => x === 0)) cancel(cmd, "transformUnreadable", { part }, `the rotation axis of part ${part} is zero`);
  return { p: t.position ?? [0, 0, 0], R: t.rotation ? rotationOf(t.rotation.axis, t.rotation.angle) : IDENTITY, S: t.scale ?? [1, 1, 1] };
}
/** 把算出来的几样写回这一块：只换给了的键，别的键（连 rotation 里面别的键）原样留着。 */
function writeBlock(block: Json | undefined, p: Vec3, R: Mat3 | null, S: Vec3 | null): Dict {
  const out: { [k: string]: Json } = isObj(block) ? { ...(copyJson(block, "part: transform") as Dict) } : {};   // 抄一份：原来那一块是文档里的值，文档一写它就不作数了（交出去的调用要等前面几条写完才跑）
  out.position = [p[0], p[1], p[2]];
  if (R) { const { axis, angle } = axisAngleOf(R); out.rotation = { ...(isObj(out.rotation) ? out.rotation : {}), axis, angle }; }
  if (S) out.scale = [S[0], S[1], S[2]];
  return out;
}

// ---- 参数里的一块变换 ----
const vec3Schema = VEC3_SCHEMA, transformSchema = TRANSFORM_SCHEMA;   // 三条变换的命令共用的 schema（src/systems/api/transform-schema.ts）
const OWNER = { schema: { kind: "guid" }, doc: "The asset whose parts list is edited." } as const satisfies Param;
const PARTS_P = { schema: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." } as const satisfies Param;

function zeroAxis(cmd: string, t: TransformArg | PlacementArg | undefined): void {
  if (t?.rotation && t.rotation.axis.every((x) => x === 0)) cancel(cmd, "badArgs", {}, "rotation.axis is zero");
  if (t && "scale_axes_rotation" in t && t.scale_axes_rotation && t.scale_axes_rotation.axis.every((x) => x === 0)) cancel(cmd, "badArgs", {}, "scale_axes_rotation.axis is zero");
}

/** 一个新的空定义的 property：几何类型 + 可以不给的名字（创建父物体、新建子物体共用）。 */
function newDefinitionProperties(geometryType: string, name: unknown): { [k: string]: Json } {
  const properties: { [k: string]: Json } = { geometry_type: { value: geometryType } };
  if (typeof name === "string") properties.name = { value: name };
  return properties;
}
/** 一份摆放（PlacementArg）写成部件的覆盖：不挪不转不缩 = 不写（交回 null）。 */
function overrideOf(t: PlacementArg | undefined): { [k: string]: Json } | null {
  if (!t || !(t.position || t.rotation || t.scale)) return null;
  return { [TRANSFORM]: writeBlock(undefined, t.position ?? [0, 0, 0], t.rotation ? rotationOf(t.rotation.axis, t.rotation.angle) : null, t.scale ?? null) };
}

// ---- 六条 ----
const TRANSFORM_CMD = defineCommand({
  name: "part.transform",
  doc: "Moves, rotates and scales the given parts in their owner, like Blender's object transform: first scale along the owner's axes, then rotate, then move, all about pivot. Rotation and scale are applied to each part's own rotation and scale. A placement can't hold a shear: a non-uniform scale along axes tilted against a part's own axes is refused (wouldShear), nothing is done; give scale_axes_rotation to scale along other axes than the owner's. A part with no transform of its own gets one, starting from the transform of the asset it places.",
  params: {
    owner: OWNER, parts: PARTS_P,
    transform: { schema: transformSchema, doc: "What to do; a key left out is not done." },
    pivot: { schema: vec3Schema, optional: true, doc: "The center for the scale and the rotation, in the owner's coordinates (default: the owner's origin)." },
  },
  run(ctx, a) {
    const C = "part.transform", owner = a.owner, ids = a.parts, t = a.transform;
    zeroAxis(C, t);
    if (t.scale && t.scale.some((x) => x === 0)) cancel(C, "badArgs", {}, "a scale of 0 can't be undone");
    const items = itemsOf(C, listOf(C, ctx, owner), owner, ids);
    if (!t.translation && !t.rotation && !t.scale) return;
    const f: Fold = { center: a.pivot ?? [0, 0, 0], scale: t.scale ?? null, scaleFrame: t.scale && t.scale_axes_rotation ? rotationOf(t.scale_axes_rotation.axis, t.scale_axes_rotation.angle) : null, rotation: t.rotation ? rotationOf(t.rotation.axis, t.rotation.angle) : null, move: t.translation ?? null };
    const values = items.map((it) => {
      const block = blockOf(ctx, it), pl = placementOf(C, it.guid, block), r = fold(pl, f);
      if (r === "shear") cancel(C, "wouldShear", { part: it.guid }, `this scale would shear part ${it.guid} (its axes are tilted against the axes of the scale); a placement can't hold a shear`);
      return writeBlock(block, r.p, r.R, r.S);
    });
    call(ctx, "document.part.set_property", { owner, parts: ids, property: TRANSFORM, values });
  },
});

// 多摆一份；给了 dest = 摆进另一个主人（部件引擎工单第 9 刀，2026-12-06 Claude Fable 5.2；user 12-06：不立拷贝系统，duplicate 加 dest，名字和 Blender 对齐）。
//   同一份文件里部件照 GUID 指着定义，换一个主人摆不用抄任何定义：在 dest 的部件清单里 document.part.add（同一个定义、同样的覆盖、新的 GUID）。
//   世界里不动：顺着 route 一层一层折（算术在 placement-math.ts 的 overParent / underParent）；折不成（要切变、要镜像、缩放有 0）= 拒，和 part.create_parent 同一条。
//   route 没有一段 = 两个主人的坐标是同一个：覆盖原样抄，一格不重写。会摆出圈（dest 就是摆的那个定义，或者在它里面）= 拒。
const placementArg = (cmd: string, where: string, t: PlacementArg): Placement => {
  if (t.rotation && t.rotation.axis.every((x) => x === 0)) cancel(cmd, "badArgs", {}, `${where}: rotation.axis is zero`);
  return { p: t.position ?? [0, 0, 0], R: t.rotation ? rotationOf(t.rotation.axis, t.rotation.angle) : IDENTITY, S: t.scale ?? [1, 1, 1] };
};
const DUPLICATE_CMD = defineCommand({
  name: "part.duplicate",
  doc: "Places each of the given parts once more: the same asset, the same overrides, a new guid. Without dest: in the same owner, each copy right after its original. With dest (as Blender's duplicate takes a destination): the copies go last in dest's parts, in the given order, and stay where the originals are in the world — route says how to get from the owner's layer to dest's layer. Refused when a copy can't stay in place (it would need a shear, a mirror, or a scale of 0: cannotKeepPlace) or when dest is, or is inside, an asset being placed (wouldLoop).",
  params: {
    owner: OWNER, parts: PARTS_P,
    new_parts: { schema: { kind: "list", of: { kind: "string" }, unique: true }, doc: "The copies' guids, one per part in the same order (not in the owner's parts yet; with dest: not in dest's parts yet)." },
    dest: { schema: { kind: "guid" }, optional: true, doc: "The asset whose parts list gets the copies (default: the owner itself)." },
    route: { schema: ROUTE_SCHEMA, optional: true, doc: "Only with dest: the way from the owner's layer to dest's layer (default: both have the same coordinates)." },
  },
  run(ctx, a) {
    const C = "part.duplicate", owner = a.owner, ids = a.parts, news = a.new_parts, dest = a.dest, route = a.route;
    if (news.length !== ids.length) cancel(C, "badArgs", {}, "new_parts is a list as long as parts");
    if (dest === undefined && route !== undefined) cancel(C, "badArgs", {}, "route is only for dest");
    const L = listOf(C, ctx, owner), items = itemsOf(C, L, owner, ids);
    const into = dest === undefined ? L : listOf(C, ctx, dest, "dest"), there = new Set(into.map((x) => x.guid));
    for (const n of news) if (there.has(n)) cancel(C, "partAlreadyInOwner", { part: n, owner: dest ?? owner }, `part ${n} is already in the parts of ${dest ?? owner}`);
    if (dest === undefined) {
      items.forEach((it, i) => {
        const now = listOf(C, ctx, owner), k = now.findIndex((x) => x.guid === it.guid), next = now[k + 1];
        call(ctx, "document.part.add", { owner, entry: { guid: news[i], asset: it.asset.ref, ...(it.override && Object.keys(it.override).length ? { override: it.override } : {}) }, ...(next ? { before: next.guid } : {}) });
      });
      return;
    }
    for (const it of items) if (it.asset.ref === dest || ctx.parts.reaches(it.asset.ref, dest)) cancel(C, "wouldLoop", { part: it.guid, dest }, `part ${it.guid} places ${it.asset.ref}, and ${dest} is that asset or inside it`);
    const ups = (route?.up ?? []).map((t, i) => placementArg(C, `route.up[${i}]`, t)), downs = (route?.down ?? []).map((t, i) => placementArg(C, `route.down[${i}]`, t));
    const steps = [...(route?.up ?? []), ...(route?.down ?? [])], turns = steps.some((t) => t.rotation), scales = steps.some((t) => t.scale);
    const overrides = items.map((it) => {
      if (!steps.length) return it.override;
      const block = blockOf(ctx, it);
      let pl: Placement = placementOf(C, it.guid, block);
      const keep = (r: Placement | null): Placement => r ?? cancel(C, "cannotKeepPlace", { part: it.guid }, `part ${it.guid} can't stay where it is in ${dest} (it would need a shear, a mirror, or a scale of 0)`);
      for (const u of ups) pl = keep(overParent(u, pl));
      for (const d of downs) pl = keep(underParent(d, pl));
      return { ...(it.override ?? {}), [TRANSFORM]: writeBlock(block, pl.p, turns ? pl.R : null, scales ? pl.S : null) };   // 路线上没有转 = 旋转原样、没有缩 = 缩放原样（不重新折一遍）
    });
    items.forEach((it, i) => {
      const ov = overrides[i];
      call(ctx, "document.part.add", { owner: dest, entry: { guid: news[i], asset: it.asset.ref, ...(ov && Object.keys(ov).length ? { override: ov } : {}) } });
    });
  },
});

// 换主人，世界里不动（2026-12-06，Claude Fable 5.2；层级窗口里拖一行到别的行上；讨论 ai-docs/talks/20261206-hierarchy-window-architecture.md）。
//   名字照 Blender 的 Parent Set（Keep Transform）。做法和 part.duplicate 带 dest 是同一条路线、同一份算术，只是不多摆一份：
//   document.part.set_owner（GUID 不变、里面的东西不动），再把顺着 route 折出来的摆放写成这个部件的覆盖；给了 before = 再排到那一个前面。
//   「世界里不动」是对 route 说的那一条路说的：原来的主人别处也有人摆着 = 那几处一起少掉这一份（文件模型 API 的 setOwner 本来的意思）。
const SET_PARENT_CMD = defineCommand({
  name: "part.set_parent",
  doc: "Moves the given parts into another owner's parts list, keeping their guids, and they stay where they are in the world (as Blender's Parent Set with Keep Transform): route is the way from the owner's layer to the new owner's layer, the same as part.duplicate's. They go last in the new owner's parts in the given order, or just before `before`. Refused when a part places the new owner or something it is inside (wouldLoop), or can't stay in place (cannotKeepPlace: it would need a shear, a mirror, or a scale of 0). Every other place the old owner is placed loses these parts too.",
  params: {
    owner: OWNER, parts: PARTS_P,
    new_owner: { schema: { kind: "guid" }, doc: "The new owner (not the current one)." },
    route: { schema: ROUTE_SCHEMA, optional: true, doc: "The way from the owner's layer to the new owner's layer (default: both have the same coordinates)." },
    before: { schema: { kind: "string" }, optional: true, doc: "A part in the new owner's parts: the moved parts go just before it (default: last)." },
  },
  run(ctx, a) {
    const C = "part.set_parent", owner = a.owner, ids = a.parts, to = a.new_owner, route = a.route, before = a.before;
    if (to === owner) cancel(C, "badArgs", {}, "new_owner is the current owner (to change the order, use document.part.reorder)");
    const L = listOf(C, ctx, owner), items = itemsOf(C, L, owner, ids), into = listOf(C, ctx, to, "new_owner"), there = new Set(into.map((x) => x.guid));
    for (const it of items) if (there.has(it.guid)) cancel(C, "partAlreadyInOwner", { part: it.guid, owner: to }, `part ${it.guid} is already in the parts of ${to}`);
    if (before !== undefined && !there.has(before)) cancel(C, "partNotInOwner", { part: before, owner: to }, `before ${before} is not in the parts of ${to}`);
    for (const it of items) if (it.asset.ref === to || ctx.parts.reaches(it.asset.ref, to)) cancel(C, "wouldLoop", { part: it.guid, dest: to }, `part ${it.guid} places ${it.asset.ref}, and ${to} is that asset or inside it`);
    const ups = (route?.up ?? []).map((t, i) => placementArg(C, `route.up[${i}]`, t)), downs = (route?.down ?? []).map((t, i) => placementArg(C, `route.down[${i}]`, t));
    const steps = [...(route?.up ?? []), ...(route?.down ?? [])], turns = steps.some((t) => t.rotation), scales = steps.some((t) => t.scale);
    // 先全部算好（读出来的清单项，下面一写就不作数了）
    const moved = items.map((it) => {
      if (!steps.length) return null;   // 两个主人的坐标是同一个：摆放一格不重写
      const block = blockOf(ctx, it);
      let pl: Placement = placementOf(C, it.guid, block);
      const keep = (r: Placement | null): Placement => r ?? cancel(C, "cannotKeepPlace", { part: it.guid }, `part ${it.guid} can't stay where it is in ${to} (it would need a shear, a mirror, or a scale of 0)`);
      for (const u of ups) pl = keep(overParent(u, pl));
      for (const d of downs) pl = keep(underParent(d, pl));
      return writeBlock(block, pl.p, turns ? pl.R : null, scales ? pl.S : null);
    });
    const movedIds = items.map((x) => x.guid);
    for (const g of movedIds) call(ctx, "document.part.set_owner", { owner, part: g, new_owner: to });
    movedIds.forEach((g, i) => { const m = moved[i]; if (m) call(ctx, "document.part.set_property", { owner: to, parts: [g], property: TRANSFORM, values: [m] }); });
    if (before !== undefined) for (const g of movedIds) call(ctx, "document.part.reorder", { owner: to, part: g, before });
  },
});

const CREATE_PARENT_CMD = defineCommand({
  name: "part.create_parent",
  doc: "Makes a new definition with no geometry yet (of geometry type empty, or the one given), places it in the owner where the first of the given parts was (in the owner's order), and moves the given parts into it in their order; nothing moves in the world. One part = create an empty parent; several = make the selected parts a component.",
  params: {
    owner: OWNER, parts: PARTS_P,
    new_asset: { schema: { kind: "guid" }, doc: "The new definition's guid (not in this file yet)." },
    new_part: { schema: { kind: "string" }, doc: "The new part's guid (not in the owner's parts yet)." },
    name: { schema: { kind: "string" }, optional: true, doc: "The new definition's name (default: it has no name property)." },
    placement: { schema: PLACEMENT_SCHEMA, optional: true, doc: "Where the new parent is placed in the owner (default: at the owner's origin, not rotated or scaled). The moved parts' transforms are changed so they stay where they were." },
    geometry_type: { schema: { kind: "string" }, optional: true, doc: "The new definition's geometry type (default \"empty\"); written as given, like part.add_child's." },
  },
  run(ctx, a) {
    const C = "part.create_parent", owner = a.owner, ids = a.parts, asset = a.new_asset, part = a.new_part, t = a.placement;
    zeroAxis(C, t);
    const L = listOf(C, ctx, owner);
    itemsOf(C, L, owner, ids);
    if (ctx.reader.has(asset)) cancel(C, "guidAlreadyUsed", { guid: asset }, `guid ${asset} is already there`);
    if (L.some((x) => x.guid === part) || ids.includes(part)) cancel(C, "partAlreadyInOwner", { part, owner }, `part ${part} is already in the parts of ${owner}`);
    const picked = new Set(ids), ordered = L.filter((x) => picked.has(x.guid));
    // 换到新父亲底下的摆放：新父亲不转不缩不挪 = 原样（不用写）；别的 = 新父亲的逆 × 原来的，带切变 = 做不到
    let moved: Dict[] | null = null;
    if (t && (t.position || t.rotation || t.scale)) {
      const P: Placement = { p: t.position ?? [0, 0, 0], R: t.rotation ? rotationOf(t.rotation.axis, t.rotation.angle) : IDENTITY, S: t.scale ?? [1, 1, 1] };
      moved = ordered.map((it) => {
        const block = blockOf(ctx, it), r = underParent(P, placementOf(C, it.guid, block));
        if (!r) cancel(C, "cannotKeepPlace", { part: it.guid }, `part ${it.guid} can't stay where it is under a parent placed like this (it would need a shear, a mirror, or a scale of 0)`);
        return writeBlock(block, r.p, t.rotation ? r.R : null, t.scale ? r.S : null);   // 新父亲不转 = 孩子的旋转原样（算出来也一样，不重新折一遍）；不缩 = 缩放原样
      });
    }
    call(ctx, "document.asset.add", { asset: asset, type: "definitions", properties: newDefinitionProperties((a.geometry_type) ?? "empty", a.name) });
    const ov = overrideOf(t), parentPart = { guid: part, asset, ...(ov ? { override: ov } : {}) };
    const movedIds = ordered.map((x) => x.guid);   // 先记下来：下面一写，清单里读出来的那几项就不是现在的了（第 10 刀开着开发检查跑出来的）
    call(ctx, "document.part.add", { owner, entry: parentPart, before: movedIds[0] });
    for (const g of movedIds) call(ctx, "document.part.set_owner", { owner, part: g, new_owner: asset });
    if (moved) call(ctx, "document.part.set_property", { owner: asset, parts: movedIds, property: TRANSFORM, values: moved });
  },
});

// 顶替父物体（2026-12-17，Claude Opus 5.5；顶替父物体工单第 1 刀，定义 = ai-docs/20261217-replace-parent-workorder.md 第三节）：
//   part（摆着 C）升到它的主人 P 的位置，P 变成 C 的孩子；P 的几何、P 的别的孩子都留在 P 里，不搬几何。两种：
//   · P 摆在 owner 里的 parent_part 那一份：C 那一份挪进 owner、排在 P 原来的位置，摆放 = P 的 × C 的；P 那一份挪进 C，摆放 = C 的逆。两份的 GUID 都不变，世界里不动。
//     先挪 C、再挪 P（反过来会绕成圈）。
//   · P 没有人摆着（场景的根；这里不认识编辑器场景，改指归叫的人）：C 那一份删掉，C 里多一份 P（GUID = new_parent_part），摆放 = C 的逆。
//     C 不再有摆放：它定义自己的 transform 也拿掉；别处靠那一块摆着它的部件先抄成自己的覆盖，那里不动。
//   部件清单属于定义：P、C 别处也有人摆着 = 那几处跟着变，说一句 sharedDefinitionsChanged（带几处）。
const REPLACE_PARENT_CMD = defineCommand({
  name: "part.replace_parent",
  doc: "Swaps a part with the definition it is in: the asset the part places (the child) takes the place of `parent`, and parent becomes a part of the child. No geometry is moved; parent keeps its geometry and its other parts. With owner and parent_part (the part of owner that places parent): the child's part goes into owner's parts where parent_part was, parent_part goes last into the child's parts, both keep their guids, and nothing moves in the world. With new_parent_part instead (no part places parent: it is the root of a scene): the child's part is deleted, the child is left with no placement (its own transform property is removed), and parent is placed in the child by a new part with that guid; only the relative placement is kept, and pointing the scene at the new root is the caller's. Every other place that parent or the child is placed changes too (sharedDefinitionsChanged says how many). Refused when parent would still contain the child (wouldLoop) or when a placement can't be kept (cannotKeepPlace: it would need a shear, a mirror, or a scale of 0).",
  params: {
    parent: { schema: { kind: "guid" }, doc: "The definition whose parts list holds the part." },
    part: { schema: { kind: "string" }, doc: "The part that takes the parent's place (in parent's parts)." },
    owner: { schema: { kind: "guid" }, optional: true, doc: "The asset whose parts list holds parent_part (goes with parent_part)." },
    parent_part: { schema: { kind: "string" }, optional: true, doc: "The part of owner that places parent." },
    new_parent_part: { schema: { kind: "string" }, optional: true, doc: "Instead of owner and parent_part: the guid of the new part that places parent in the child (not in the child's parts yet)." },
  },
  run(ctx, a, comment) {
    const C = "part.replace_parent", P = a.parent, part = a.part, G = a.owner, up = a.parent_part, fresh = a.new_parent_part;
    if ((G === undefined) !== (up === undefined) || (G === undefined) === (fresh === undefined)) cancel(C, "badArgs", {}, "give owner and parent_part, or new_parent_part alone");
    const L = listOf(C, ctx, P, "parent"), [it] = itemsOf(C, L, P, [part]), child = it.asset.ref;
    listOf(C, ctx, child, "the placed asset");
    for (const x of L) if (x.guid !== part && (x.asset.ref === child || ctx.parts.reaches(x.asset.ref, child))) cancel(C, "wouldLoop", { part: x.guid, dest: child }, `part ${x.guid} of ${P} also places ${child} or something that contains it`);
    const keep = (r: Placement | null, g: string): Placement => r ?? cancel(C, "cannotKeepPlace", { part: g }, `part ${g} can't keep its place (it would need a shear, a mirror, or a scale of 0)`);
    const block = blockOf(ctx, it), Tc = placementOf(C, part, block);
    const back = keep(underParent(Tc, { p: [0, 0, 0], R: IDENTITY, S: [1, 1, 1] }), up ?? fresh!);
    const rowsOf = (asset: Guid): number => ctx.dependency.usedBy(asset).reduce((n, u) => { const l = partsOf(ctx.reader, u.guid); return n + (l === "unreadable" ? 0 : l.filter((x) => x.asset.ref === asset).length); }, 0);
    const elsewhere = rowsOf(P) + rowsOf(child) - 1 - (G === undefined ? 0 : 1);
    if (G !== undefined) {
      const [top] = itemsOf(C, listOf(C, ctx, G), G, [up!]);
      if (top.asset.ref !== P) cancel(C, "badArgs", {}, `part ${up} of ${G} does not place ${P}`);
      const topBlock = blockOf(ctx, top), n = keep(overParent(placementOf(C, up!, topBlock), Tc), part);
      const raised = writeBlock(block, n.p, n.R, n.S), lowered = writeBlock(topBlock, back.p, back.R, back.S);
      call(ctx, "document.part.set_owner", { owner: P, part, new_owner: G });
      call(ctx, "document.part.reorder", { owner: G, part, before: up! });
      call(ctx, "document.part.set_property", { owner: G, parts: [part], property: TRANSFORM, values: [raised] });
      call(ctx, "document.part.set_owner", { owner: G, part: up!, new_owner: child });
      call(ctx, "document.part.set_property", { owner: child, parts: [up!], property: TRANSFORM, values: [lowered] });
    } else {
      const ownBlock = (ctx.reader.find(child, []) as AssetDoc | undefined)?.[TRANSFORM], own = ownBlock === undefined ? undefined : copyJson(ownBlock, "part.replace_parent: transform");
      call(ctx, "document.part.delete", { owner: P, parts: [part] });
      if (own !== undefined) {
        const lean = ctx.dependency.usedBy(child).map((u) => { const l = partsOf(ctx.reader, u.guid); return { owner: u.guid, parts: l === "unreadable" ? [] : l.filter((x) => x.asset.ref === child && !(x.override && TRANSFORM in x.override)).map((x) => x.guid) }; });
        for (const u of lean) if (u.parts.length) call(ctx, "document.part.set_property", { owner: u.owner, parts: u.parts, property: TRANSFORM, value: own });
        call(ctx, "document.asset.delete_property_values", { asset: child, at: [], ids: [TRANSFORM] });
      }
      call(ctx, "document.part.add", { owner: child, entry: { guid: fresh!, asset: P, override: { [TRANSFORM]: writeBlock(undefined, back.p, back.R, back.S) } } });
    }
    if (elsewhere > 0) comment({ code: "sharedDefinitionsChanged", count: elsewhere, why: `${C}: ${P} and ${child} are also placed in ${elsewhere} other places, which changed too` });
  },
});

const MAKE_UNIQUE_CMD = defineCommand({
  name: "part.make_unique",
  doc: "Copies the one asset the given parts place to a new guid and makes those parts place the copy. What that asset owns (points at with { own }, level after level; document.dependency.ownClosure lists it) is copied along, each to the new guid given in owned, and the copy owns the copies; if owned leaves one out nothing is done (ownedNotCopied names what is missing).",
  params: {
    owner: OWNER, parts: PARTS_P, new_asset: { schema: { kind: "guid" }, doc: "The new guid for the copy." },
    owned: { schema: { kind: "map", keys: "string", of: { kind: "guid" }, allowEmpty: true }, optional: true, doc: "Old guid to new guid for each thing the asset owns (default: none)." },
  },
  run(ctx, a) {
    const C = "part.make_unique", owner = a.owner, ids = a.parts, guid = a.new_asset;
    const assets = new Set(itemsOf(C, listOf(C, ctx, owner), owner, ids).map((it) => it.asset.ref));
    if (assets.size !== 1) cancel(C, "partsPlaceDifferentAssets", {}, "the parts don't all place the same thing");
    const asset = [...assets][0];
    if (!ctx.reader.has(asset)) cancel(C, "assetNotFound", { guid: asset }, `the parts place ${asset}, which is not there`);
    if (ctx.reader.has(guid)) cancel(C, "guidAlreadyUsed", { guid }, `guid ${guid} is already there`);
    // 绘制工单第 9 刀（2026-12-10）：抄一组（归属的引用指着的东西跟着抄、改指）；原来叫的是底层的 document.asset.copy
    const owned = a.owned ?? {};
    const pairs: [Guid, Guid][] = [[asset, guid]];
    for (const o of Object.keys(owned).sort()) { if (o === asset) cancel(C, "badArgs", {}, `owned names ${asset}, the asset itself`); pairs.push([o as Guid, owned[o]]); }
    call(ctx, "document.asset.shallow_copy", { pairs });
    call(ctx, "document.part.set_asset", { owner, parts: ids, asset: guid });
  },
});

const ADD_CHILD_CMD = defineCommand({
  name: "part.add_child",
  doc: "Makes a new empty definition of the given geometry type (no geometry yet) and places it last in the owner's parts. The geometry type is written as given; whether this program has an engine for it is not checked here.",
  params: {
    owner: OWNER,
    geometry_type: { schema: { kind: "string" }, doc: "The new definition's geometry type, e.g. \"empty\" or \"mesh\"." },
    new_asset: { schema: { kind: "guid" }, doc: "The new definition's guid (not in this file yet)." },
    new_part: { schema: { kind: "string" }, doc: "The new part's guid (not in the owner's parts yet)." },
    name: { schema: { kind: "string" }, optional: true, doc: "The new definition's name (default: it has no name property)." },
    placement: { schema: PLACEMENT_SCHEMA, optional: true, doc: "Where the new part is placed in the owner (default: at the owner's origin, not rotated or scaled)." },
  },
  run(ctx, a) {
    const C = "part.add_child", owner = a.owner, asset = a.new_asset, part = a.new_part, type = a.geometry_type, t = a.placement;
    zeroAxis(C, t);
    if (!type) cancel(C, "badArgs", {}, "geometry_type is empty");
    if (t?.scale && t.scale.some((x) => x === 0)) cancel(C, "badArgs", {}, "a scale of 0 can't be undone");
    const L = listOf(C, ctx, owner);
    if (ctx.reader.has(asset)) cancel(C, "guidAlreadyUsed", { guid: asset }, `guid ${asset} is already there`);
    if (L.some((x) => x.guid === part)) cancel(C, "partAlreadyInOwner", { part, owner }, `part ${part} is already in the parts of ${owner}`);
    call(ctx, "document.asset.add", { asset: asset, type: "definitions", properties: newDefinitionProperties(type, a.name) });
    const ov = overrideOf(t), p = { guid: part, asset, ...(ov ? { override: ov } : {}) };
    call(ctx, "document.part.add", { owner, entry: p });
  },
});

// 改原点（部件引擎工单第 8 刀）。user 10-26：「我建议是原点挪几何，因为是低频commitment，改画画坐标架不挪」。
// 这条命令只统筹，三步：① 这个定义的整份几何挪回去 —— 交给管这种几何的那一家的命令（问 API 的登记 ctx.geometryCommand；这里不认识任何一种几何）；
//   ② 定义里的直接部件挪回去 —— part.transform；③ 摆着它的每一份部件的摆放补上（算术在 placement-math.ts 的 originMoved），世界里不动。
// 「世界里不动」做不到的都拒：没有部件摆着它（场景的根）；有不是部件清单的地方指着它（那里看到的会动，这里不知道那是什么）；
//   它有几何、却没有哪一家会整份挪这种几何。
// 摆着它的部件没有自己的摆放（用的是这个定义自己的 transform）= 和 part.transform 一样，照定义自己的那一块算、写成这个部件的覆盖；定义自己的 transform 不动。
const neg = (x: number): number => (x === 0 ? 0 : -x);
/** 谁摆着这个定义：指着它的每样东西，指的次数要和那里的部件清单里摆着它的项数对得上（对不上 = usedOutsideParts）；没有人摆着 = notPlaced。
 *  改原点、原点复位、应用缩放三条共用：这三条都是「定义里的东西挪一下、摆着它的每一份补回来、世界里不动」。 */
function placersOf(C: string, ctx: CommandContext, asset: Guid): { owner: Guid; items: PartItem[] }[] {
  const placed: { owner: Guid; items: PartItem[] }[] = [];
  for (const u of ctx.dependency.usedBy(asset)) {
    const L = u.guid === asset || !ctx.reader.has(u.guid) ? "unreadable" : partsOf(ctx.reader, u.guid);
    const items = L === "unreadable" ? [] : L.filter((x) => x.asset.ref === asset);
    if (items.length !== u.count) cancel(C, "usedOutsideParts", { guid: asset, by: u.guid }, `${u.guid} points at ${asset} from somewhere that is not its parts list; what it shows would move`);
    placed.push({ owner: u.guid, items });
  }
  if (!placed.length) cancel(C, "notPlaced", { guid: asset }, `no part places ${asset} (the root of a scene?); changing it would move the world`);
  return placed;
}
/** 整份挪这个定义的几何的那条命令（问 API 的登记；这里不认识任何一种几何）；没有几何 = undefined；有几何、没有哪一家会整份挪 = noGeometryCommand。 */
function moverOf(C: string, ctx: CommandContext, asset: Guid): GeometryCommandName<"transformAll"> | undefined {
  const type = geometryTypeName(ctx.reader, asset), mover = type === null ? undefined : ctx.geometryCommand(type, "transformAll");
  if (!mover && ctx.reader.domains(asset).length) cancel(C, "noGeometryCommand", { guid: asset, geometryType: type ?? "unknown" }, `${asset} has geometry of type ${type ?? "unknown"}, and no engine can move that as a whole`);
  return mover;
}
const SET_ORIGIN_CMD = defineCommand({
  name: "part.set_origin",
  doc: "Moves the origin of a definition to the given point of its current coordinates, and optionally turns its axes (rotation), and nothing moves in the world: the definition's whole geometry is moved back (by the command the engine of its geometry type declares), its own parts are moved back, and every part that places it gets its placement compensated. Refused when no part places it (the root of a scene: the world would move), when something other than a parts list points at it, when it has geometry no engine can move as a whole, or when turning the axes would give a part that places it a shear (its scale is not uniform; wouldShear).",
  params: {
    asset: { schema: { kind: "guid" }, doc: "The definition whose origin moves." },
    origin: { schema: vec3Schema, doc: "The new origin, in the definition's current coordinates." },
    rotation: { schema: { kind: "record", fields: { axis: { schema: vec3Schema, doc: "Not zero; need not be unit length." }, angle: { schema: { kind: "number" }, doc: "Degrees." } } }, optional: true, doc: "The new axes: the current axes turned by this rotation (about the new origin). Default: the axes stay." },
  },
  run(ctx, a) {
    const C = "part.set_origin", asset = a.asset, o = a.origin, rot = a.rotation;
    zeroAxis(C, rot ? { rotation: rot } : undefined);
    const own = listOf(C, ctx, asset), placed = placersOf(C, ctx, asset), mover = moverOf(C, ctx, asset);
    const turn = rot && rot.angle % 360 !== 0 ? rot : null;
    if (o.every((x) => x === 0) && !turn) return;
    // 新的原点和轴在定义现在的坐标里 = 一份摆放 F = (o, Rn)；摆着它的一份 P → P·F（不转 = 只补平移，originMoved）；里面的东西 x → F⁻¹·x
    const Rn = turn ? rotationOf(turn.axis, turn.angle) : null, F: Placement = { p: o, R: Rn ?? IDENTITY, S: [1, 1, 1] };
    const values = placed.map(({ items }) => items.map((it) => {
      const block = blockOf(ctx, it), pl = placementOf(C, it.guid, block);
      if (!Rn) return writeBlock(block, originMoved(pl, o), null, null);
      const n = overParent(pl, F);
      if (!n) cancel(C, "wouldShear", { part: it.guid }, `turning the axes of ${asset} would shear part ${it.guid} (its scale is not uniform)`);
      return writeBlock(block, n.p, n.R, n.S);
    }));
    const back: TransformArg = turn
      ? { translation: [neg(o[0]), neg(o[1]), neg(o[2])], rotation: { axis: [turn.axis[0], turn.axis[1], turn.axis[2]], angle: -turn.angle } }
      : { translation: [neg(o[0]), neg(o[1]), neg(o[2])] };
    // 一块变换 = 先转、再挪，转绕 pivot：x ↦ o + Rnᵀ·(x − o) − o = Rnᵀ·(x − o)（不转 = 只挪 −o，不用 pivot）
    const pivot: { readonly pivot?: Vec3Arg } = turn ? { pivot: [o[0], o[1], o[2]] } : {};
    if (mover) callGeometry(ctx, mover, { asset, transform: back, ...pivot });
    if (own.length) call(ctx, "part.transform", { owner: asset, parts: own.map((x) => x.guid), transform: back, ...pivot });
    placed.forEach(({ owner, items }, i) => call(ctx, "document.part.set_property", { owner, parts: items.map((x) => x.guid), property: TRANSFORM, values: values[i] }));
  },
});

/** 自动焊接的参数（part.explode、part.join 共用一份说明和查法）。 */
const WELD_DOC = "Weld distance, meters (0 or more): each exploded part's geometry, once copied into the owner's own geometry, is welded onto what else is in it at that moment (the weldElements command the engine of that geometry type declares; for a mesh, mesh.merge with group by_distance and only_unselected): one part's own points are never welded together, a part welds onto what was there and onto the parts copied in before it. Geometry that goes into a new child is not welded. Says weldSkipped when the geometry type has no weld. Default: no weld.";
function weldOf(cmd: string, d: number | undefined): number | null {
  if (d === undefined) return null;
  if (!Number.isFinite(d) || d < 0) cancel(cmd, "badArgs", {}, `weld: ${d} must be a number, 0 or more`);
  return d;
}

// 炸开（部件引擎工单第 10 刀，2026-12-06 Claude Fable 5.2）。只统筹，照第 9 刀的 duplicate 带 dest 拼：
//   每个要炸开的部件 P（摆着定义 D）：① D 的直接部件抄到外面这一层 —— part.duplicate（dest = 主人，route.up = P 的摆放；新的 GUID 由叫的人给）；
//   ② D 的整份几何抄到外面这一层 —— 交给管这种几何的那一家的命令（问 API 的登记 duplicateAll；这里不认识任何一种几何）：
//      主人摆的是同一种几何类型 = 抄进主人自己的几何（route.up = P 的摆放）；不是 = 在主人里新建一个那种几何类型的子物体、摆在 P 的位置、抄进它
//      （不换类型、不弹窗；和 selection.duplicate 带 dest 同一条，user 12-06「可以」）；
//   ③ 从主人的部件清单里删掉 P。D 留着（别处还摆着它的不受影响；没有人摆了 = 孤儿，照引用定生死）。
// 世界里不动；折不成（要切变、要镜像）= part.duplicate 拒，这一条跟着整条不做。P 自己的覆盖里除了摆放别的不往下传（藏、锁、在哪一层是 P 这一份的事）。
// 自动焊接（weld，2026-12-07 Claude Opus 5.5；user 12-07：「只焊接两个被合并物体之间的」「不同的自动焊接应该走一个共用的路径」）：炸开、合并进这个、以后别的「几样东西并进一份几何」都经这里。
//   每一份 P 的几何抄进主人自己的几何之后，抄进来的那几行（抄的那条命令交回的）焊到主人里此刻别的东西上（管这种几何的那一家声明的 weldElements）：
//   一份里面自己的点不互相焊（各自的拓扑不动），份和份之间、份和主人原来的之间焊。一份一份照给的先后做，后面的也焊到前面抄进来的上。
//   装进新建的子物体的那几份没有可以焊上去的东西，不焊。这种几何没有 weldElements = 不焊、说 weldSkipped。
const EXPLODE_CMD = defineCommand({
  name: "part.explode",
  doc: "Explodes the given parts, as SketchUp's Explode does: for each, everything in the definition it places — that definition's own parts (part.duplicate with dest: new guids, the same assets and overrides) and its whole geometry (the duplicateAll command the engine of its geometry type declares; what hangs on its faces follows by the commands systems declare for arriving faces, e.g. paint.faces_arrived) — is put into the owner where the part showed it, and the part is deleted from the owner's parts. Nothing moves in the world. The definition itself stays. When the owner's definition is not of the same geometry type as the exploded one, the geometry goes into a new child of that geometry type placed where the part was (new_child_assets / new_child_parts). Refused when a copy can't stay in place (cannotKeepPlace) or when the geometry is of a type no engine can copy as a whole (noGeometryCommand).",
  params: {
    owner: OWNER, parts: PARTS_P,
    new_parts: { schema: { kind: "list", of: { kind: "string" }, unique: true, allowEmpty: true }, doc: "The guids for the parts that come out: for each exploded part in the given order, one per part of the definition it places, in that definition's order. The wrong count = nothing is done (needPartGuids says how many)." },
    new_child_assets: { schema: { kind: "list", of: { kind: "guid" }, unique: true }, optional: true, doc: "One per exploded part: the guid for the definition of the new child that holds the geometry when the owner can't. Needed and missing = nothing is done (needChildGuids); given and not needed = not used." },
    new_child_parts: { schema: { kind: "list", of: { kind: "string" }, unique: true }, optional: true, doc: "One per exploded part: the guid for that new child's part in the owner (goes with new_child_assets)." },
    weld: { schema: { kind: "number" }, optional: true, doc: WELD_DOC },
    arrival_options: ARRIVAL_OPTIONS,
  },
  run(ctx, a, comment) {
    checkArrivalOptions(ctx, "part.explode", a.arrival_options);
    const C = "part.explode", weld = weldOf(C, a.weld), owner = a.owner, ids = a.parts, news = a.new_parts, childAssets = a.new_child_assets, childParts = a.new_child_parts;
    for (const [k, v] of [["new_child_assets", childAssets], ["new_child_parts", childParts]] as const) if (v && v.length !== ids.length) cancel(C, "badArgs", {}, `${k} is a list as long as parts`);
    const L = listOf(C, ctx, owner), items = itemsOf(C, L, owner, ids), ownerType = geometryTypeName(ctx.reader, owner);
    // 先全读全查
    let at = 0;
    const plans = items.map((it, i) => {
      const D = it.asset.ref, inner = listOf(C, ctx, D, "the placed asset");
      const block = blockOf(ctx, it), t = block === undefined ? {} : parseTransform(block);
      if (!t) cancel(C, "transformUnreadable", { part: it.guid }, `the transform of part ${it.guid} can't be read`);
      const up = copyJson({ ...(t.position ? { position: t.position } : {}), ...(t.rotation ? { rotation: t.rotation } : {}), ...(t.scale ? { scale: t.scale } : {}) }, "part.explode: placement") as PlacementArg;
      const type = geometryTypeName(ctx.reader, D), hasGeometry = ctx.reader.domains(D).length > 0;
      const copier = hasGeometry && type !== null ? ctx.geometryCommand(type, "duplicateAll") : undefined;
      if (hasGeometry && !copier) cancel(C, "noGeometryCommand", { guid: D, geometryType: type ?? "unknown" }, `${D} has geometry of type ${type ?? "unknown"}, and no engine can copy that as a whole`);
      const fits = type === ownerType;
      if (copier && !fits && (!childAssets || !childParts)) cancel(C, "needChildGuids", { geometryType: type! }, `${owner} can't hold ${type} geometry itself; give new_child_assets and new_child_parts for new children that can`);
      const guids = news.slice(at, at + inner.length);
      at += inner.length;
      // 清单里读出来的项只在写之前作数：要用的都先抄成字符串
      return { part: it.guid, D, inner: inner.map((x) => x.guid), up, type, copier, fits, guids, child: copier && !fits ? { asset: childAssets![i], part: childParts![i] } : null };
    });
    let weldSkipped = false;
    const need = plans.reduce((n, p) => n + p.inner.length, 0);
    if (news.length !== need) cancel(C, "needPartGuids", { count: need }, `${need} parts come out, new_parts has ${news.length}`);
    for (const p of plans) {
      const route: { readonly route?: RouteArg } = Object.keys(p.up).length ? { route: { up: [p.up] } } : {};
      if (p.inner.length) call(ctx, "part.duplicate", { owner: p.D, parts: p.inner, new_parts: p.guids, dest: owner, ...route });
      if (p.copier && p.fits) {
        const rows = callGeometry(ctx, p.copier, { asset: p.D, dest: owner, ...route }) as { readonly points?: readonly number[]; readonly faces?: readonly number[] } | undefined;
        // face 到了主人的几何里：在 face 上挂着东西的各家照声明被叫（画跟过去；绘制工单第 30 刀）。在焊之前：焊可能并掉行
        announceFacesArrived(ctx, { from: p.D, dest: owner, faces: rows?.faces, moved: false }, a.arrival_options);
        if (weld !== null && rows?.points?.length) {
          const welder = ctx.geometryCommand(p.type!, "weldElements");
          if (welder) callGeometry(ctx, welder, { asset: owner, points: [...rows.points], group: "by_distance", only_unselected: true, distance: weld });
          else if (!weldSkipped) { weldSkipped = true; comment({ code: "weldSkipped", geometryType: p.type!, why: `${C}: ${p.type} geometry has no weld` }); }
        }
      }
      else if (p.copier && p.child) {
        call(ctx, "part.add_child", { owner, geometry_type: p.type!, new_asset: p.child.asset, new_part: p.child.part, ...(Object.keys(p.up).length ? { placement: p.up } : {}) });
        const rows = callGeometry(ctx, p.copier, { asset: p.D, dest: p.child.asset }) as { readonly faces?: readonly number[] } | undefined;
        announceFacesArrived(ctx, { from: p.D, dest: p.child.asset, faces: rows?.faces, moved: false }, a.arrival_options);
        comment({ code: "geometryWentIntoChild", part: p.part, child: p.child.part, geometryType: p.type!, why: `${C}: ${owner} can't hold ${p.type} geometry itself; the geometry of part ${p.part} went into the new child ${p.child.part}` });
      }
    }
    call(ctx, "document.part.delete", { owner, parts: ids });
  },
});

// 合并进这一个（「把其余的合并进这个」；部件引擎工单第 10 刀留下的，2026-12-06 Claude Opus 5.5）。照老程序（src/editor/editor.ts mergeAtContextPoint；ai-docs/20261028-object-layer-and-clipboard-design.md「合并 = 宏」）：
//   其余的每一份挪进留下的那一份摆的定义、世界里不动（同 part.create_parent 的挪法），再在里面 part.explode（种类对不上 = 装进新建的子物体，同炸开）。一步、进撤销。
//   留下的那一份摆的定义别处也有人摆着 = 那几处跟着多出这些东西（定义只有一份；要只改这一处先做成唯一）。
const MERGE_INTO_CMD = defineCommand({
  name: "part.join",
  doc: "Merges the given parts into one more part of the same owner, as the old program's \"merge the rest into this one\": each given part is moved into the asset that part places, staying where it is in the world, and exploded there (see part.explode: its own parts get new guids, its geometry is copied as a whole, or into a new child when that asset can't hold it). Every place that asset is placed shows the merged things. Refused when a given part places that asset or something it is inside (wouldLoop), or can't stay in place under it (cannotKeepPlace).",
  params: {
    owner: OWNER,
    into: { schema: { kind: "string" }, doc: "The part that stays (in the owner's parts, not one of parts)." },
    parts: PARTS_P,
    new_parts: { schema: { kind: "list", of: { kind: "string" }, unique: true, allowEmpty: true }, doc: "As part.explode's new_parts, for the given parts in order." },
    new_child_assets: { schema: { kind: "list", of: { kind: "guid" }, unique: true }, optional: true, doc: "As part.explode's new_child_assets." },
    new_child_parts: { schema: { kind: "list", of: { kind: "string" }, unique: true }, optional: true, doc: "As part.explode's new_child_parts." },
    weld: { schema: { kind: "number" }, optional: true, doc: "As part.explode's weld: the merged geometry is welded onto the geometry of the asset the part that stays places, and onto the parts merged before it. Default: no weld." },
    arrival_options: ARRIVAL_OPTIONS,
  },
  run(ctx, a) {
    const C = "part.join"; weldOf(C, a.weld);
    checkArrivalOptions(ctx, C, a.arrival_options);
    const owner = a.owner, into = a.into, ids = a.parts;
    const L = listOf(C, ctx, owner), items = itemsOf(C, L, owner, ids);
    if (ids.includes(into)) cancel(C, "badArgs", {}, `into ${into} is one of parts`);
    const T = itemsOf(C, L, owner, [into])[0], D = T.asset.ref;
    for (const it of items) if (it.asset.ref === D || ctx.parts.reaches(it.asset.ref, D)) cancel(C, "wouldLoop", { part: it.guid, dest: D }, `part ${it.guid} places ${it.asset.ref}, and ${D} is that asset or inside it`);
    const tb = blockOf(ctx, T), P = placementOf(C, T.guid, tb);
    const moved = items.map((it) => {
      const block = blockOf(ctx, it), r = underParent(P, placementOf(C, it.guid, block));
      if (!r) cancel(C, "cannotKeepPlace", { part: it.guid }, `part ${it.guid} can't stay where it is inside part ${into} (it would need a shear, a mirror, or a scale of 0)`);
      return writeBlock(block, r.p, r.R, r.S);
    });
    const movedIds = items.map((x) => x.guid);   // 先记下来：下面一写，清单里读出来的那几项就不是现在的了
    for (const g of movedIds) call(ctx, "document.part.set_owner", { owner, part: g, new_owner: D });
    call(ctx, "document.part.set_property", { owner: D, parts: movedIds, property: TRANSFORM, values: moved });
    call(ctx, "part.explode", { owner: D, parts: movedIds, new_parts: a.new_parts, ...(a.new_child_assets ? { new_child_assets: a.new_child_assets } : {}), ...(a.new_child_parts ? { new_child_parts: a.new_child_parts } : {}), ...(a.weld !== undefined ? { weld: a.weld } : {}), ...(a.arrival_options !== undefined ? { arrival_options: a.arrival_options } : {}) });
  },
});

// 原点复位（2026-12-06，Claude Opus 5.5；UX 表第 93 件；user 12-06：「原点复位、应用缩放：比接线多一步，要先补两条系统层的命令，做法和改组件原点一样」）。
//   【读法，Claude Opus 5.5 定的：新程序里「复位到哪」没谈过】照 Blender 的 Apply Location：给的这一份部件的位置归零（它摆的定义的原点挪到外面这一层的原点上），
//   旋转、缩放不动，世界里不动。做法 = 算出那个原点在定义自己的坐标里是哪一点（o = −diag(S)⁻¹·Rᵀ·p），交给 part.set_origin；摆着同一个定义的别的部件由那一条一起补。
const AXES = ["x", "y", "z"] as const;
const RESET_ORIGIN_CMD = defineCommand({
  name: "part.reset_origin",
  doc: "Puts the origin of the asset a part places where its owner's origin is, as Blender's Apply Location: the part's position becomes zero (or only the given components of it, in the owner's coordinates), its rotation and scale stay, and nothing moves in the world (part.set_origin with the point that does it; every other part placing the same asset is compensated by it). Refused as part.set_origin is, and when the part's scale has a 0 (zeroScale).",
  params: {
    owner: OWNER, part: { schema: { kind: "string" }, doc: "The part, in the owner's parts." },
    axes: { schema: { kind: "list", of: { kind: "string" }, unique: true }, optional: true, doc: "x / y / z: which components of the part's position become zero, in the owner's coordinates (2026-12-11; the origin tool's per-axis buttons). Default: all three." },
  },
  run(ctx, a) {
    const C = "part.reset_origin", owner = a.owner, part = a.part, which = new Set((a.axes) ?? AXES);
    for (const x of which) if (!(AXES as readonly string[]).includes(x)) cancel(C, "badArgs", {}, `axes: ${x} is not x, y or z`);
    const [it] = itemsOf(C, listOf(C, ctx, owner), owner, [part]), block = blockOf(ctx, it), pl = placementOf(C, part, block);
    if (pl.S.some((x) => x === 0)) cancel(C, "zeroScale", { part }, `part ${part} has a scale of 0; its origin can't be found back`);
    const d: Vec3 = [which.has("x") ? pl.p[0] : 0, which.has("y") ? pl.p[1] : 0, which.has("z") ? pl.p[2] : 0];   // 要去掉的那一段（主人的坐标里）
    if (d.every((x) => x === 0)) return;
    const R = pl.R, rp: Vec3 = [R[0] * d[0] + R[3] * d[1] + R[6] * d[2], R[1] * d[0] + R[4] * d[1] + R[7] * d[2], R[2] * d[0] + R[5] * d[1] + R[8] * d[2]];   // Rᵀ·d
    call(ctx, "part.set_origin", { asset: it.asset.ref, origin: [neg(rp[0] / pl.S[0]), neg(rp[1] / pl.S[1]), neg(rp[2] / pl.S[2])] });
    // 算术绕一圈回来，归零的那几格可能差一点不是 0：照「归零」写成 0（别的格、别的键原样）
    const after = partsOf(ctx.reader, owner), now = after === "unreadable" ? undefined : after.find((x) => x.guid === part);
    if (now) {
      const b = blockOf(ctx, now), q = placementOf(C, part, b), want: Vec3 = [which.has("x") ? 0 : q.p[0], which.has("y") ? 0 : q.p[1], which.has("z") ? 0 : q.p[2]];
      if (want.some((x, i) => x !== q.p[i])) call(ctx, "document.part.set_property", { owner, parts: [part], property: TRANSFORM, values: [writeBlock(b, want, null, null)] });
    }
  },
});

// 轴对齐（2026-12-11，Claude Opus 5.5；user 12-11：「rotate和scale怎么办，就是轴对齐，xyz all复位，应用缩放大概这么几个选项」）：照 Blender 的 Apply Rotation——
//   这一份部件的旋转烘进它摆的定义，这一份的轴和主人的轴对齐（旋转归零），世界里不动。= part.set_origin 不挪原点、只把轴转过这一份的旋转（Rᵀ 的那一转；
//   摆着同一个定义的别的部件由那一条补）。缩放不均匀 = 转了会带切变，part.set_origin 拒（wouldShear）：先应用缩放。
const ALIGN_AXES_CMD = defineCommand({
  name: "part.align_axes",
  doc: "Turns the axes of the asset a part places so that the part's rotation becomes zero (its axes line up with its owner's), as Blender's Apply Rotation; nothing moves in the world (part.set_origin with the rotation that does it; every other part placing the same asset is compensated by it). Refused as part.set_origin is: a part whose scale is not uniform would shear (wouldShear; apply its scale first).",
  params: { owner: OWNER, part: { schema: { kind: "string" }, doc: "The part, in the owner's parts." } },
  run(ctx, a) {
    const C = "part.align_axes", owner = a.owner, part = a.part;
    const [it] = itemsOf(C, listOf(C, ctx, owner), owner, [part]), block = blockOf(ctx, it), pl = placementOf(C, part, block);
    const { axis, angle } = axisAngleOf(pl.R);
    if (angle === 0) return;
    call(ctx, "part.set_origin", { asset: it.asset.ref, origin: [0, 0, 0], rotation: { axis, angle: -angle } });
    // 算术绕一圈回来，这一份的旋转可能差一点不是 0：照「对齐」写成 0
    const after = partsOf(ctx.reader, owner), now = after === "unreadable" ? undefined : after.find((x) => x.guid === part);
    if (now) { const b = blockOf(ctx, now), q = placementOf(C, part, b); if (axisAngleOf(q.R).angle !== 0) call(ctx, "document.part.set_property", { owner, parts: [part], property: TRANSFORM, values: [writeBlock(b, q.p, IDENTITY, null)] }); }
  },
});

// 应用缩放（2026-12-06，Claude Opus 5.5；UX 表第 93 件）。照老程序（src/editor/ops.ts 的 applyScale）和 Blender 的 Apply Scale：给的这一份部件的缩放烘进它摆的定义，
//   这一份的缩放归一，世界里不动。三步（和改原点同一种做法）：① 定义的整份几何沿自己的轴乘这一份的缩放 —— 管这种几何的那一家（transformAll）；
//   ② 定义里的直接部件跟着乘 —— part.transform（孩子和定义的轴斜着、缩放又不均匀 = 带切变，那一条拒，这一条跟着不做）；
//   ③ 摆着这个定义的每一份部件的缩放各除以这一份的缩放（这一份 = 1，别的照比例），位置、旋转不动。
//   缩放有 0 = 拒（zeroScale）；有负的（镜像）= 拒（mirrored：几何翻面是管几何的那一家的事，这里不知道怎么翻；老程序把镜像也烘进去，新程序没做）。
const APPLY_SCALE_CMD = defineCommand({
  name: "part.apply_scale",
  doc: "Bakes a part's scale into the asset it places, as Blender's Apply Scale: the asset's whole geometry (the transformAll command its engine declares) and its own parts (part.transform) are scaled along its axes by the part's scale, the part's scale becomes 1, and every other part placing the same asset gets its scale divided by it; nothing moves in the world. Refused as part.set_origin is, when the scale has a 0 (zeroScale) or is negative (mirrored), or when a child would shear (wouldShear).",
  params: { owner: OWNER, part: { schema: { kind: "string" }, doc: "The part, in the owner's parts." } },
  run(ctx, a) {
    const C = "part.apply_scale", owner = a.owner, part = a.part;
    const [it] = itemsOf(C, listOf(C, ctx, owner), owner, [part]), S = placementOf(C, part, blockOf(ctx, it)).S, asset = it.asset.ref;
    if (S.every((x) => x === 1)) return;
    if (S.some((x) => x === 0)) cancel(C, "zeroScale", { part }, `part ${part} has a scale of 0`);
    if (S.some((x) => x < 0)) cancel(C, "mirrored", { part }, `part ${part} is mirrored (a negative scale); baking a mirror into the geometry is not done`);
    const own = listOf(C, ctx, asset, "asset"), placed = placersOf(C, ctx, asset), mover = moverOf(C, ctx, asset);
    const values = placed.map(({ items }) => items.map((x) => {
      const block = blockOf(ctx, x), pl = placementOf(C, x.guid, block);
      return writeBlock(block, pl.p, null, x.guid === part ? [1, 1, 1] : [pl.S[0] / S[0], pl.S[1] / S[1], pl.S[2] / S[2]]);
    }));
    const scale: TransformArg = { scale: [S[0], S[1], S[2]] };
    if (mover) callGeometry(ctx, mover, { asset, transform: scale });
    if (own.length) call(ctx, "part.transform", { owner: asset, parts: own.map((x) => x.guid), transform: scale });
    placed.forEach(({ owner: o, items }, i) => call(ctx, "document.part.set_property", { owner: o, parts: items.map((x) => x.guid), property: TRANSFORM, values: values[i] }));
  },
});

// 把摆放写成给的数（2026-12-07，Claude Fable 5.2；物件设置窗口里「摆放的数」那三格用）。part.transform 是在现在的摆放上再挪、再转、再缩；这一条是照给的值换掉。
//   给了哪一样换哪一样，没给的不动；旋转照给的轴和角度原样写进去，不经矩阵绕一圈（人打的 45 度存进去还是 45，要求总账 1.29、1.56）。
//   块里别的键原样留着；部件没有自己的摆放 = 照它摆的那个定义自己的那一块改、写成这个部件的覆盖（和 part.transform 同一条）。
//   缩放沿部件自己的轴，所以存不出切变；缩放写 0 照写（给的是值，改得回来；后面要用到「倒回去」的命令各自会拒、说原因）。
const SET_PLACEMENT_CMD = defineCommand({
  name: "part.set_transform",
  doc: "Writes the placement of the given parts as given: each key given replaces that part of each part's placement (position in the owner's coordinates; rotation as an axis and an angle in degrees, stored as given; scale along the part's own axes); a key left out stays as it is. Nothing is applied on top of what is there (for that, part.transform). Other keys in the transform block stay. A part with no transform of its own gets one, starting from the transform of the asset it places.",
  params: {
    owner: OWNER, parts: PARTS_P,
    placement: { schema: PLACEMENT_SCHEMA, doc: "The values to write; a key left out is not written." },
  },
  run(ctx, a) {
    const C = "part.set_transform", owner = a.owner, ids = a.parts, t = a.placement;
    if (t.rotation && t.rotation.axis.every((x) => x === 0)) cancel(C, "badArgs", {}, "rotation.axis is zero");
    const items = itemsOf(C, listOf(C, ctx, owner), owner, ids);
    if (!t.position && !t.rotation && !t.scale) return;
    const values = items.map((it) => {
      const block = blockOf(ctx, it);
      if (block !== undefined && !parseTransform(block)) cancel(C, "transformUnreadable", { part: it.guid }, `the transform of part ${it.guid} can't be read`);
      const out: { [k: string]: Json } = isObj(block) ? { ...(copyJson(block, "part: transform") as Dict) } : {};
      if (t.position) out.position = [t.position[0], t.position[1], t.position[2]];
      if (t.rotation) out.rotation = { ...(isObj(out.rotation) ? out.rotation : {}), axis: [t.rotation.axis[0], t.rotation.axis[1], t.rotation.axis[2]], angle: t.rotation.angle };
      if (t.scale) out.scale = [t.scale[0], t.scale[1], t.scale[2]];
      return out;
    });
    call(ctx, "document.part.set_property", { owner, parts: ids, property: TRANSFORM, values });
  },
});

export const PART_COMMANDS = Object.freeze([TRANSFORM_CMD, DUPLICATE_CMD, SET_PARENT_CMD, CREATE_PARENT_CMD, REPLACE_PARENT_CMD, MAKE_UNIQUE_CMD, ADD_CHILD_CMD, SET_ORIGIN_CMD, EXPLODE_CMD, MERGE_INTO_CMD, RESET_ORIGIN_CMD, ALIGN_AXES_CMD, APPLY_SCALE_CMD, SET_PLACEMENT_CMD] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof PART_COMMANDS> {} }
