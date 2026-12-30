// src/freeform/commands.ts —— 大刀第三十刀：十二条 mesh.* 上层命令（施工单 ai-docs/20261121-big-knife-workorder.md「第三十刀」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十刀）。肉身，不是契约：这里错了，文档还是对的。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，五十一刀之后的三件之三）：倒角把老内核交回来的 skipped 说成一句 edgeNotBetweenTwoFaces { count }（倒了一部分也说）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，五十一刀之后的三件之一）：命令自己查出来的情况换成自己的代号带字段（assetNotFound / rowNotAlive / tooFewElements / axesNotIndependent，暂定）；读不出来照旧抛。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十一刀⑤）：自己的 BadArgs 和 mayHaveWritten 删掉，抛登记那一层的 CommandCanceled（user 1.779 定名）、写过没有问通行证。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十九刀）：查参数不过改成说一句 badArgs（CommandCanceled + def 接住）；老内核 / 算法说不行照旧抛（refuse）。
// edited 2026-11-28 by Claude Fable 5.2（上岸表第 14 件前一半）：最后两条借老内核的（合并点、溶解）换到新的底层动作；借老内核的转接（kernel-bridge.ts）和这里跟着它的几个小函数删掉。
// edited 2026-12-12 by Claude Opus 5.5（给 API 加类型的工单第 2 刀）：51 处 def 从 registerFreeformCommands 的函数体搬到模块顶层的声明（defineFreeformCommand，FREEFORM_COMMANDS），登记进 ApiCommandMap；处理函数拿推出来的参数类型，不再写 a.x as T。
// 每条都是一层薄壳：查参数 → 开这样东西的几何引擎（openEditMesh）→ 叫一个算法文件（src/freeform/ops/，照 Blender）→ 胶水写选区这类点名的列。
// 元婴返工工单第 6 刀（2026-12-18，Claude Opus 5.5）：mesh.* 是普通的系统层命令了（登记在 APIRegistry，模块 mesh，layer = system），不再登记进元婴、不拿元婴的写入口。
//   每条命令跑的时候经 ctx.openCommand 开一段（点名的 = 参数里 GUID 那几格：asset、dest），程序在那一段里拿到 MeshTables（元婴的读的面 + 把手），几何引擎在把手上逐格写。
//   查参数归 APIRegistry（跑之前照参数表查过）；命令里抛 CommandCanceled = 这一条退回、说那一句（系统层的规矩：写过了也退回）。
// 每条都一样的规矩：
//   ① 元素用这样东西自己表里的行号指；不在、死了、不是整数 = 说一句（badArgs / rowNotAlive），什么都不动。给了两遍：见 rowsOf（重复无害的口去重照做、抱怨一句；每行给一个值的口说一句、不动）。
//      边境只有这一层：行号在这里查过，下面的接口不再成批重查，往死行里写由元婴的容器拦（那时 = 算法有毛病，照旧抛）。
//   ② 长度一律米（表里存微米，换算归几何引擎）。
//   ③ 东西不在 = 说一句 assetNotFound；不是自由建模的几何（读不出来）= 抛。
//   ④ 算法说不行（抛）= 带它的原因抛，写过的跟着这一步撤。
//   ⑤ 交回新长出来的元素的行号 { points, edges, faces }。
//   ⑥ 照常结束、一格没变 = 必须说一句（不许悄悄什么都没做；test/freeform-walk.test.ts 常驻查）。
import type { AssetReader, Guid } from "../document-model/asset-workpiece/index.ts";
import { CommandCanceled, ROUTE_SCHEMA, TRANSFORM_SCHEMA, VEC3_SCHEMA, type ApiCommandSpec, type CommandContext, type ApiModule, type CommandMapOf, type CommandNamesOf, type GeometryCommands, type InferArgs, type InferSchema, type Param, type Params, type PlacementArg, type RouteArg, type ParameterSchema, type TransformArg } from "../systems/api/index.ts";
import type { JoinedFaceJson } from "../systems/api/registry.ts";
import { announceFacesChanged } from "../systems/api/faces-changed.ts";
import { version } from "../backward-compatibility/index.ts";
import type { CommandComment } from "../document-model/undo/index.ts";
import { copyRowsAcross, meshTable, openEditMesh, type ClipPlane, type MeshGlue, type MeshTables } from "./kernel/edit-mesh-on-asset.ts";
import { bisectPlane, type BisectAxis } from "./ops/bisect.ts";
import type { EditMesh, JoinedFace, MeshComment, MeshView } from "./kernel/edit-mesh.ts";
import { addPrimitive, isFlat, KINDS } from "./ops/add-primitive.ts";
import { deleteElements, deleteLoose, separateRemove } from "./ops/delete.ts";
import { fillFaces } from "./ops/make-face.ts";
import { flipFaces } from "./ops/flip-faces.ts";
import { insetIndividual, insetRegion, type InsetReport } from "./ops/inset.ts";
import { extrudeDirections, extrudeFaces, extrudeRegion } from "./ops/extrude.ts";
import { keepBornOnSide } from "./ops/keep-side.ts";
import { shrinkFatten } from "./ops/shrink-fatten.ts";
import { duplicate, duplicateClosure } from "./ops/duplicate.ts";
import { faceNormal } from "./kernel/face-geometry.ts";
import { bevelEdges, bevelVerts, type BevelMiter, type BevelOffsetType, type BevelOptions, type BevelResult } from "./ops/bevel.ts";
import { transformPoints } from "./ops/transform-points.ts";
import { transformElements } from "./ops/transform.ts";
import { rotation3 } from "../document-model/expansion/placement.ts";
import { loopCut } from "./ops/loop-cut.ts";
import { bridgeEdgeLoops, BridgeRefused, type BridgeType } from "./ops/bridge.ts";
import { EdgeringRefused, type EdgeringInterp } from "./ops/subdivide-edgering.ts";
import { loft, loftThrough, LoftRefused } from "./ops/loft.ts";
import { knifeCut, type KnifeEdge, type KnifeVert } from "./ops/knife.ts";
import type { SubdivideFalloff } from "./ops/subdivide-edges.ts";
import { centerOf, collapseEdges, pointMerge, removeDoubles, type MergeResult } from "./ops/merge.ts";
import { dissolveLimit } from "./ops/dissolve-limit.ts";
import { dissolveDegenerate } from "./ops/dissolve-degenerate.ts";
import { dissolveEdges, dissolveFaces, dissolveVerts } from "./ops/dissolve.ts";
import { edgeFaceCount, walkEdgeBoundary, walkEdgeLoop, walkEdgeLoopNonManifold, walkEdgeRing, walkFaceLoop } from "./ops/select-walk.ts";
import { selectMoreLess } from "./ops/select-more.ts";
import { selectLinked } from "./ops/select-linked.ts";
import { selectAround } from "./ops/select-around.ts";
import { pathEdges, pathFaces, pathPoints, pathRegion } from "./ops/select-path.ts";
import { selectSimilar, kindOfSimilar, SIMILAR_TYPES, type SimilarCompare } from "./ops/select-similar.ts";
import { allOf, checkerDeselect, checkerTest, selectMirror, selectNonManifold, selectRandom, selectSharpEdges } from "./ops/select-misc.ts";
import { curve, flatten, makeCircle, randomize, relax, smoothLaplacian, smoothPoints, spaceEvenly, straighten, toSphere, type AdjustResult, type V3 } from "./ops/position-adjust/index.ts";
import { selectedElements } from "../../lib/editor-scene/index.ts";
import { containedCells } from "../utilities/topology/index.ts";
import { MESH_BUILTIN_COLUMNS as MESH_COLUMNS, MESH_GEOMETRY_TYPE, builtinColumnOf, geometryTypeName, type MeshBuiltinName as MeshColumnName } from "../document-model/geometry-type/index.ts";   // 内置列的声明归几何类型（上岸表第 114 件）
import { attributeTablesOf, tableEdits, tablesFromJson } from "../utilities/attribute-tables/index.ts";
import { hypot } from "../utilities/exact-math/index.ts";

type Dom = "point" | "edge" | "face";
type Args = Readonly<Record<string, unknown>>;
type Pt = { x: number; y: number; z: number };
/** 一条命令交回的：这一次新长出来的行。 */
interface AddedRows { readonly points: readonly number[]; readonly edges: readonly number[]; readonly faces: readonly number[] }
const NONE: AddedRows = Object.freeze({ points: [], edges: [], faces: [] });
const MARKS = ["sharp", "smooth", "auxiliary", "hidden", "uv_seam"] as const;   // 取值和 attribute 同名（用语规范 E27，user 12-10；2026-12-11 落地）
/** 有限溶解的分界（Blender 的 delimit；贴图坐标那一种没有，网格没有角上的连续的列）。 */
const DELIMITS = ["normal", "material", "uv_seam", "sharp"] as const;   // uv_seam、sharp 和边上那两列同名（2026-12-11，user：「第四个也要对齐」）；material = 两边的 material_slot 不一样，normal 不是列
const SIMILAR_COMPARES: readonly SimilarCompare[] = ["equal", "greater", "less"];
const LOFT_METHODS = ["chord", "centripetal"] as const;
const FALLOFFS: readonly SubdivideFalloff[] = ["inverse_square", "smooth", "sphere", "root", "sharp", "linear"];

// 查参数不过 = 抛登记那一层的 CommandCanceled（第五十一刀⑤收进登记那一层）：一格没写 = 登记那一层原样说那一句、交回 undefined；写过了 = 照旧往外抛（问的是通行证的 editVersionCounter）。
/** 这一次叫命令开过的新内核（meshOf 记）：命令照常结束后，算法记在账上的话（MeshEdit.comment）由 def 逐条转给文档。 */
let opened: MeshGlue[] = [];
/** 开过的胶水 → 它那一份 mesh（命令收尾时 keepBornOnSide 要）。 */
const meshOfGlue = new WeakMap<MeshGlue, EditMesh>();
/** 「这样东西挪点时夹在哪几个坐标面上」从哪来（2026-12-08；夹住 = ./kernel/edit-mesh-on-asset.ts 的 ClipPlane）。
 *  总接线建自由建模的 API 模块时递（freeformApiModule / FREEFORM.apiWith）；自由建模不知道是谁交的、为什么是这几个面。没递 = 哪里都不夹。 */
export type ClipSource = (reader: AssetReader, asset: Guid) => readonly ClipPlane[];
/** 正在跑的这条命令用的那一份（def 进门时放上、出门时还原；和 opened 同一个做法）。 */
let clipSource: ClipSource | null = null;
/** 整份换表的命令（mesh.replace_all）加的面：它不开编辑网格，没有账可问。 */
let tableFaces: number[] = [];
const joinedJson = (j: JoinedFace): JoinedFaceJson => ({ ...j, pieces: j.pieces.map((p) => ({ points: p.points, positions: p.positions, values: Object.fromEntries(Object.entries(p.values).map(([name, cells]) => [name, cells.flatMap((c) => c.map((v) => (Number.isFinite(v) ? v : null)))])) })) });
function fail(cmd: string, what: string): never { throw new CommandCanceled({ code: "badArgs", why: `${cmd}: ${what}` }); }
/** 命令自己查出来的情况（代号统筹 11-26 定，暂定）：代号 + 字段；why 只给开发。数、范围、选项这类参数的 schema照旧走 fail（badArgs）。 */
function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never { throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` }); }
/** 算法 / 写回说不行（规矩 ④）：普通的错，照旧往外抛。 */
function refuse(cmd: string, what: string): never { throw new Error(`${cmd}: ${what}`); }
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** v 是不是 xs 里的一个（类型上收窄成 T）。 */
const isOneOf = <T extends string>(xs: readonly T[], v: string): v is T => xs.some((x) => x === v);
const has = (a: Args, k: string) => Object.prototype.hasOwnProperty.call(a, k) && a[k] !== undefined;

const finite = (cmd: string, field: string, x: unknown): number => { if (typeof x !== "number" || !Number.isFinite(x)) fail(cmd, `${field}: ${String(x)} is not a finite number`); return x; };
/** 挤出的 steps（Blender 的 Extrude Repeat；UX 表第 44 件）：没给 = 1；1 到 1000 的整数。 */
const stepsOf = (cmd: string, a: Args): number => { if (!has(a, "steps")) return 1; const n = finite(cmd, "steps", a.steps); if (!Number.isInteger(n) || n < 1 || n > 1000) fail(cmd, `steps: ${n} must be a whole number from 1 to 1000`); return n; };
const positive = (cmd: string, field: string, x: unknown): number => { const v = finite(cmd, field, x); if (!(v > 0)) fail(cmd, `${field}: ${v} must be more than 0`); return v; };
const intIn = (cmd: string, field: string, x: unknown, lo: number, hi: number): number => {
  if (!Number.isInteger(x) || (x as number) < lo || (x as number) > hi) fail(cmd, `${field}: ${String(x)} must be a whole number from ${lo} to ${hi}`);
  return x as number;
};
const vec = (cmd: string, field: string, v: unknown): Pt => {
  const a = v as readonly unknown[];
  return { x: finite(cmd, `${field}[0]`, a[0]), y: finite(cmd, `${field}[1]`, a[1]), z: finite(cmd, `${field}[2]`, a[2]) };
};
/** 开实现一（几何引擎写在这样东西的表上）：交给算法的 mesh、留给胶水的 glue（写列的口、这条命令的账）。东西不在 / 认不出 = 抛。 */
/** correct = 这条命令的 correctFaceAttributes（绘制工单第 12 刀）：命令做完那一下，被挪过的 point 上的 corner 照位置重新取值；怎么取在中层（./kernel/edit-mesh-core.ts），这里只把开关递进去。 */
function meshOf(cmd: string, S: MeshTables, g: Guid, clip = true, correct = false): { readonly mesh: EditMesh; readonly glue: MeshGlue } {
  if (!S.reader.has(g)) cancel(cmd, "assetNotFound", { guid: g }, `asset: ${g} is not in this file`);
  // clip = false：这条命令是把整份几何换一个坐标架摆（mesh.transform_all：改原点、应用缩放、炸开），不是在这个坐标架里挪点，不夹
  const r = openEditMesh(S, g, clip && clipSource ? clipSource(S.reader, g) : [], { correctFaceAttributes: correct });
  if (r.kind !== "ok") refuse(cmd, `${g} is not freeform geometry: ${r.detail}`);   // 同上：读不出来 = 照旧抛
  opened.push(r.glue); meshOfGlue.set(r.glue, r.mesh);
  return r;
}
/** 区域挤出时不长侧面的边（Blender 的 edbm_extrude_edge_exclude_mirror）：要挤的面上、只有这一张面走、两头都躺在同一个夹住的坐标面上（恰好是 0）的边。
 *  在那里长出来的侧面躺在坐标面上，夹在两半中间。没有夹住的面 = 空。 */
function onClipPlanes(w: AssetReader, g: Guid, A: EditMesh, faces: readonly number[]): ReadonlySet<number> {
  const planes = clipSource ? clipSource(w, g) : [], out = new Set<number>();
  if (!planes.length) return out;
  for (const f of faces) for (const c of A.ringCorners(f)) {
    const e = A.cornerEdge(c);
    if (e < 0 || out.has(e)) continue;
    const [a, b] = A.edgePoints(e);
    if (A.facesOnPair(a, b).length !== 1) continue;
    const pa = A.pointAt(a), pb = A.pointAt(b);
    if (planes.some(({ axis }) => pa[axis] === 0 && pb[axis] === 0)) out.add(e);
  }
  return out;
}
/** 行号（规矩 ①；2026-11-28 改，user「元婴才是免疫系统的边界，然后命令层是边境」「都是抱怨不是报错」；edited by Claude Fable 5.2）：
 *  这里是边境，外面递来的行号只在这里查一遍：不是整数 = badArgs；不是活的 = rowNotAlive（都是说一句，什么都不动）。
 *  给了两遍，照口分两种：
 *    "merge"（每行做同一件事的口：删、标、挪同一个变换……重复无害）= 去掉重复的照做，抱怨一句 rowsGivenTwice { kind, count }；
 *    "refuse"（每行各给一个值的口：重复 = 分不清用哪个）= 说一句 badArgs，什么都不动。
 *  行号严格从小到大 = 不可能有重复，不建集合（工具递来的是顺着选区那一列扫出来的，都走这条；拖动时每帧重跑命令，这一遍只读每行一个字节）。
 *  边：命令开始时一对点只有一行边（第 62 刀；两行只许在一条命令当中），不再另查「同一对点的两行」。 */
function rowsOf(cmd: string, A: EditMesh, d: Dom, v: unknown, field: string, twice: "merge" | "refuse" = "merge"): number[] {
  const rows = v === undefined ? [] : Array.from(v as ArrayLike<number>);
  let rising = true;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!Number.isInteger(r)) fail(cmd, `${field}: ${r} is not a row number`);
    const ok = d === "point" ? A.pointAlive(r) : d === "edge" ? A.edgeAlive(r) : A.faceAlive(r);
    if (!ok) cancel(cmd, "rowNotAlive", { kind: d, row: r }, `${field}: row ${r} is not a live ${d}`);
    if (i > 0 && r <= rows[i - 1]) rising = false;
  }
  if (rising) return rows;
  const seen = new Set<number>(), out: number[] = [];
  for (const r of rows) {
    if (seen.has(r)) { if (twice === "refuse") fail(cmd, `${field}: row ${r} is given twice`); continue; }
    seen.add(r); out.push(r);
  }
  if (out.length < rows.length) A.comment({ code: "rowsGivenTwice", kind: d, count: rows.length - out.length });
  return out;
}
/** 跑算法 / 接口：抛了 = 带原因再抛（规矩 ④；写过的跟着这一步撤）。 */
function atomic<T>(cmd: string, f: () => T): T { try { return f(); } catch (e) { return refuse(cmd, msg(e)); } }

/** 边上的标记：棱的手标三态（自动 = 都不标 / 硬 = sharp / 平滑 = smooth）只动 sharp、smooth 两列，标一个清另一个；接缝两档只动接缝那一列。
 *  两个都标着（老文件、脚本直接写列）读的时候照硬。auxiliary 不在这里：谁都不清（平滑工单第 1 刀，user 12-14）。
 *  「关」= 0（上岸表第 127 件：每一格永远有值）。 */
type EdgeMark = "sharp" | "smooth" | "none" | "seam" | "unseam";
function markValues(mark: EdgeMark): readonly (readonly [MeshColumnName, 1 | 0])[] {
  if (mark === "seam" || mark === "unseam") return [["uv_seam", mark === "seam" ? 1 : 0]];
  return mark === "sharp" ? [["sharp_edge", 1], ["smooth", 0]] : mark === "smooth" ? [["sharp_edge", 0], ["smooth", 1]] : [["sharp_edge", 0], ["smooth", 0]];
}
/** 这条边上有没有这个标记：这一格是 1。列不在 = 没有。读经胶水的口（第四十六刀：命令里不直接读表）。 */
const edgeHasMark = (glue: MeshGlue, name: string, e: number): boolean => glue.columns.read("edge", name, [e])[0] === 1;

const GUID = { schema: { kind: "guid" }, doc: "The definition whose freeform geometry this changes." } as const satisfies Param;
const ROWS_SCHEMA = { kind: "numbers", allowEmpty: true } as const satisfies ParameterSchema;
type RowsArg = InferSchema<typeof ROWS_SCHEMA>;
/** 一串行号的参数（optional = 可以不给）。 */
function ROWS(what: string): { readonly schema: typeof ROWS_SCHEMA; readonly doc: string };
function ROWS(what: string, optional: true): { readonly schema: typeof ROWS_SCHEMA; readonly optional: true; readonly doc: string };
function ROWS(what: string, optional = false): Param { return { schema: ROWS_SCHEMA, ...(optional ? { optional: true as const } : {}), doc: `Indices of ${what}.` }; }
const NUM = { kind: "number" } as const satisfies ParameterSchema;
const BOOL = { kind: "boolean" } as const satisfies ParameterSchema;
/** correctFaceAttributes（Blender 的 Correct Face Attributes；绘制工单第 12 刀，2026-12-10）：带这个参数的命令各自写默认开还是关。 */
const CORRECT = (byDefault: boolean) => ({ schema: BOOL, optional: true, doc: `Correct Face Attributes, as in Blender: when the command is done, each corner on a point that moved takes new values, in the corner attributes declared linear, from where the point now lies on the face the corner had when the command began (projected onto its plane; outside it, a face of a corner on the same point with the same value that contains the place, else the nearest place on those faces). Off = the values stay on the corners (default ${byDefault}).` } as const satisfies Param);
const VEC3 = { kind: "tuple", of: [NUM, NUM, NUM] } as const satisfies ParameterSchema;

/** 候选边里离一条视线最近的（视线 = [ox, oy, oz, dx, dy, dz]，这份几何自己的空间）：线和线段的最短距离；一样近取行号小的。没有候选 = -1。
 *  选成环用（2026-11-28 Claude Opus 5.5）：Blender 找离光标最近的边按屏幕距离；候选只是一个点或一张面上的几条边、深度差不多，按视线的距离排出来同样的先后。 */
function nearestToRay(A: MeshView, cands: readonly number[], r: readonly number[]): number {
  const [ox, oy, oz] = r, dl = hypot(r[3], r[4], r[5]) || 1, dx = r[3] / dl, dy = r[4] / dl, dz = r[5] / dl;
  let best = -1, bd = Infinity;
  for (const e of [...new Set(cands)].sort((x, y) => x - y)) {
    const [pa, pb] = A.edgePoints(e), P = A.pointAt(pa), Q = A.pointAt(pb);
    const ux = Q[0] - P[0], uy = Q[1] - P[1], uz = Q[2] - P[2], wx = P[0] - ox, wy = P[1] - oy, wz = P[2] - oz;
    const b = ux * dx + uy * dy + uz * dz, c = ux * ux + uy * uy + uz * uz, d = dx * wx + dy * wy + dz * wz, e2 = ux * wx + uy * wy + uz * wz;
    const den = c - b * b;   // 线段方向 u、视线方向 d（单位）：最近点 P + t u，t 夹在 [0, 1]
    let t = den > 1e-18 ? (b * d - e2) / den : 0;
    t = Math.min(1, Math.max(0, c > 0 ? t : 0));
    const px = P[0] + t * ux - ox, py = P[1] + t * uy - oy, pz = P[2] + t * uz - oz, along = px * dx + py * dy + pz * dz;
    const dist = hypot(px - along * dx, py - along * dy, pz - along * dz);
    if (dist < bd - 1e-12) { bd = dist; best = e; }
  }
  return best;
}

/** 一块变换（先缩、再转、再挪，缩和转绕 pivot）→ 3×4 行优先的矩阵（米）：x ↦ c + Q·K·(x − c) + t。旋转的式子用元婴摆放那一份（rotation3），和部件的摆放是同一个。转轴不许是 0。 */
function affineOf(t: TransformArg, c: readonly [number, number, number]): number[] {
  const R = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  if (t.rotation) rotation3(t.rotation.axis[0], t.rotation.axis[1], t.rotation.axis[2], t.rotation.angle, R, 0);
  const k = t.scale ?? [1, 1, 1], d = t.translation ?? [0, 0, 0], out = new Array<number>(12);
  // 缩放 K：沿这份几何自己的轴 = diag(k)；给了缩放的朝向 F = F·diag(k)·Fᵀ（部件引擎工单第 6 刀）
  const K = [k[0], 0, 0, 0, k[1], 0, 0, 0, k[2]];
  if (t.scale && t.scale_axes_rotation) {
    const F = new Float64Array(9); rotation3(t.scale_axes_rotation.axis[0], t.scale_axes_rotation.axis[1], t.scale_axes_rotation.axis[2], t.scale_axes_rotation.angle, F, 0);
    for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) K[3 * r + q] = F[3 * r] * k[0] * F[3 * q] + F[3 * r + 1] * k[1] * F[3 * q + 1] + F[3 * r + 2] * k[2] * F[3 * q + 2];
  }
  for (let r = 0; r < 3; r++) {
    const l0 = R[3 * r] * K[0] + R[3 * r + 1] * K[3] + R[3 * r + 2] * K[6], l1 = R[3 * r] * K[1] + R[3 * r + 1] * K[4] + R[3 * r + 2] * K[7], l2 = R[3 * r] * K[2] + R[3 * r + 1] * K[5] + R[3 * r + 2] * K[8];
    out[4 * r] = l0; out[4 * r + 1] = l1; out[4 * r + 2] = l2;
    out[4 * r + 3] = c[r] - (l0 * c[0] + l1 * c[1] + l2 * c[2]) + d[r];
  }
  return out;
}

/** 路线（duplicate 的 dest；RouteArg）→ 源那一层的坐标到目标那一层的坐标的 3×4 行优先矩阵（米）：先照 up 一层一层往上（x ↦ p + R·diag(s)·x），再照 down 一层一层往下（它的逆）。
 *  点吃得下任何仿射，所以这里不拒切变；往下的一层缩放有 0（没有逆）、转轴是 0 = 说一句 badArgs。 */
function routeMatrix(cmd: string, route: RouteArg | undefined): number[] {
  let M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const then = (A: readonly number[]): void => {   // M ← A·M
    const out = new Array<number>(12);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) out[4 * r + c] = A[4 * r] * M[c] + A[4 * r + 1] * M[4 + c] + A[4 * r + 2] * M[8 + c];
      out[4 * r + 3] += A[4 * r + 3];
    }
    M = out;
  };
  const parts = (where: string, t: PlacementArg) => {
    if (t.rotation && t.rotation.axis.every((x) => x === 0)) fail(cmd, `${where}: rotation.axis is zero`);
    const R = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    if (t.rotation) rotation3(t.rotation.axis[0], t.rotation.axis[1], t.rotation.axis[2], t.rotation.angle, R, 0);
    return { R, k: t.scale ?? [1, 1, 1], p: t.position ?? [0, 0, 0] };
  };
  (route?.up ?? []).forEach((t, i) => {
    const { R, k, p } = parts(`route.up[${i}]`, t);
    then([R[0] * k[0], R[1] * k[1], R[2] * k[2], p[0], R[3] * k[0], R[4] * k[1], R[5] * k[2], p[1], R[6] * k[0], R[7] * k[1], R[8] * k[2], p[2]]);
  });
  (route?.down ?? []).forEach((t, i) => {
    const { R, k, p } = parts(`route.down[${i}]`, t);
    if (k.some((x) => x === 0)) fail(cmd, `route.down[${i}]: a scale of 0 has no way back`);
    const L = [R[0] / k[0], R[3] / k[0], R[6] / k[0], R[1] / k[1], R[4] / k[1], R[7] / k[1], R[2] / k[2], R[5] / k[2], R[8] / k[2]];   // diag(1/k)·Rᵀ
    then([L[0], L[1], L[2], -(L[0] * p[0] + L[1] * p[1] + L[2] * p[2]), L[3], L[4], L[5], -(L[3] * p[0] + L[4] * p[1] + L[5] * p[2]), L[6], L[7], L[8], -(L[6] * p[0] + L[7] * p[1] + L[8] * p[2])]);
  });
  return M;
}

/** 一条自由建模命令的声明（给 API 加类型的工单第 2 刀，2026-12-12）：名字、说明、参数表带着字面量类型（ApiCommandSpec<N, P>），
 *  再加程序（program）和开着的命令要点名的那几格参数（guids = 参数表里 GUID 那几格的名字）。
 *  元婴返工工单第 6 刀起是普通的系统层命令：APIRegistry 跑之前照参数表查过参数，run 经 ctx.openCommand 开一段、在里面跑 program（freeformApiModule）。 */
interface FreeformCommandSpec<N extends string, P extends Params> extends ApiCommandSpec<N, P> {
  readonly program: FreeformProgram;
  readonly guids: readonly string[];
}
type FreeformProgram = (S: MeshTables, a: Args, cmd: string) => AddedRows;
/** defineCommand（src/systems/api/registry.ts）的自由建模变体：程序收的是 (开着的那一段的读的面和把手, 参数, 命令名)，参数拿从参数表推出来的类型（不用写 `a.x as T`）。 */
function defineFreeformCommand<const N extends string, const P extends Params>(name: N, doc: string, params: P, program: (S: MeshTables, a: InferArgs<P>, cmd: string) => AddedRows): FreeformCommandSpec<N, P> {
  const guids = Object.freeze(Object.keys(params).filter((k) => params[k].schema.kind === "guid"));
  // 类型上从「收推出来的参数类型」放宽成「收一份查过的参数」：APIRegistry 叫 run 之前照这张参数表查过，
  //   查过的那一份就是 InferArgs<P> 说的样子。自由建模里这一种放宽只在这一处（同 defineCommand 里的那一处）。
  return Object.freeze({ name, doc, params, program: program as FreeformProgram, guids });
}

const ADD_MOVE_AND_PICK_COMMANDS = [
  defineFreeformCommand("mesh.add_primitive", "Adds a primitive (box, plane, cylinder, cone, sphere, circle loop, square loop) to the freeform geometry; lengths in meters.", {
    asset: GUID,
    kind: { schema: { kind: "string" }, doc: `One of ${KINDS.join(", ")}.` },
    frame: { schema: { kind: "record", fields: { o: { schema: VEC3 }, x: { schema: VEC3 }, y: { schema: VEC3 }, z: { schema: VEC3 } } }, doc: "Where it goes: origin o and the three axes x, y, z, in meters." },
    size: { schema: VEC3, doc: "Box: width, depth, height; cylinder / cone: radius, radius, height; sphere: radius x3; plane / square loop: width, depth, 0; circle loop: x radius, y radius, 0." },
    segments: { schema: NUM, optional: true, doc: "Segments around for round kinds (3 to 1024; default 16)." },
  }, (S, a, C) => {
    const kind = a.kind;
    if (!isOneOf(KINDS, kind)) fail(C, `kind: ${String(a.kind)} is not one of ${KINDS.join(", ")}`);
    const f = a.frame, fr = { o: vec(C, "frame.o", f.o), x: vec(C, "frame.x", f.x), y: vec(C, "frame.y", f.y), z: vec(C, "frame.z", f.z) };
    const det = fr.x.x * (fr.y.y * fr.z.z - fr.y.z * fr.z.y) - fr.x.y * (fr.y.x * fr.z.z - fr.y.z * fr.z.x) + fr.x.z * (fr.y.x * fr.z.y - fr.y.y * fr.z.x);
    if (!(Math.abs(det) > 0)) cancel(C, "axesNotIndependent", {}, "frame: the three axes do not span space");
    const sz = vec(C, "size", a.size), flat = isFlat(kind);
    positive(C, "size[0]", sz.x); positive(C, "size[1]", sz.y);
    if (!flat) positive(C, "size[2]", sz.z);
    const segments = has(a, "segments") ? intIn(C, "segments", a.segments, 3, 1024) : 16;
    const g = a.asset, { mesh, glue } = meshOf(C, S, g);
    return atomic(C, () => {
      // 选区照 Blender（加基本体走 EDBM_op_call_and_selectf，select_extend = false：先全不选，再选上新的、带冲刷）（2026-12-02，user「三个和blender对齐」）
      const was = { point: selectedElements(S.reader, g, "point"), edge: selectedElements(S.reader, g, "edge"), face: selectedElements(S.reader, g, "face") };
      const born = addPrimitive(mesh, { kind, frame: fr, size: [sz.x, sz.y, flat ? 0 : sz.z], segments });
      // 坐标架是左手的（三根轴的行列式是负的：照一个镜子摆的，比如在修改器镜出来的那一半上起手；2026-12-09）= 面朝里了，翻过来朝外
      if (det < 0 && born.faces.length) mesh.flipFaces(born.faces);
      for (const d of ["point", "edge", "face"] as const) {
        if (was[d].length) glue.columns.write(d, MESH_COLUMNS.selected, was[d], was[d].map(() => 0));
        const rows = d === "point" ? born.points : d === "edge" ? born.edges : born.faces;
        if (rows.length) glue.columns.write(d, MESH_COLUMNS.selected, [...rows], rows.map(() => 1));
      }
      return born;
    });
  }),

  defineFreeformCommand("mesh.transform_points", "Moves points by an affine transform (3x4, row major, meters). Writes point.position directly; nothing else changes.", {
    asset: GUID, points: ROWS("the points to move"),
    matrix: { schema: { kind: "numbers" }, doc: "12 numbers: [r00 r01 r02 tx, r10 r11 r12 ty, r20 r21 r22 tz], translation in meters." },
    correct_face_attributes: CORRECT(false),
  }, (S, a, C) => {
    const { mesh } = meshOf(C, S, a.asset, true, a.correct_face_attributes === true);   // 第四十六刀：读、挪都经接口（原来直接读写 point.position）
    const x = Array.from(a.matrix);
    if (x.length !== 12) fail(C, `matrix: has ${x.length} numbers, not 12`);
    x.forEach((v, i) => finite(C, `matrix[${i}]`, v));
    const rows = rowsOf(C, mesh, "point", a.points, "points");   // 同一个变换：重复无害
    if (!rows.length) return NONE;
    atomic(C, () => transformPoints(mesh, rows, x));   // 第四十八刀：几何那一段在 ops/transform-points.ts（公共乱走的对照在内存版上跑同一个文件）
    return NONE;
  }),

  // 2026-12-05（Claude Fable 5.2，部件引擎工单第 5 刀）：和 part.transform 对着的那一条——参数是同一块变换（挪、转、缩加一个中心），收点、边、面三样
  //   （和 mesh.delete_elements、mesh.duplicate 一个样子）。selection.transform 把同一份参数原样交给两家。几何那一段在 ops/transform.ts。
  defineFreeformCommand("mesh.transform", "Moves, rotates and scales points / edges / faces: first scale along this geometry's axes, then rotate, then move, all about pivot (the same transform part.transform takes). An edge brings its two points, a face the points around it. Writes point.position; nothing else changes.", {
    asset: GUID, points: ROWS("points", true), edges: ROWS("edges", true), faces: ROWS("faces", true),
    transform: { schema: TRANSFORM_SCHEMA, doc: "What to do, in this geometry's own space (meters, degrees); a key left out is not done." },
    pivot: { schema: VEC3_SCHEMA, optional: true, doc: "The center for the scale and the rotation, in this geometry's own space, meters (default: the origin)." },
    correct_face_attributes: CORRECT(false),
  }, (S, a, C) => {
    const { mesh } = meshOf(C, S, a.asset, true, a.correct_face_attributes === true);
    const t = a.transform;
    if (t.rotation && t.rotation.axis.every((x) => x === 0)) fail(C, "rotation.axis is zero");
    if (t.scale_axes_rotation && t.scale_axes_rotation.axis.every((x) => x === 0)) fail(C, "scale_axes_rotation.axis is zero");
    const points = rowsOf(C, mesh, "point", a.points, "points"), edges = rowsOf(C, mesh, "edge", a.edges, "edges"), faces = rowsOf(C, mesh, "face", a.faces, "faces");   // 同一个变换：重复无害
    if (!points.length && !edges.length && !faces.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");   // 2026-12-11：以前照常结束、什么都不说（公共乱走「不许悄悄什么都没做」那一道撞到）；同 mesh.shrink_fatten
    const c = has(a, "pivot") ? vec(C, "pivot", a.pivot) : { x: 0, y: 0, z: 0 };
    if (!t.translation && !t.rotation && !t.scale) return NONE;
    const x = affineOf(t, [c.x, c.y, c.z]);
    atomic(C, () => transformElements(mesh, points, edges, faces, x));
    return NONE;
  }),

  // 2026-12-06（Claude Fable 5.2，部件引擎工单第 8 刀）：整份几何做一块变换——统筹的系统（部件引擎的 part.setOrigin）不认识行号，只说「这样东西的整份几何」。
  //   「整份」有哪些点只有这一家知道。经 API 的登记里这一家的声明（GEOMETRY 里的 transformAll）被找到。
  defineFreeformCommand("mesh.transform_all", "Moves, rotates and scales the whole geometry of this asset (every point): the same transform mesh.transform takes, with nothing to name. Writes point.position; nothing else changes.", {
    asset: GUID,
    transform: { schema: TRANSFORM_SCHEMA, doc: "What to do, in this geometry's own space (meters, degrees); a key left out is not done." },
    pivot: { schema: VEC3_SCHEMA, optional: true, doc: "The center for the scale and the rotation, in this geometry's own space, meters (default: the origin)." },
  }, (S, a, C) => {
    const { mesh } = meshOf(C, S, a.asset, false);
    const t = a.transform;
    if (t.rotation && t.rotation.axis.every((x) => x === 0)) fail(C, "rotation.axis is zero");
    if (t.scale_axes_rotation && t.scale_axes_rotation.axis.every((x) => x === 0)) fail(C, "scale_axes_rotation.axis is zero");
    const c = has(a, "pivot") ? vec(C, "pivot", a.pivot) : { x: 0, y: 0, z: 0 };
    if (!t.translation && !t.rotation && !t.scale) return NONE;
    const rows = mesh.allPoints();
    if (!rows.length) return NONE;
    const x = affineOf(t, [c.x, c.y, c.z]);
    atomic(C, () => transformPoints(mesh, rows, x));
    return NONE;
  }),

  // 整份几何换成给的这一份表（2026-12-08，Claude Opus 5.5；修改器工单第 5 刀「应用」）：经 API 的登记里这一家的声明（GEOMETRY 里的 replaceAll）被找到。
  //   不开编辑网格：照行号一行一行写（加列 → 加行 → 写格子 → 删行，src/utilities/attribute-tables 的 tableEdits），一条命令里写完，真相六列的规矩写完之后查一次。
  //   新出来的列只认这种几何类型的内置列（声明问几何类型的 builtinColumnOf）；别的 = 没做。这一家不知道给的表是谁算的。
  defineFreeformCommand("mesh.replace_all", "Replaces the whole geometry of this asset with the given tables (domain -> { rows, dead, columns: name -> { tuple_size, values } }): the stored elements keep their indices, extra elements are added at the end, elements dead in the given tables are deleted, and only the values that differ are written. An attribute the stored geometry lacks is added only if it is one of the mesh's built-in attributes. The mesh rules are checked once, after everything is written.", {
    asset: GUID,
    tables: { schema: { kind: "json" }, doc: "The whole geometry, as tables (AttributeTablesJson): index attributes already point at elements of these tables." },
  }, (S, a, C) => {
    const g = a.asset;
    if (!S.reader.has(g)) cancel(C, "assetNotFound", { guid: g }, `asset: ${g} is not in this file`);
    const to = tablesFromJson(a.tables);
    if (typeof to === "string") fail(C, `tables: ${to}`);
    const edits = tableEdits(attributeTablesOf(S.reader, g), to);
    if (typeof edits === "string") cancel(C, "cannotReplace", { guid: g }, edits);
    for (const e of edits) for (const name of e.addColumns) {
      if (!builtinColumnOf(MESH_GEOMETRY_TYPE, e.domain, name)) cancel(C, "columnNotDeclared", { guid: g, table: e.domain, column: name }, `${e.domain}.${name} is not a built-in column of a mesh`);
    }
    for (const e of edits) {
      const t = meshTable(S.reader, S, g, e.domain)!;
      for (const name of e.addColumns) t.addColumn(builtinColumnOf(MESH_GEOMETRY_TYPE, e.domain, name)!);
      if (e.addRows) { const rows = t.addRows(e.addRows); if (e.domain === "face") for (const f of rows) tableFaces.push(f);   /* 十几万张面一次展开成参数会撑爆调用栈（模型进出工单第 4 刀，2026-12-29） */ }
      for (const s of e.set) t.set(s.name, s.rows, s.values);
      if (e.removeRows.length) t.removeRows(e.removeRows);
    }
    return NONE;
  }),

  // 2026-11-28（Claude Opus 5.5，上岸表第 14 件剩下的「软选择」）：软选择时每个点挪的不一样（Blender 移动乘位移、旋转乘角度、缩放乘位移），
  //   一个仿射变换说不了，自由建模交给变换这一族工具的那一半（src/freeform/tools/transform-elements.ts）算好每个点的新位置交到这里。点名的点挪到给的位置，别的不动。
  defineFreeformCommand("mesh.move_points", "Moves points to the given positions (this geometry's own space, meters). Writes point.position directly; nothing else changes. Used by proportional editing, where each point moves by its own amount.", {
    asset: GUID, points: ROWS("the points to move"),
    new_positions: { schema: { kind: "numbers", allowEmpty: true }, doc: "x y z for each point, in the same order as points, meters." },
    correct_face_attributes: CORRECT(false),
  }, (S, a, C) => {
    const { mesh } = meshOf(C, S, a.asset, true, a.correct_face_attributes === true);
    const rows = rowsOf(C, mesh, "point", a.points, "points", "refuse"), xyz = Array.from(a.new_positions);
    if (xyz.length !== 3 * rows.length) fail(C, `new_positions: has ${xyz.length} numbers for ${rows.length} points (need ${3 * rows.length})`);
    xyz.forEach((v, i) => finite(C, `new_positions[${i}]`, v));
    if (!rows.length) return NONE;
    atomic(C, () => mesh.movePoints(rows, xyz));
    return NONE;
  }),

  // 2026-12-08（Claude Opus 5.5；user 12-08「alt s没有做」）：膨胀 / 收缩（Blender 的 Shrink / Fatten）。法向和等厚的倍数怎么取在 ops/shrink-fatten.ts。
  //   和挤出的「沿各自法向」分开：那条先挤再挪，这条只挪；给了面的点只看给的面（Blender 的面选择模式），别的点照点的法向。
  defineFreeformCommand("mesh.shrink_fatten", "Moves each point along its own normal by the same distance, the way Blender's Shrink/Fatten does: a point on given faces uses the angle-weighted normal of those faces, any other point the angle-weighted normal of all faces around it. An edge brings its two points, a face the points around it. Writes point.position; nothing else changes.", {
    asset: GUID, points: ROWS("points", true), edges: ROWS("edges", true), faces: ROWS("faces", true),
    distance: { schema: NUM, doc: "How far each point moves along its normal, meters; > 0 = fatten (outward), < 0 = shrink." },
    even: { schema: { kind: "boolean" }, optional: true, doc: "Offset Even: scale each point by its shell factor so the thickness stays even (default false, as in Blender)." },
  }, (S, a, C) => {
    const distance = finite(C, "distance", a.distance);
    const { mesh } = meshOf(C, S, a.asset);
    const input = { faces: rowsOf(C, mesh, "face", a.faces, "faces"), edges: rowsOf(C, mesh, "edge", a.edges, "edges"), points: rowsOf(C, mesh, "point", a.points, "points") };   // 同一个挪法：重复无害
    if (!input.faces.length && !input.edges.length && !input.points.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");
    const moved = atomic(C, () => shrinkFatten(mesh, input, distance, a.even === true));
    if (!moved.length) mesh.comment({ code: "nothingMoved" });   // 距离是零、一个点的法向都算不出来
    return NONE;
  }),

  // 2026-11-28（Claude Opus 5.5，上岸表第 14 件剩下的「选成环、扩选」；user 11-28「catsup: 加上选成环、扩选、软选择」）：
  //   照 Blender 4.5.0 editmesh_select.cc 的 mouse_mesh_loop / EDBM_select_more / EDBM_select_less；走法在 src/freeform/ops/select-walk.ts、select-more.ts。
  //   只写选中那一列（点名的列，胶水的事），几何一格不动。离光标最近的那条边由选择工具找（Blender 也是先找最近的边）。
  defineFreeformCommand("mesh.select_loop", "Selects a loop the way Blender's Loop Select does (mouse_mesh_loop). Give the edge, point or face that was clicked: an edge = edge loop (or ring) from it; a point = the points of the loop (Blender's vertex mode); a face = the face loop (Blender's face mode). For a point or face, the start edge is its edge nearest the cursor ray, as Blender takes the edge nearest the cursor. On a boundary edge whose loop is already all selected, it takes the whole boundary instead (and back), as Blender cycles.", {
    asset: GUID,
    edge: { schema: NUM, optional: true, doc: "Index of the clicked edge (start edge)." },
    point: { schema: NUM, optional: true, doc: "Index of the clicked point: select the points of the loop through its edge nearest the ray." },
    face: { schema: NUM, optional: true, doc: "Index of the clicked face: select the face loop across its edge nearest the ray." },
    ray: { schema: { kind: "numbers" }, optional: true, doc: "With point or face: the cursor ray in this geometry's own space, [ox, oy, oz, dx, dy, dz] (meters)." },
    ring: { schema: { kind: "boolean" }, optional: true, doc: "Edge ring instead of edge loop (Blender's Ctrl+Alt click; ignored for face, as in Blender). Default false." },
    mode: { schema: { kind: "string" }, optional: true, doc: "replace (default): clear this geometry's selection first, then select; toggle: deselect when the start edge is already selected, else add (Blender's Shift+Alt click); add: always add, never take out (Shift double-click); remove: always take the loop out (Ctrl double-click)." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset);
    const given = (["edge", "point", "face"] as const).filter((k) => has(a, k));
    if (given.length !== 1) fail(C, "give exactly one of edge, point, face");
    const target: Dom = given[0], ring = a.ring === true, mode = has(a, "mode") ? a.mode : "replace";
    if (mode !== "replace" && mode !== "toggle" && mode !== "add" && mode !== "remove") fail(C, `mode: ${String(a.mode)} is not replace, toggle, add or remove`);
    const [row] = rowsOf(C, mesh, target, [a[target]], target);
    let e = row;
    if (target !== "edge") {
      if (a.ray === undefined) fail(C, "ray: needed with point or face");
      const r = Array.from(a.ray);
      if (r.length !== 6) fail(C, `ray: has ${r.length} numbers, not 6`);
      r.forEach((v, i) => finite(C, `ray[${i}]`, v));
      const cands = target === "point" ? mesh.edgesOfPoint(row) : mesh.ringCorners(row).map((c) => mesh.cornerEdge(c)).filter((x) => x >= 0);
      e = nearestToRay(mesh, cands, r);
      if (e < 0) { mesh.comment({ code: "noLoopHere", [target]: row }); return NONE; }
    }
    const on = (d: Dom, x: number) => glue.columns.read(d, "selected", [x])[0] === 1;
    // 「这条边选着没有」照 Blender 那一种选择模式冲刷过的样子：点模式 = 两头都选着；边模式 = 它自己；面模式 = 挨着它的面有一张选着
    const edgeOn = (x: number): boolean => {
      if (target === "edge") return on("edge", x);
      const [u, v] = mesh.edgePoints(x);
      return target === "point" ? on("point", u) && on("point", v) : mesh.facesOnPair(u, v).some((f) => on("face", f));
    };
    const clear = mode === "replace";
    let select = true, cycle = true;
    if ((mode === "toggle" && edgeOn(e)) || mode === "remove") { select = false; cycle = false; }   // toggle 点在选着的边上 / remove = 取消，不换边界；add = 只加（双击时 Shift，2026-12-02）
    // 边界上换来换去（mouse_mesh_loop_edge）：边环上的已经全是要的样子 = 换成整圈边界；整圈边界也全是 = 换回边环。数在清之前（同 Blender）
    const allAre = (xs: readonly number[]) => xs.length > 0 && xs.every((x) => edgeOn(x) === select);
    let edges: number[] = [], faces: number[] = [];
    if (target === "face") faces = walkFaceLoop(mesh, e);
    else if (ring) edges = walkEdgeRing(mesh, e);
    else {
      const n = edgeFaceCount(mesh, e);
      let boundary = false;
      if (cycle && n === 1 && allAre(walkEdgeLoop(mesh, e))) boundary = !allAre(walkEdgeBoundary(mesh, e));
      edges = boundary ? walkEdgeBoundary(mesh, e) : n > 2 ? walkEdgeLoopNonManifold(mesh, e) : walkEdgeLoop(mesh, e);
    }
    let changed = 0;
    const put = (d: Dom, rows: readonly number[], v: boolean) => {
      const diff = [...new Set(rows)].filter((x) => on(d, x) !== v);
      if (diff.length) { glue.columns.write(d, MESH_COLUMNS.selected, diff, diff.map(() => (v ? 1 : 0))); changed += diff.length; }
    };
    const wanted = new Set(target === "face" ? faces : target === "edge" ? edges : edges.flatMap((x) => mesh.edgePoints(x)));   // 点模式：选边 = 选它的两头（Blender 冲刷）
    if (clear) for (const d of ["point", "edge", "face"] as const) put(d, selectedElements(S.reader, a.asset, d).filter((x) => !(d === target && wanted.has(x))), false);
    put(target, [...wanted], select);
    // Blender（mouse_mesh_loop 末尾「Sets as active, useful for other tools」）：选上的时候点中的那一个成为 Active Selection；替换时先全不选，选择清单跟着清
    if (clear) glue.active.set(null);
    if (select && on(target, row)) glue.active.set({ domain: target, row });
    if (!edges.length && !faces.length) mesh.comment({ code: "noLoopHere", edge: e });
    else if (!changed) mesh.comment({ code: "selectionUnchanged" });
    return NONE;
  }),

  // 2026-11-29（Claude Opus 5.5）：L / Shift+L = 选连着的一块 / 拿掉（Blender Select Linked Pick；走法在 src/freeform/ops/select-linked.ts）。只写选中那一列。
  defineFreeformCommand("mesh.select_linked", "Selects everything linked to the clicked point, edge or face, the way Blender's Select Linked Pick does (L; no delimit): the points reachable along edges, given back as the clicked kind (points, edges or faces). deselect = take them out of the selection instead (Shift+L).", {
    asset: GUID,
    point: { schema: NUM, optional: true, doc: "Index of the clicked point." },
    edge: { schema: NUM, optional: true, doc: "Index of the clicked edge." },
    face: { schema: NUM, optional: true, doc: "Index of the clicked face." },
    deselect: { schema: { kind: "boolean" }, optional: true, doc: "Take the linked part out of the selection instead of adding it (default false)." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset);
    const given = (["point", "edge", "face"] as const).filter((k) => has(a, k));
    if (given.length !== 1) fail(C, "give exactly one of point, edge, face");
    const d: Dom = given[0], [row] = rowsOf(C, mesh, d, [a[d]], d);
    const r = selectLinked(mesh, d === "point" ? { point: row } : d === "edge" ? { edge: row } : { face: row });
    const off = a.deselect === true, now = new Set(selectedElements(S.reader, a.asset, r.domain));
    const diff = r.rows.filter((x) => now.has(x) === off);
    if (diff.length) glue.columns.write(r.domain, MESH_COLUMNS.selected, diff, diff.map(() => (off ? 0 : 1)));
    else mesh.comment({ code: "selectionUnchanged" });
    return NONE;
  }),

  // 2026-11-30（Claude Opus 5.5）：选它和挨着的（SketchUp 的双击；走法在 src/freeform/ops/select-around.ts）。三维的双击现在选环、不叫这一条，界面上没有入口。只往选区里加，只写选中那几列。
  defineFreeformCommand("mesh.select_around", "Selects the clicked element and what touches it, the way a double-click does in SketchUp: a face = the faces reached from it across edges not marked sharp, and their edges (Blender Select Linked with delimit Sharp); an edge = the edge and the faces on either side; a point = the point and the points joined to it by an edge. Points of a face or edge are not added. Adds to the selection; deselect = take the same elements out instead (Ctrl double-click).", {
    asset: GUID,
    point: { schema: NUM, optional: true, doc: "Index of the clicked point." },
    edge: { schema: NUM, optional: true, doc: "Index of the clicked edge." },
    face: { schema: NUM, optional: true, doc: "Index of the clicked face." },
    deselect: { schema: { kind: "boolean" }, optional: true, doc: "Take them out of the selection instead of adding (default false)." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset);
    const given = (["point", "edge", "face"] as const).filter((k) => has(a, k));
    if (given.length !== 1) fail(C, "give exactly one of point, edge, face");
    const d: Dom = given[0], [row] = rowsOf(C, mesh, d, [a[d]], d), off = a.deselect === true;
    const r = selectAround(mesh, d === "point" ? { point: row } : d === "edge" ? { edge: row } : { face: row }, (e) => edgeHasMark(glue, "sharp_edge", e));
    let changed = 0;
    for (const k of ["point", "edge", "face"] as const) {
      const now = new Set(selectedElements(S.reader, a.asset, k)), flip = r[k].filter((x) => now.has(x) === off);
      if (flip.length) { glue.columns.write(k, MESH_COLUMNS.selected, flip, flip.map(() => (off ? 0 : 1))); changed += flip.length; }
    }
    if (!changed) mesh.comment({ code: "selectionUnchanged" });
    return NONE;
  }),
] as const;

/** 扩选 / 缩选（Blender 的 Select More / Less）：两条声明共用参数表和程序（more = 扩还是缩）。 */
const SELECT_MORE_LESS_PARAMS = {
  asset: GUID,
  face_step: { schema: BOOL, optional: true, doc: "Blender's Face Step: step across faces sharing a point (default true); false = across edges." },
} as const satisfies Params;
const selectMoreOrLess = (more: boolean) => (S: MeshTables, a: InferArgs<typeof SELECT_MORE_LESS_PARAMS>, C: string): AddedRows => {
  const { mesh, glue } = meshOf(C, S, a.asset);
  const g = a.asset, faceStep = a.face_step !== false;
  const now = { points: selectedElements(S.reader, g, "point"), edges: selectedElements(S.reader, g, "edge"), faces: selectedElements(S.reader, g, "face") };
  const r = selectMoreLess(mesh, { points: new Set(now.points), edges: new Set(now.edges), faces: new Set(now.faces) }, more, faceStep);
  let changed = 0;
  for (const [d, before, after0] of [["point", now.points, r.points], ["edge", now.edges, r.edges], ["face", now.faces, r.faces]] as const) {
    // 缩选：一种图元再缩就空了 = 这一种不动（user 11-30「-不应该缩没吧」；和 Blender 不一样：Blender 一张面再缩会清空）
    const after = !more && after0.length === 0 && before.length > 0 ? before : after0;
    const A = new Set(after), B = new Set(before), add = after.filter((x) => !B.has(x)), off = before.filter((x) => !A.has(x));
    if (add.length) glue.columns.write(d, MESH_COLUMNS.selected, add, add.map(() => 1));
    if (off.length) glue.columns.write(d, MESH_COLUMNS.selected, off, off.map(() => 0));
    changed += add.length + off.length;
  }
  if (!changed) mesh.comment({ code: "selectionUnchanged" });
  return NONE;
};
const SELECT_MORE_LESS_COMMANDS = [
  defineFreeformCommand("mesh.select_more", "Grows the selection by one step the way Blender's Select More does (region_extend). Points, edges and faces are each grown on their own, as in Blender's vertex, edge and face select modes.", SELECT_MORE_LESS_PARAMS, selectMoreOrLess(true)),
  defineFreeformCommand("mesh.select_less", "Shrinks the selection by one step the way Blender's Select Less does (region_extend, contract). Points, edges and faces are each shrunk on their own, as in Blender's vertex, edge and face select modes. Unlike Blender, a kind that would shrink to nothing is left as it is.", SELECT_MORE_LESS_PARAMS, selectMoreOrLess(false)),
] as const;

// 2026-11-30（Claude Opus 5.5；user 11-30「catsup 开一个worktree把欠的做了，只要做命令，不需要接用户态层」= Blender 键表「选」那一节新程序没有的几样）：
//   最短路径 / 填满区域、选相似、选非流形、隔一个取消、尖锐边、随机、镜像选。算法在 src/freeform/ops/select-path.ts、select-similar.ts、select-misc.ts。
//   只写选中那一列，几何一格不动。Blender 只认一种选择模式的几样由 kind 说是哪一种（我们三列各记各的，同 select-more.ts 开头那段）。
const KIND_PARAM = { schema: { kind: "string" }, doc: "point, edge or face." } as const;
const kindOf = (C: string, field: string, v: unknown): Dom => { if (v !== "point" && v !== "edge" && v !== "face") fail(C, `${field}: ${String(v)} is not point, edge or face`); return v; };
/** 把 rows 这一种的选中设成 on（只写变了的格），交回写了几格。 */
const putSel = (glue: MeshGlue, w: AssetReader, g: Guid, d: Dom, rows: readonly number[], on: boolean): number => {
  const now = new Set(selectedElements(w, g, d)), diff = [...new Set(rows)].filter((x) => now.has(x) !== on);
  if (diff.length) glue.columns.write(d, MESH_COLUMNS.selected, diff, diff.map(() => (on ? 1 : 0)));
  return diff.length;
};
const flagArg = (C: string, a: Args, k: string, dflt: boolean): boolean => { if (!has(a, k)) return dflt; const v = a[k]; if (typeof v !== "boolean") fail(C, `${k}: ${String(v)} is not true or false`); return v; };

const SELECT_AND_EXTRUDE_COMMANDS = [
  defineFreeformCommand("mesh.select_shortest_path", "Selects the shortest path between two points, edges or faces, the way Blender's Pick Shortest Path does (Ctrl+click; BM_mesh_calc_path_*): if every element on the path is already selected they are all deselected, else all selected. fill = select the whole region between the two instead (Blender's Fill Region, Ctrl+Shift+click). When from and to are the same, or no path joins them, only to is toggled, as in Blender.", {
    asset: GUID, domain: KIND_PARAM,
    from: { schema: NUM, optional: true, doc: "Index of the element the path starts at. Left out = the Active Selection (Blender's active element); no Active Selection of that kind = says so and changes nothing." },
    to: { schema: NUM, doc: "Index of the element the path ends at (the clicked one)." },
    face_step: { schema: { kind: "boolean" }, optional: true, doc: "Blender's Face Stepping: also step across faces (points: to points of the face not beside it; edges: across faces instead of along points, giving edge rings; faces: across shared points). Default false." },
    topology_distance: { schema: { kind: "boolean" }, optional: true, doc: "Blender's Topology Distance: count steps instead of measuring length. Default false." },
    fill: { schema: { kind: "boolean" }, optional: true, doc: "Blender's Fill Region: select every element between the two ends (default false)." },
    skip: { schema: NUM, optional: true, doc: "Checker along the path: how many to leave out in each repeat (0 or more; default 0 = none left out). Not used with fill." },
    nth: { schema: NUM, optional: true, doc: "Checker along the path: how many to take in each repeat (1 or more; default 1)." },
    offset: { schema: NUM, optional: true, doc: "Checker along the path: shift of the repeat (whole number; default 0)." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset), g = a.asset, d = kindOf(C, "domain", a.domain);
    const [to] = rowsOf(C, mesh, d, [a.to], "to");
    let from: number;
    if (has(a, "from")) [from] = rowsOf(C, mesh, d, [a.from], "from");
    else { const act = glue.active.get(); if (!act || act.domain !== d) { mesh.comment({ code: "noActiveSelection", kind: d }); return NONE; } from = act.row; }
    const params = { faceStep: flagArg(C, a, "face_step", false), topologyDistance: flagArg(C, a, "topology_distance", false) }, fill = flagArg(C, a, "fill", false);
    const interval = { skip: has(a, "skip") ? intIn(C, "skip", a.skip, 0, 1e6) : 0, nth: has(a, "nth") ? intIn(C, "nth", a.nth, 1, 1e6) : 1, offset: has(a, "offset") ? intIn(C, "offset", a.offset, -1e6, 1e6) : 0 };
    let path: number[] | null = null;
    if (from !== to) path = fill ? pathRegion(mesh, d, from, to) : d === "point" ? pathPoints(mesh, from, to, params) : d === "edge" ? pathEdges(mesh, from, to, params) : pathFaces(mesh, from, to, params);
    const now = new Set(selectedElements(S.reader, g, d));
    let changed = 0;
    if (path && path.length) {
      const on = !path.every((x) => now.has(x));   // 全选着 = 拿掉，不然全选上（Blender 的 all_set）
      const take = fill ? path : path.filter((_, i) => checkerTest(interval, i - 1));   // 有序的路径从 -1 数起（Blender 的 depth = -1）
      changed = putSel(glue, S.reader, g, d, take, on);
    } else {
      if (from !== to) mesh.comment({ code: "noPathHere", kind: d, from, to });
      changed = putSel(glue, S.reader, g, d, [to], !now.has(to));
    }
    // Blender（editmesh_path.cc，track_active）：做完之后终点选着 = 它成为 Active Selection；没选着的由收尾清
    if (glue.columns.read(d, "selected", [to])[0] === 1) glue.active.set({ domain: d, row: to });
    if (!changed) mesh.comment({ code: "selectionUnchanged" });
    return NONE;
  }),

  defineFreeformCommand("mesh.select_similar", "Adds elements similar to the selected ones of the same kind, the way Blender's Select Similar does (Shift+G). The kind comes from type. Never deselects.", {
    asset: GUID,
    type: { schema: { kind: "string" }, doc: `One of ${SIMILAR_TYPES.join(", ")}. Lengths and areas in meters; edge_length compares squared lengths, as Blender does.` },
    compare: { schema: { kind: "string" }, optional: true, doc: "equal (default), greater or less (Blender's Compare; not used by the yes/no types, and edge_face_angle always uses equal, as in Blender)." },
    threshold: { schema: NUM, optional: true, doc: "Blender's Threshold (0 to 100000; default 0.01, Blender's tool setting default). Angles: threshold × pi radians." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset), g = a.asset;
    const type = a.type;
    if (!isOneOf(SIMILAR_TYPES, type)) fail(C, `type: ${String(a.type)} is not one of ${SIMILAR_TYPES.join(", ")}`);
    const compare = a.compare ?? "equal";
    if (!isOneOf(SIMILAR_COMPARES, compare)) fail(C, `compare: ${String(a.compare)} is not equal, greater or less`);
    const threshold = has(a, "threshold") ? finite(C, "threshold", a.threshold) : 0.01;
    if (!(threshold >= 0 && threshold <= 100000)) fail(C, `threshold: ${threshold} must be from 0 to 100000`);
    const d = kindOfSimilar(type), sel = selectedElements(S.reader, g, d).filter((x) => (d === "point" ? mesh.pointAlive(x) : d === "edge" ? mesh.edgeAlive(x) : mesh.faceAlive(x)));
    if (!sel.length) { mesh.comment({ code: "nothingSelected", kind: d }); return NONE; }
    const col = (dom: Dom, name: MeshColumnName) => (x: number) => glue.columns.read(dom, name, [x])[0] ?? null;
    const seam = col("edge", "uv_seam"), sharp = col("edge", "sharp_edge"), mat = col("face", "material_slot");
    const add = selectSimilar(mesh, type, compare, threshold, sel, allOf(mesh, d), { seam: (e) => seam(e) === 1, sharp: (e) => sharp(e) === 1, material: (f) => mat(f) as number | null });
    if (!putSel(glue, S.reader, g, d, add, true)) mesh.comment({ code: "selectionUnchanged" });
    return NONE;
  }),

  defineFreeformCommand("mesh.select_non_manifold", "Selects the non-manifold parts the way Blender's Select All by Trait > Non Manifold does: points that are not manifold (points), and edges that are wire, boundary, between more than two faces, or between two faces whose windings disagree. Points go into the point selection, edges into the edge selection.", {
    asset: GUID,
    extend: { schema: { kind: "boolean" }, optional: true, doc: "Keep the current selection (default true); false = clear points, edges and faces first." },
    wire: { schema: { kind: "boolean" }, optional: true, doc: "Wire edges (no faces). Default true." },
    boundary: { schema: { kind: "boolean" }, optional: true, doc: "Boundary edges (one face). Default true." },
    multi_face: { schema: { kind: "boolean" }, optional: true, doc: "Edges with more than two faces. Default true." },
    non_contiguous: { schema: { kind: "boolean" }, optional: true, doc: "Edges between two faces with opposite windings. Default true." },
    points: { schema: { kind: "boolean" }, optional: true, doc: "Points that are loose, on wire or many-face edges, or where faces around them do not form one fan. Default true." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset), g = a.asset;
    const o = { wire: flagArg(C, a, "wire", true), boundary: flagArg(C, a, "boundary", true), multiFace: flagArg(C, a, "multi_face", true), nonContiguous: flagArg(C, a, "non_contiguous", true), verts: flagArg(C, a, "points", true) };
    const r = selectNonManifold(mesh, o);
    let changed = 0;
    if (!flagArg(C, a, "extend", true)) {
      glue.active.set(null);   // Blender：先全不选，选择清单跟着清
      const keep = { point: new Set(r.points), edge: new Set(r.edges), face: new Set<number>() };
      for (const d of ["point", "edge", "face"] as const) changed += putSel(glue, S.reader, g, d, selectedElements(S.reader, g, d).filter((x) => !keep[d].has(x)), false);
    }
    changed += putSel(glue, S.reader, g, "point", r.points, true) + putSel(glue, S.reader, g, "edge", r.edges, true);
    if (!changed) mesh.comment({ code: "selectionUnchanged" });
    return NONE;
  }),

  defineFreeformCommand("mesh.select_nth", "Deselects every Nth element the way Blender's Checker Deselect does: walks the selected elements connected to the start one, layer by layer, and deselects those whose layer falls in the skip part of the repeat. Give at most one start as point, edge or face; none given = the Active Selection (Blender's active element), and no Active Selection = says so and changes nothing. A start that is not selected = says so and changes nothing.", {
    asset: GUID,
    point: { schema: NUM, optional: true, doc: "Index of the start point." },
    edge: { schema: NUM, optional: true, doc: "Index of the start edge." },
    face: { schema: NUM, optional: true, doc: "Index of the start face." },
    skip: { schema: NUM, optional: true, doc: "How many to deselect in each repeat (1 or more; default 1). Blender's Deselected." },
    nth: { schema: NUM, optional: true, doc: "How many to keep in each repeat (1 or more; default 1). Blender's Selected." },
    offset: { schema: NUM, optional: true, doc: "Shift of the repeat (whole number; default 0)." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset), g = a.asset;
    const given = (["point", "edge", "face"] as const).filter((k) => has(a, k));
    if (given.length > 1) fail(C, "give at most one of point, edge, face");
    const interval = { skip: has(a, "skip") ? intIn(C, "skip", a.skip, 1, 1e6) : 1, nth: has(a, "nth") ? intIn(C, "nth", a.nth, 1, 1e6) : 1, offset: has(a, "offset") ? intIn(C, "offset", a.offset, -1e6, 1e6) : 0 };
    // 2026-11-30（user：「行号最小完全是随机的」）：不再退到行号最小的那个。2026-12-02（上岸表第 126 件）：起点没给 = 读 Active Selection；没有 = 说一句、什么都不改。
    const act = given.length ? null : glue.active.get();
    if (!given.length && !act) { mesh.comment({ code: "noActiveSelection" }); return NONE; }
    const d: Dom = given.length ? given[0] : act!.domain, start = given.length ? rowsOf(C, mesh, d, [a[d]], d)[0] : act!.row;
    const sel = new Set(selectedElements(S.reader, g, d).filter((x) => (d === "point" ? mesh.pointAlive(x) : d === "edge" ? mesh.edgeAlive(x) : mesh.faceAlive(x))));
    if (!sel.has(start)) { mesh.comment({ code: "startNotSelected", kind: d, row: start }); return NONE; }
    if (!putSel(glue, S.reader, g, d, checkerDeselect(mesh, d, start, sel, interval), false)) mesh.comment({ code: "selectionUnchanged" });
    return NONE;
  }),

  defineFreeformCommand("mesh.select_sharp_edges", "Selects edges between exactly two faces whose normals differ by more than sharpness, the way Blender's Select Sharp Edges does. Adds to the edge selection.", {
    asset: GUID,
    sharpness: { schema: NUM, optional: true, doc: "Radians (0.01 degrees to pi; default 30 degrees, as in Blender)." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset);
    const sharpness = has(a, "sharpness") ? finite(C, "sharpness", a.sharpness) : (30 * Math.PI) / 180;
    if (!(sharpness >= (0.01 * Math.PI) / 180 - 1e-12 && sharpness <= Math.PI + 1e-9)) fail(C, `sharpness: ${sharpness} must be from 0.01 degrees to pi`);
    if (!putSel(glue, S.reader, a.asset, "edge", selectSharpEdges(mesh, sharpness), true)) mesh.comment({ code: "selectionUnchanged" });
    return NONE;
  }),

  defineFreeformCommand("mesh.select_random", "Selects (or deselects) a random share of the elements of one kind, the way Blender's Select Random does: all elements of that domain in index order, shuffled with Blender's random number generator from seed, the first ratio of them.", {
    asset: GUID, domain: KIND_PARAM,
    ratio: { schema: NUM, optional: true, doc: "Share of the elements, 0 to 1 (default 0.5)." },
    seed: { schema: NUM, optional: true, doc: "Whole number 0 or more (default 0)." },
    deselect: { schema: { kind: "boolean" }, optional: true, doc: "Deselect them instead (Blender's Action: Deselect; default false)." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset), d = kindOf(C, "domain", a.domain);
    const ratio = has(a, "ratio") ? finite(C, "ratio", a.ratio) : 0.5;
    if (!(ratio >= 0 && ratio <= 1)) fail(C, `ratio: ${ratio} must be from 0 to 1`);
    const seed = has(a, "seed") ? intIn(C, "seed", a.seed, 0, 0xffffffff) : 0;
    if (!putSel(glue, S.reader, a.asset, d, selectRandom(mesh, d, ratio, seed), !flagArg(C, a, "deselect", false))) mesh.comment({ code: "selectionUnchanged" });
    return NONE;
  }),

  defineFreeformCommand("mesh.select_mirror", "Selects the mirror image of the selection across one or more axes of this geometry's own space, the way Blender's Select Mirror does (positions within 0.00002 m; no topology mirror). Points, edges and faces are each mirrored on their own. With several axes they are done one after another, x then y then z, as in Blender.", {
    asset: GUID,
    axes: { schema: { kind: "string" }, optional: true, doc: "Letters from x, y, z (default x)." },
    extend: { schema: { kind: "boolean" }, optional: true, doc: "Keep the current selection and add the mirror (default false = the mirror replaces it)." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset), g = a.asset;
    const axesStr = has(a, "axes") ? String(a.axes) : "x";
    if (!/^[xyz]+$/.test(axesStr) || new Set(axesStr).size !== axesStr.length) fail(C, `axes: ${axesStr} must be letters from x, y, z, each at most once`);
    const extend = flagArg(C, a, "extend", false);
    if (!extend) glue.active.set(null);   // Blender：不是加选时先全不选（EDBM_flag_disable_all），选择清单跟着清
    let changed = 0, failed = 0;
    for (const axis of [0, 1, 2] as const) {
      if (!axesStr.includes("xyz"[axis])) continue;
      const live = (d: Dom) => selectedElements(S.reader, g, d).filter((x) => (d === "point" ? mesh.pointAlive(x) : d === "edge" ? mesh.edgeAlive(x) : mesh.faceAlive(x)));
      const sel = { points: live("point"), edges: live("edge"), faces: live("face") };
      if (!sel.points.length && !sel.edges.length && !sel.faces.length) continue;
      const r = selectMirror(mesh, axis, sel);
      failed += r.failed;
      const got = { point: r.points, edge: r.edges, face: r.faces };
      for (const d of ["point", "edge", "face"] as const) {
        if (!extend) { const keep = new Set(got[d]); changed += putSel(glue, S.reader, g, d, selectedElements(S.reader, g, d).filter((x) => !keep.has(x)), false); }
        changed += putSel(glue, S.reader, g, d, got[d], true);
      }
    }
    if (failed) mesh.comment({ code: "mirrorUnmatched", count: failed });
    if (!changed) mesh.comment({ code: "selectionUnchanged" });
    return NONE;
  }),

  defineFreeformCommand("mesh.extrude_region", "Extrudes the way Blender's Extrude Region does (bmo_extrude_face_region): the given faces as one region, edges and points too; then moves the new part by an offset, or each new point along its own normal direction. Lengths in meters.", {
    asset: GUID, faces: ROWS("faces", true), edges: ROWS("edges", true), points: ROWS("points", true),
    offset: { schema: VEC3, optional: true, doc: "How far the extruded part moves, meters (default [0, 0, 0] = leave it in place)." },
    along: { schema: NUM, optional: true, doc: "Instead of offset: each new point moves this far along its own normal direction (faces: as Blender's Extrude Along Normals, the angle-weighted normal of the given faces at that point; edges: of the faces beside them; points: of the faces around), meters." },
    even: { schema: { kind: "boolean" }, optional: true, doc: "With along and faces: Offset Even of Blender's Shrink/Fatten, scale each point by its shell factor so the thickness stays even (default false, as in Blender)." },
    normal_flip: { schema: { kind: "boolean" }, optional: true, doc: "Flip the normals of the new side faces (Blender's Flip Normals; default false)." },
    dissolve_ortho: { schema: { kind: "boolean" }, optional: true, doc: "Extrude Manifold: side faces perpendicular to the extrusion join the face next to them (Blender's Dissolve Orthogonal Edges; default false)." },
    steps: { schema: NUM, optional: true, doc: "Extrude this many times, each time from the part the previous time made, each time moved by offset / along (Blender's Extrude Repeat; whole number 1 to 1000, default 1)." },
  }, (S, a, C) => {
    // 2026-11-28（Claude Opus 5.5，上岸表第 12 件）：从老内核换到新的底层动作（src/freeform/ops/extrude.ts，照 Blender）
    // 2026-11-29（Claude Opus 5.5）：加 even / normalFlip / dissolveOrtho；新侧边的接缝、棱照 Blender 的 bm_extrude_region_edge_flag 从新点上两边都有面的边带过来。
    if (has(a, "offset") && has(a, "along")) fail(C, "give offset or along, not both");
    const o = has(a, "offset") ? vec(C, "offset", a.offset) : { x: 0, y: 0, z: 0 }, along = has(a, "along") ? finite(C, "along", a.along) : null;
    const { mesh, glue } = meshOf(C, S, a.asset);
    const input = { faces: rowsOf(C, mesh, "face", a.faces, "faces"), edges: rowsOf(C, mesh, "edge", a.edges, "edges"), points: rowsOf(C, mesh, "point", a.points, "points") };
    if (!input.faces.length && !input.edges.length && !input.points.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");
    const even = a.even === true, steps = stepsOf(C, a);
    atomic(C, () => { let cur = input; for (let step = 0; step < steps; step++) {   // 2026-12-02（UX 表第 44 件，打数「量 *N」「量 /N」）：照 Blender 的 Extrude Repeat，下一次从这一次长出来的那份接着挤
      const input = cur;
      const dirs = along !== null ? extrudeDirections(mesh, input) : null;
      const r = extrudeRegion(mesh, input, { normalFlip: a.normal_flip === true, dissolveOrtho: a.dissolve_ortho === true, edgesExclude: onClipPlanes(S.reader, a.asset, mesh, input.faces) });
      const at = new Float64Array(3 * r.copies.length);
      const live = r.copies.map((c) => mesh.pointAlive(c));   // 流形挤出塌掉的点只会是原来的点，新点都还在；照样只挪活着的
      const rows = r.copies.filter((_, i) => live[i]), src = r.sources.filter((_, i) => live[i]);
      mesh.pointsAt(rows, at);
      src.forEach((s, i) => {
        const d = dirs ? dirs.get(s) ?? { dir: [0, 0, 1], shell: 1 } : null, k = d ? along! * (even ? d.shell : 1) : 0;
        at[3 * i] += d ? d.dir[0] * k : o.x; at[3 * i + 1] += d ? d.dir[1] * k : o.y; at[3 * i + 2] += d ? d.dir[2] * k : o.z;
      });
      if (rows.length) mesh.movePoints(rows, at.subarray(0, 3 * rows.length));
      // 新侧边：from 里活着的边有接缝 = 带接缝，有棱 = 带棱（Blender：SEAM 有一个就开，SMOOTH 不是都有就关）
      for (const col of ["uv_seam", "sharp_edge"] as const) {
        const on = r.sideEdges.filter((s) => s.from.some((e) => mesh.edgeAlive(e) && glue.columns.read("edge", col, [e])[0] === 1)).map((s) => s.edge);
        if (on.length) glue.columns.write("edge", MESH_COLUMNS[col], on, on.map(() => 1));
      }
      // 选区照 Blender（editmesh_extrude.cc：先全不选、再选复制出来的）：复制出来的照着原来的抄了「选中」；原来的、边界上长出来的四边形（照着例子面也抄了）清掉
      const off = (d: "point" | "edge" | "face", rows: readonly number[]) => { const live = rows.filter((x) => (d === "point" ? mesh.pointAlive(x) : d === "edge" ? mesh.edgeAlive(x) : mesh.faceAlive(x))); if (live.length) glue.columns.write(d, MESH_COLUMNS.selected, live, live.map(() => 0)); };
      off("face", [...input.faces, ...r.sides]); off("edge", input.edges); off("point", r.sources);
      if (input.faces.length) for (const f of input.faces) if (mesh.faceAlive(f)) off("edge", mesh.ringCorners(f).map((c) => mesh.cornerEdge(c)));
      const copyOf = new Map(r.sources.map((s, i) => [s, r.copies[i]!] as const));
      cur = { faces: r.faces.filter((f) => mesh.faceAlive(f)), edges: r.edges.filter((e) => mesh.edgeAlive(e)), points: input.points.map((q) => copyOf.get(q)).filter((q): q is number => q !== undefined && mesh.pointAlive(q)) };
      if (!cur.faces.length && !cur.edges.length && !cur.points.length) break;
    } });
    return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
  }),

  // 2026-11-29（Claude Opus 5.5，user「解决一下自由建模的E和I没做彻底的问题，和blender对拍」）：Blender 的 Extrude Individual Faces
  //   = extrude_discrete_faces + 收缩 / 膨胀（每个新点沿它那张面的法向走；一张面的等厚倍数是 1，所以没有 even）。
  defineFreeformCommand("mesh.extrude_faces", "Extrudes each face on its own the way Blender's Extrude Individual Faces does (bmo_extrude_discrete_faces): every face gets its own copy and a ring of side faces; then each copy moves along its face's normal. Lengths in meters.", {
    asset: GUID, faces: ROWS("the faces to extrude"),
    along: { schema: NUM, optional: true, doc: "How far each face moves along its own normal, meters (default 0 = leave it in place)." },
    steps: { schema: NUM, optional: true, doc: "Extrude this many times, each time from the faces the previous time made, each time moved by along (as Blender's Extrude Repeat; whole number 1 to 1000, default 1)." },
  }, (S, a, C) => {
    const along = has(a, "along") ? finite(C, "along", a.along) : 0, steps = stepsOf(C, a);
    const { mesh, glue } = meshOf(C, S, a.asset), fs0 = rowsOf(C, mesh, "face", a.faces, "faces");
    if (!fs0.length) cancel(C, "tooFewElements", { kind: "face", need: 1, got: 0 }, "faces: give at least one face");
    atomic(C, () => { let fs = fs0; for (let step = 0; step < steps && fs.length; step++) {   // 2026-12-02（UX 表第 44 件）：下一次从这一次复制出来的面接着挤
      const no = new Map(fs.map((f) => { const n = faceNormal(mesh, f); return [f, n] as const; }));
      const planes = clipSource ? clipSource(S.reader, a.asset) : [];
      const r = extrudeFaces(mesh, fs, planes.length ? (x, y) => { const px = mesh.pointAt(x), py = mesh.pointAt(y); return planes.some(({ axis }) => px[axis] === 0 && py[axis] === 0); } : undefined);
      if (along !== 0) {
        const at = new Float64Array(3 * r.copies.length);
        mesh.pointsAt(r.copies, at);
        r.ofFace.forEach((f, i) => { const n = no.get(f)!; at[3 * i] += n[0] * along; at[3 * i + 1] += n[1] * along; at[3 * i + 2] += n[2] * along; });
        mesh.movePoints(r.copies, at);
      }
      // 选区照 Blender（edbm_extrude_discrete_faces：先全不选、再选复制出来的面）：侧面照着原面抄了「选中」，清掉；原来那一圈点、边也清掉
      const clear = (d: "point" | "edge" | "face", rows: readonly number[]) => { const live = [...new Set(rows)].filter((x) => (d === "point" ? mesh.pointAlive(x) : d === "edge" ? mesh.edgeAlive(x) : mesh.faceAlive(x))); if (live.length) glue.columns.write(d, MESH_COLUMNS.selected, live, live.map(() => 0)); };
      clear("face", r.sides); clear("point", r.sources);
      if (r.faces.length) glue.columns.write("face", MESH_COLUMNS.selected, [...r.faces], r.faces.map(() => 1));   // BM_face_select_set(faces.out)
      const isCopy = new Set(r.copies);
      clear("edge", r.sources.filter((s) => mesh.pointAlive(s)).flatMap((s) => mesh.edgesOfPoint(s)).filter((e) => { const [x, y] = mesh.edgePoints(e); return !isCopy.has(x) && !isCopy.has(y); }));
      fs = r.faces.filter((f) => mesh.faceAlive(f));
    } });
    return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
  }),
] as const;

// 2026-12-02（Claude Fable 5.2；user「同一个mesh内部图元的的duplicate……应该就是自由建模引擎的事情」「命令名字接口也参考blender」）：
//   mesh.duplicate = Blender 的 MESH_OT_duplicate（edbm_duplicate_exec：bmesh 的 duplicate + 全不选 + 选上抄出来的）；
//   mesh.duplicate_move = Blender 的 MESH_OT_duplicate_move（那个宏：MESH_OT_duplicate 接 TRANSFORM_OT_translate，value = 挪多少）。两条共用下面这一份。
/** 复制几条命令共用的参数：哪样东西、点 / 边 / 面的行号（都可以不给）、路线（只有抄进 dest 时用）。 */
interface DuplicateArgs { readonly asset: Guid; readonly points?: RowsArg; readonly edges?: RowsArg; readonly faces?: RowsArg; readonly route?: RouteArg }
const runDuplicate = (S: MeshTables, a: DuplicateArgs, C: string, value: Pt): AddedRows => {
  const g = a.asset, { mesh, glue } = meshOf(C, S, g);
  const input = { faces: rowsOf(C, mesh, "face", a.faces, "faces"), edges: rowsOf(C, mesh, "edge", a.edges, "edges"), points: rowsOf(C, mesh, "point", a.points, "points") };
  if (!input.faces.length && !input.edges.length && !input.points.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");
  atomic(C, () => {
    // 选区照 Blender（edbm_duplicate_exec）：先全不选（EDBM_flag_disable_all，整份网格），再选上抄出来的全部点、边、面（geom.out）
    const was = { point: selectedElements(S.reader, g, "point"), edge: selectedElements(S.reader, g, "edge"), face: selectedElements(S.reader, g, "face") };
    const active = glue.active.get();
    const r = duplicate(mesh, input);
    for (const d of ["point", "edge", "face"] as const) {
      const off = was[d].filter((x) => (d === "point" ? mesh.pointAlive(x) : d === "edge" ? mesh.edgeAlive(x) : mesh.faceAlive(x)));
      if (off.length) glue.columns.write(d, MESH_COLUMNS.selected, off, off.map(() => 0));
      const on = d === "point" ? r.points.copies : d === "edge" ? r.edges.copies : r.faces.copies;
      if (on.length) glue.columns.write(d, MESH_COLUMNS.selected, [...on], on.map(() => 1));
    }
    // Active Selection 跟到抄出来的那一个（use_select_history：BMO_mesh_selected_remap）；指着的不在给的里面 = 它不再选中，收尾时清空（def 里的 settle）
    if (active) {
      const map = active.domain === "point" ? r.points : active.domain === "edge" ? r.edges : r.faces, i = map.sources.indexOf(active.row);
      if (i >= 0) glue.active.set({ domain: active.domain, row: map.copies[i] });
    }
    if (value.x !== 0 || value.y !== 0 || value.z !== 0) {
      const rows = r.points.copies, at = new Float64Array(3 * rows.length);
      mesh.pointsAt(rows, at);
      for (let i = 0; i < rows.length; i++) { at[3 * i] += value.x; at[3 * i + 1] += value.y; at[3 * i + 2] += value.z; }
      mesh.movePoints(rows, at);
    }
  });
  return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
};
// 部件引擎工单第 9 刀（2026-12-06 Claude Fable 5.2；user 12-06：不立拷贝系统，duplicate 加 dest，名字和 Blender 对齐）：给了 dest = 抄进另一个定义的 mesh
//   （Blender 的 bmo_duplicate 的 dest：「Duplicate Geometry … optionally into a destination mesh」）。哪些行跟着走和不给 dest 时一样（duplicateClosure）；
//   表和表之间怎么抄在 kernel/edit-mesh-on-asset.ts 的 copyRowsAcross；位置乘 route 的矩阵，经目标那一份的接口写（单位归它）。
//   选区：源那一份不动；dest 里先全不选、再选上抄过去的（dest 的 Active Selection 指着的不再选中 = 收尾时清空）。原来的不动、不连着。
const runDuplicateInto = (S: MeshTables, a: DuplicateArgs, dest: Guid, C: string, all = false, given?: { readonly faces: number[]; readonly edges: number[]; readonly points: number[] }): AddedRows => {
  const g = a.asset, M = routeMatrix(C, a.route);
  const src = meshOf(C, S, g);
  if (!S.reader.has(dest)) cancel(C, "assetNotFound", { guid: dest }, `dest: ${dest} is not in this file`);
  const destType = geometryTypeName(S.reader, dest);
  if (destType !== MESH_GEOMETRY_TYPE.name) cancel(C, "destNotThisGeometry", { guid: dest, geometryType: destType ?? "unknown" }, `dest: the geometry type of ${dest} is ${JSON.stringify(destType)}, not ${MESH_GEOMETRY_TYPE.name}`);
  const dst = dest === g ? src : meshOf(C, S, dest);
  // all = 整份（mesh.duplicate_all）：全部的点、边、面；一样都没有 = 没有东西可抄，什么都不做
  const input = given ? given : all ? { faces: allOf(src.mesh, "face"), edges: allOf(src.mesh, "edge"), points: src.mesh.allPoints() } : { faces: rowsOf(C, src.mesh, "face", a.faces, "faces"), edges: rowsOf(C, src.mesh, "edge", a.edges, "edges"), points: rowsOf(C, src.mesh, "point", a.points, "points") };
  if (!input.faces.length && !input.edges.length && !input.points.length) {
    if (all) return NONE;
    cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");
  }
  const take = duplicateClosure(src.mesh, input), at = new Float64Array(3 * take.points.length);
  src.mesh.pointsAt(take.points, at);
  let size = 0;   // 换算经手的数有多大（米）：clip.place 照它认舍入误差；没给 route = 照抄，没有误差
  if (a.route !== undefined) { for (const x of at) size = Math.max(size, Math.abs(x)); size = size * Math.max(...[0, 1, 2].map((r) => Math.abs(M[4 * r]) + Math.abs(M[4 * r + 1]) + Math.abs(M[4 * r + 2]))) + Math.max(Math.abs(M[3]), Math.abs(M[7]), Math.abs(M[11])); }
  for (let i = 0; i < take.points.length; i++) {
    const x = at[3 * i], y = at[3 * i + 1], z = at[3 * i + 2];
    for (let r = 0; r < 3; r++) at[3 * i + r] = M[4 * r] * x + M[4 * r + 1] * y + M[4 * r + 2] * z + M[4 * r + 3];
  }
  const was = { point: selectedElements(S.reader, dest, "point"), edge: selectedElements(S.reader, dest, "edge"), face: selectedElements(S.reader, dest, "face") };
  const r = copyRowsAcross(S, g, dest, take);
  if (r.kind !== "ok") cancel(C, "columnMismatch", { table: r.table, column: r.column }, `${r.table}.${r.column} is declared differently in ${g} and in ${dest}; values are not converted`);
  atomic(C, () => {
    dst.glue.clip.place(r.points, at, size);   // 第一次落位，不是挪动：dest 开着镜像时不照「原来在面上的留在面上」夹（2026-12-30：以前夹了，合并进来的点全被压到镜像面上）
    for (const d of ["point", "edge", "face"] as const) {
      if (was[d].length) dst.glue.columns.write(d, MESH_COLUMNS.selected, was[d], was[d].map(() => 0));
      const on = d === "point" ? r.points : d === "edge" ? r.edges : r.faces;
      if (on.length) dst.glue.columns.write(d, MESH_COLUMNS.selected, on, on.map(() => 1));
    }
  });
  return { points: r.points, edges: r.edges, faces: r.faces };
};
const DUPLICATE_COMMANDS = [
  defineFreeformCommand("mesh.duplicate", "Duplicates points / edges / faces the way Blender's Duplicate does (MESH_OT_duplicate; bmesh duplicate): each given element gets a copy in place, not connected to the original; a face brings its edges and points, an edge its two points; every attribute is copied. Without dest: inside the same geometry; then, as in Blender, everything is deselected and the copies are selected; the active element moves to its copy. With dest (bmesh duplicate's dest: 'optionally into a destination mesh'): the copies go into dest's mesh; point positions go through route, every other attribute is copied as the numbers it holds; index attributes follow the copies (an element not copied along = -1); an attribute dest lacks is added with its declaration, an attribute declared differently on the two sides refuses the whole command (columnMismatch). The source's selection stays; in dest everything is deselected and the copies are selected. Returns the copies' rows (with dest: rows in dest).", {
    asset: GUID, faces: ROWS("faces", true), edges: ROWS("edges", true), points: ROWS("points", true),
    dest: { schema: { kind: "guid" }, optional: true, doc: "The definition whose mesh gets the copies (default: the same geometry)." },
    route: { schema: ROUTE_SCHEMA, optional: true, doc: "Only with dest: the way from this geometry's layer to dest's layer (default: both have the same coordinates)." },
  }, (S, a, C) => {
    if (a.dest !== undefined) return runDuplicateInto(S, a, a.dest, C);
    if (has(a, "route")) fail(C, "route is only for dest");
    return runDuplicate(S, a, C, { x: 0, y: 0, z: 0 });
  }),
  // 部件引擎工单第 10 刀（2026-12-06 Claude Fable 5.2）：整份几何抄进另一个定义——统筹的系统（部件引擎的 part.explode）不认识行号，只说「这样东西的整份几何」。
  //   和 mesh.duplicate 带 dest 是同一份程序（上面的 runDuplicateInto），点名的换成全部。经 API 的登记里这一家的声明（GEOMETRY 里的 duplicateAll）被找到。
  defineFreeformCommand("mesh.duplicate_all", "Duplicates the whole geometry of this asset (every point, edge and face) into dest's mesh: what mesh.duplicate with dest does, with nothing to name. Point positions go through route, every other attribute is copied as it is; in dest everything is deselected and the copies are selected. A geometry with nothing in it = nothing is done.", {
    asset: GUID,
    dest: { schema: { kind: "guid" }, doc: "The definition whose mesh gets the copies." },
    route: { schema: ROUTE_SCHEMA, optional: true, doc: "The way from this geometry's layer to dest's layer (default: both have the same coordinates)." },
  }, (S, a, C) => runDuplicateInto(S, a, a.dest, C, true)),
  // 2026-12-06（Claude Fable 5.2；user 12-06：「整张被围住才带上」「也许seprate好，更加有语义」）：分出来 = Blender 的 Separate › Selection（mesh_separate_selected）。
  //   ① 给的点、边、面往高维推：整个被围住的边、面带上（selection cohomology 往高维的那一半，拓扑小库的 containedCells；Blender 是选的时候就推好的）；
  //   ② 抄进 dest（和 mesh.duplicate 带 dest 同一份程序）；
  //   ③ 原处照 Separate 的删法删（ops/delete.ts 的 separateRemove）：留下来的面还要的边和点不删。
  //   选区：原处这三样里留下来的不再选着（Blender：分完全不选）；dest 里全不选、再选上抄过去的。
  defineFreeformCommand("mesh.separate", "Separates points / edges / faces into dest's mesh the way Blender's Separate > Selection does (MESH_OT_separate, mesh_separate_selected): what is given is first completed upwards as Blender's selection flush does (an edge whose two points are both given comes along; a face all of whose edges come along comes along), then copied into dest as mesh.duplicate with dest does, then removed here as bmesh's delete with DEL_FACES does: the faces that went are deleted; an edge that went is deleted unless a face that stays still runs along it; a point that went is deleted unless an edge that stays still uses it. Nothing that was not given or completed is touched. Here, what is left of the given elements is deselected; in dest everything is deselected and the copies are selected. Says facesCameAlong / edgesCameAlong when the completion added something. Returns the copies' indices in dest.", {
    asset: GUID, faces: ROWS("faces", true), edges: ROWS("edges", true), points: ROWS("points", true),
    dest: { schema: { kind: "guid" }, doc: "The definition whose mesh gets what is separated (not this one)." },
    route: { schema: ROUTE_SCHEMA, optional: true, doc: "The way from this geometry's layer to dest's layer (default: both have the same coordinates)." },
  }, (S, a, C) => {
    const g = a.asset, { mesh, glue } = meshOf(C, S, g);
    if (a.dest === g) fail(C, "dest: separating into the same geometry does nothing; give another definition");
    const input = { faces: rowsOf(C, mesh, "face", a.faces, "faces"), edges: rowsOf(C, mesh, "edge", a.edges, "edges"), points: rowsOf(C, mesh, "point", a.points, "points") };
    if (!input.faces.length && !input.edges.length && !input.points.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");
    const up = containedCells({
      edges: () => allOf(mesh, "edge"), faces: () => allOf(mesh, "face"), edgePoints: (e) => mesh.edgePoints(e),
      faceEdges: (f) => mesh.ringCorners(f).map((c) => mesh.cornerEdge(c)),   // 没有边的角 = −1：不在带上的边里，这张面不会被带上
    }, input);
    const more = { faces: up.faces.length - input.faces.length, edges: up.edges.length - input.edges.length };
    const given = { faces: up.faces, edges: up.edges, points: input.points }, take = duplicateClosure(mesh, given);
    const out = runDuplicateInto(S, a, a.dest, C, false, given);
    atomic(C, () => {
      separateRemove(mesh, take.faces, take.edges, take.points);
      for (const d of ["point", "edge", "face"] as const) {
        const left = (d === "point" ? take.points : d === "edge" ? take.edges : take.faces).filter((x) => (d === "point" ? mesh.pointAlive(x) : d === "edge" ? mesh.edgeAlive(x) : mesh.faceAlive(x)));
        if (left.length) glue.columns.write(d, MESH_COLUMNS.selected, left, left.map(() => 0));
      }
    });
    if (more.faces > 0) mesh.comment({ code: "facesCameAlong", count: more.faces });
    if (more.edges > 0) mesh.comment({ code: "edgesCameAlong", count: more.edges });
    return out;
  }),
  defineFreeformCommand("mesh.duplicate_move", "Duplicate and move, the way Blender's Add Duplicate does (MESH_OT_duplicate_move = MESH_OT_duplicate, then TRANSFORM_OT_translate): duplicates as mesh.duplicate does, then moves the copies by value. Lengths in meters.", {
    asset: GUID, faces: ROWS("faces", true), edges: ROWS("edges", true), points: ROWS("points", true),
    value: { schema: VEC3, optional: true, doc: "How far the copies move, meters, in this geometry's own space (Blender's translate value; default [0, 0, 0] = leave them in place)." },
  }, (S, a, C) => runDuplicate(S, a, C, has(a, "value") ? vec(C, "value", a.value) : { x: 0, y: 0, z: 0 })),

  // 2026-11-28（Claude Opus 5.5，上岸表第 13 件）：老内核的 mesh.cutFace（只切一张面、一条路）换成 mesh.knife（一张刀网、可以跨面），
  //   新的底层动作 src/freeform/ops/knife.ts，照 Blender 的 knife_make_cuts。刀网怎么从屏幕上来归刀那个工具。
  defineFreeformCommand("mesh.knife", "Knife cut the way Blender's Knife tool lands its cuts (knife_make_cuts): knife points {point: index} | {edge: index, t} | {face: index, at: [x, y, z] meters}, and knife edges {a, b, face} between them, each lying in one face.", {
    asset: GUID,
    points: { schema: { kind: "list", of: { kind: "json" } }, doc: "Knife points: {point: index} on a point; {edge: index, t} on an edge, t from the edge's first point (between 0 and 1); {face: index, at: [x, y, z]} inside a face, meters." },
    edges: { schema: { kind: "list", of: { kind: "json" } }, doc: "Knife edges {a, b, face}: a, b = indexes into points; face = index of the face this piece of the cut lies in (both ends must be on it)." },
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset);
    const obj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
    const only = (s: Record<string, unknown>, keys: readonly string[]) => Object.keys(s).length === keys.length && keys.every((k) => has(s, k));
    const one = (d: Dom, v: unknown, field: string) => rowsOf(C, mesh, d, [v], field)[0];
    const verts: KnifeVert[] = a.points.map((s, i) => {
      const at = `points[${i}]`;
      if (obj(s) && only(s, ["point"])) return { point: one("point", s.point, `${at}.point`) };
      if (obj(s) && only(s, ["edge", "t"])) {
        const t = finite(C, `${at}.t`, s.t);
        if (!(t > 0 && t < 1)) fail(C, `${at}.t: ${t} must be between 0 and 1`);
        return { edge: one("edge", s.edge, `${at}.edge`), t };
      }
      if (obj(s) && only(s, ["face", "at"]) && Array.isArray(s.at) && s.at.length === 3) return { face: one("face", s.face, `${at}.face`), at: [vec(C, `${at}.at`, s.at).x, vec(C, `${at}.at`, s.at).y, vec(C, `${at}.at`, s.at).z] as const };
      return fail(C, `${at}: a knife point is {point}, {edge, t} or {face, at: [x, y, z]}`);
    });
    const edges: KnifeEdge[] = a.edges.map((s, i) => {
      const at = `edges[${i}]`;
      if (!(obj(s) && only(s, ["a", "b", "face"]))) return fail(C, `${at}: a knife edge is {a, b, face}`);
      const ia = intIn(C, `${at}.a`, s.a, 0, verts.length - 1), ib = intIn(C, `${at}.b`, s.b, 0, verts.length - 1);
      if (ia === ib) fail(C, `${at}: both ends are points[${ia}]`);
      return { a: ia, b: ib, face: one("face", s.face, `${at}.face`) };
    });
    if (!edges.length) cancel(C, "tooFewElements", { kind: "edge", need: 1, got: 0 }, "edges: give at least one knife edge");
    // 选区照 Blender（knife_make_face_cuts）：被切的面选着 = 刀建的线、补的线也选上；切出来的面照着原面（选中跟着抄）
    const selected = new Set(edges.map((e) => e.face).filter((f) => glue.columns.read("face", "selected", [f])[0] === 1));
    atomic(C, () => {
      const r = knifeCut(mesh, { verts, edges });
      const on = [...r.cutEdges.filter((x) => selected.has(x.face)).map((x) => x.edge), ...(selected.size ? r.bridges : [])].filter((e) => mesh.edgeAlive(e));
      if (on.length) glue.columns.write("edge", MESH_COLUMNS.selected, [...new Set(on)], [...new Set(on)].map(() => 1));
      // 补的桥只为把洞连到外圈：写 auxiliary（平滑工单第 1 刀，user 12-14：「ghost只有一个用就是处理洞」）
      const bridges = r.bridges.filter((e) => mesh.edgeAlive(e));
      if (bridges.length) glue.columns.write("edge", MESH_COLUMNS.auxiliary, bridges, bridges.map(() => 1));
    });
    const born = { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
    // 2026-11-28（Claude Opus 5.5）：刀整条压在已有的边上（两头的点本来就连着）= 什么都没切开，照规矩 ⑥ 说一句（公共乱走撞出来的）
    if (!born.points.length && !born.edges.length && !born.faces.length) mesh.comment({ code: "knife.nothingCut" });
    return born;
  }),
] as const;

// 2026-12-03（Claude Opus 5.5；user 12-03「我们做blender的桥接和一个成熟的nurbs放样，桥接的时候多圈也和blender本体对齐。做」「这一轮只做api system，交互我之后设计」）：
//   桥接照 Blender 4.5 的 MESH_OT_bridge_edge_loops（bmo_bridge.cc + subdivide_edgering），算法在 ops/bridge.ts、ops/subdivide-edgering.ts；
//   放样 = NURBS 蒙皮（src/utilities/nurbs/），截面的来源、排先后、对齐照桥接，算法在 ops/loft.ts。只有命令，界面没接。
/** 做完选区照 Blender（edbm_bridge_edge_loops_for_single_editmesh：先全不选，再选新面，带冲刷）。 */
const selectOnly = (w: AssetReader, g: Guid, mesh: EditMesh, glue: MeshGlue, faces: readonly number[]) => {
  for (const d of ["point", "edge", "face"] as const) { const was = selectedElements(w, g, d).filter((x) => (d === "point" ? mesh.pointAlive(x) : d === "edge" ? mesh.edgeAlive(x) : mesh.faceAlive(x))); if (was.length) glue.columns.write(d, MESH_COLUMNS.selected, was, was.map(() => 0)); }
  const fs = faces.filter((f) => mesh.faceAlive(f)), es = new Set<number>(), ps = new Set<number>();
  for (const f of fs) for (const c of mesh.ringCorners(f)) { const e = mesh.cornerEdge(c); if (e >= 0) es.add(e); ps.add(mesh.cornerPoint(c)); }
  const on = (d: Dom, rows: readonly number[]) => { if (rows.length) glue.columns.write(d, MESH_COLUMNS.selected, [...rows], rows.map(() => 1)); };
  on("face", fs); on("edge", [...es]); on("point", [...ps]);
};
const BRIDGE_TYPES: readonly BridgeType[] = ["single", "closed", "pairs"];
const EDGERING_INTERPS: readonly EdgeringInterp[] = ["linear", "path", "surface"];
const BRIDGE_CUT_DELETE_INSET_COMMANDS = [
  defineFreeformCommand("mesh.bridge_edge_loops", "Bridges two or more edge loops with faces, the way Blender's Bridge Edge Loops does (bmo_bridge.cc): loops are ordered and paired as Blender does; loops of different lengths are joined with triangles, then beautified; with faces given, they are removed and their boundary loops are bridged. Does nothing when a loop forks or open and closed loops are mixed (Blender skips or joins those). Can merge the loops instead, and cut the bridge like Subdivide Edge-Ring.", {
    asset: GUID, edges: ROWS("the selected edges", true), faces: ROWS("the selected faces (removed, and their boundary used; their edges count as selected)", true),
    type: { schema: { kind: "string" }, optional: true, doc: "How several loops connect: single (default; one after another, Blender's Open Loop) | closed (last back to first, three loops or more) | pairs (two by two)." },
    merge: { schema: { kind: "boolean" }, optional: true, doc: "Merge each pair of loops into one instead of making faces (default false; loops need the same number of points)." },
    merge_factor: { schema: NUM, optional: true, doc: "With merge: where the merged loop goes, 0 = first loop, 1 = second (default 0.5)." },
    twist: { schema: NUM, optional: true, doc: "For closed loops: shift which points connect by this many (-1000 to 1000; default 0)." },
    cuts: { schema: NUM, optional: true, doc: "Cut the bridge this many times (0 to 1000; default 0). Blender's number_cuts." },
    interpolation: { schema: { kind: "string" }, optional: true, doc: "Where the cuts go: path (default; along a curve between the loop centers, Blend Path) | surface (each bridge edge curves with the surfaces at its ends, Blend Surface) | linear." },
    smoothness: { schema: NUM, optional: true, doc: "How much the cuts curve (0 to 1000; default 1)." },
    profile_shape: { schema: { kind: "string" }, optional: true, doc: "Shape of the size change along the bridge: smooth (default) | sphere | root | inverse_square | sharp | linear." },
    profile_factor: { schema: NUM, optional: true, doc: "How much the cut loops shrink (< 0) or grow (> 0) in the middle (-1000 to 1000; default 0)." },
  }, (S, a, C) => {
    const type = a.type ?? "single";
    if (!isOneOf(BRIDGE_TYPES, type)) fail(C, `type: ${String(a.type)} is not one of ${BRIDGE_TYPES.join(", ")}`);
    const merge = a.merge === true;
    const mergeFactor = has(a, "merge_factor") ? finite(C, "merge_factor", a.merge_factor) : 0.5;
    if (!(mergeFactor >= 0 && mergeFactor <= 1)) fail(C, `merge_factor: ${mergeFactor} must be from 0 to 1`);
    const twist = has(a, "twist") ? intIn(C, "twist", a.twist, -1000, 1000) : 0;
    const cuts = has(a, "cuts") ? intIn(C, "cuts", a.cuts, 0, 1000) : 0;
    const interpolation = a.interpolation ?? "path";
    if (!isOneOf(EDGERING_INTERPS, interpolation)) fail(C, `interpolation: ${String(a.interpolation)} is not one of ${EDGERING_INTERPS.join(", ")}`);
    const smooth = has(a, "smoothness") ? finite(C, "smoothness", a.smoothness) : 1;
    if (!(smooth >= 0 && smooth <= 1000)) fail(C, `smoothness: ${smooth} must be from 0 to 1000`);
    const profileShape = a.profile_shape ?? "smooth";
    if (!isOneOf(FALLOFFS, profileShape)) fail(C, `profile_shape: ${String(profileShape)} is not one of ${FALLOFFS.join(", ")}`);
    const profileFactor = has(a, "profile_factor") ? finite(C, "profile_factor", a.profile_factor) : 0;
    if (Math.abs(profileFactor) > 1000) fail(C, `profile_factor: ${profileFactor} must be from -1000 to 1000`);
    const g = a.asset, { mesh, glue } = meshOf(C, S, g);
    const es = rowsOf(C, mesh, "edge", a.edges, "edges"), fs = rowsOf(C, mesh, "face", a.faces, "faces");
    if (!es.length && !fs.length) cancel(C, "tooFewElements", { kind: "edge", need: 1, got: 0 }, "give the edges (or faces) of two or more loops");
    let r: ReturnType<typeof bridgeEdgeLoops>;
    try {
      r = bridgeEdgeLoops(mesh, es, fs, { type, merge, mergeFactor, twist, subdivide: { cuts, interpolation, smooth, profileShape, profileFactor } });
    } catch (e) {
      if (e instanceof BridgeRefused) cancel(C, `bridge.${e.code}`, { loops: e.loops }, e.message);
      if (e instanceof EdgeringRefused) cancel(C, `bridge.${e.code}`, {}, e.message);
      return refuse(C, msg(e));
    }
    if (!merge && !r.faces.length) mesh.comment({ code: "bridgeNoNewFaces", removed: r.removedFaces });   // 两圈对着的点之间本来就有面（方块的上下两面）：同 Blender，不重建；选着的面照样挖掉
    if (!merge) atomic(C, () => selectOnly(S.reader, g, mesh, glue, r.faces));
    return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
  }),
  defineFreeformCommand("mesh.loft", "Lofts a smooth NURBS surface through two or more edge loops (sections) and meshes it as quads: the surface goes exactly through every point of every loop (global surface interpolation / skinning, The NURBS Book 9.2.5 and 10.3), cuts rows are added between each two loops. Loops are found, ordered and aligned as Bridge Edge Loops does; every loop needs the same number of points and all open or all closed. With faces given, they are removed and their boundary loops are used.", {
    asset: GUID, edges: ROWS("the selected edges", true), faces: ROWS("the selected faces (removed, and their boundary used; their edges count as selected)", true),
    cuts: { schema: NUM, optional: true, doc: "Rows added between each two loops (0 to 1000; default 4)." },
    closed: { schema: { kind: "boolean" }, optional: true, doc: "Connect the last loop back to the first (three loops or more; default false)." },
    degree: { schema: NUM, optional: true, doc: "Degree across the loops (1 to 7; default 3; lowered when there are too few loops: two loops = 1, straight)." },
    method: { schema: { kind: "string" }, optional: true, doc: "How the surface parameters between loops are spaced: chord (default; by distance) | centripetal (square root of distance; fewer wiggles at sharp turns)." },
    // 2026-12-03（Claude Opus 5.5）：user「放样可以做1留个口子，虽然现在用不着但是口子可以留着」——选择没记住先后，以后由交互把先后递进来
    sections: { schema: { kind: "list", of: { kind: "numbers", of: "i32" } }, optional: true, doc: "Give the sections directly instead of edges / faces: an ordered list of sections, each an ordered list of point indices (all the same length). Point i of section k connects to point i of section k + 1; nothing is reordered, flipped or rotated, and the face direction follows the given order. Needs sections_closed." },
    sections_closed: { schema: { kind: "boolean" }, optional: true, doc: "With sections: each section is closed (its last point joins its first)." },
  }, (S, a, C) => {
    const cuts = has(a, "cuts") ? intIn(C, "cuts", a.cuts, 0, 1000) : 4;
    const degree = has(a, "degree") ? intIn(C, "degree", a.degree, 1, 7) : 3;
    const method = a.method ?? "chord";
    if (!isOneOf(LOFT_METHODS, method)) fail(C, `method: ${String(method)} is not one of chord, centripetal`);
    const g = a.asset, { mesh, glue } = meshOf(C, S, g);
    const sections = a.sections, given = sections !== undefined;
    if (given && (has(a, "edges") || has(a, "faces"))) fail(C, "sections: give either sections or edges / faces, not both");
    if (given && !has(a, "sections_closed")) fail(C, "sections_closed: say whether the given sections are closed");
    if (!given && has(a, "sections_closed")) fail(C, "sections_closed: only goes with sections");
    const opts = { cuts, closed: a.closed === true, degree, method };
    let r: ReturnType<typeof loft>;
    if (given) {
      const secs = sections.map((x, k) => rowsOf(C, mesh, "point", x, `sections[${k}]`, "refuse"));
      try { r = loftThrough(mesh, secs, a.sections_closed === true, opts); }
      catch (e) {
        if (e instanceof LoftRefused) cancel(C, `loft.${e.code}`, { loops: e.loops }, e.message);
        return refuse(C, msg(e));
      }
      atomic(C, () => selectOnly(S.reader, g, mesh, glue, r.faces));
      return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
    }
    const es = rowsOf(C, mesh, "edge", a.edges, "edges"), fs = rowsOf(C, mesh, "face", a.faces, "faces");
    if (!es.length && !fs.length) cancel(C, "tooFewElements", { kind: "edge", need: 1, got: 0 }, "give the edges (or faces) of two or more loops, or sections");
    try { r = loft(mesh, es, fs, opts); }
    catch (e) {
      if (e instanceof LoftRefused) cancel(C, `loft.${e.code}`, { loops: e.loops }, e.message);
      return refuse(C, msg(e));
    }
    atomic(C, () => selectOnly(S.reader, g, mesh, glue, r.faces));
    return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
  }),

  // 2026-11-28（Claude Opus 5.5，上岸表第 13 件）：从老内核换到新的底层动作（src/freeform/ops/loop-cut.ts，照 Blender 的 loopcut_slide：走边环 → 细分边 → 边滑）
  defineFreeformCommand("mesh.loop_cut", "Loop cut and slide through an edge, the way Blender's Loop Cut and Slide does (edge ring over quads, subdivided together, then edge slide).", {
    asset: GUID, edge: { schema: NUM, doc: "Index of the edge the loop starts from." },
    cuts: { schema: NUM, optional: true, doc: "How many loops (1 to 64; default 1). Blender's number_cuts." },
    smoothness: { schema: NUM, optional: true, doc: "Bulge the new loops out along the normals (-1000 to 1000; default 0). Blender's smoothness." },
    falloff: { schema: { kind: "string" }, optional: true, doc: "Smoothness falloff: inverse_square (default) | smooth | sphere | root | sharp | linear." },
    factor: { schema: NUM, optional: true, doc: "Edge slide after the cut (-1 to 1; default 0 = in the middle); positive = towards the start edge's second point." },
    correct_face_attributes: CORRECT(true),
  }, (S, a, C) => {
    const cuts = has(a, "cuts") ? intIn(C, "cuts", a.cuts, 1, 64) : 1;
    const smooth = has(a, "smoothness") ? finite(C, "smoothness", a.smoothness) : 0;
    if (Math.abs(smooth) > 1000) fail(C, `smoothness: ${smooth} must be from -1000 to 1000`);
    const falloff = a.falloff ?? "inverse_square";
    if (!isOneOf(FALLOFFS, falloff)) fail(C, `falloff: ${String(falloff)} is not one of ${FALLOFFS.join(", ")}`);
    const factor = has(a, "factor") ? finite(C, "factor", a.factor) : 0;
    if (!(factor >= -1 && factor <= 1)) fail(C, `factor: ${factor} must be from -1 to 1`);
    const { mesh, glue } = meshOf(C, S, a.asset, true, a.correct_face_attributes !== false), [e] = rowsOf(C, mesh, "edge", [a.edge], "edge");
    atomic(C, () => {
      const r = loopCut(mesh, e, { cuts, smooth, falloff, factor });
      // 选区照 Blender（BM_mesh_esubdivide 的 seltype）：环切 = 碰过的先全不选、再选连出来的边（连带两头的点）；起头只有线 = 选切出来的点和边；旁边没有四边形 = 不选。
      //   「全不选」只清这一刀碰过的（环上的边、新长的、环两边的面）：别处的选区由工具在叫命令之前清（命令里没有「所有行」这一问）。
      const clear = (d: "point" | "edge" | "face", rows: readonly number[]) => { const live = [...new Set(rows)].filter((x) => (d === "point" ? mesh.pointAlive(x) : d === "edge" ? mesh.edgeAlive(x) : mesh.faceAlive(x))); if (live.length) glue.columns.write(d, MESH_COLUMNS.selected, live, live.map(() => 0)); };
      const set = (d: "point" | "edge", rows: readonly number[]) => { const live = [...new Set(rows)].filter((x) => (d === "point" ? mesh.pointAlive(x) : mesh.edgeAlive(x))); if (live.length) glue.columns.write(d, MESH_COLUMNS.selected, live, live.map(() => 1)); };
      const touchedFaces = r.ring.flatMap((x) => (mesh.edgeAlive(x) ? (() => { const [u, v] = mesh.edgePoints(x); return mesh.facesOnPair(u, v); })() : []));
      clear("face", [...glue.book.born("face"), ...touchedFaces]); clear("edge", [...glue.book.born("edge"), ...r.ring]); clear("point", glue.book.born("point"));
      if (r.wire) { set("edge", r.inner.edges); set("point", r.inner.points); }
      else if (!r.single) { set("edge", r.inner.edges); set("point", r.inner.edges.flatMap((x) => mesh.edgePoints(x))); }
    });
    return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
  }),

  defineFreeformCommand("mesh.delete_elements", "Deletes points / edges / faces the way Blender's Delete menu does: a face goes with its corners, an edge no face goes along any more goes with it, and points left with no edge or face go too.", {
    asset: GUID, points: ROWS("points", true), edges: ROWS("edges", true), faces: ROWS("faces", true),
    only: { schema: { kind: "boolean" }, optional: true, doc: "Delete just these and leave everything else behind (default false). Faces: Blender's Only Faces (their edges and points stay). Edges: Blender's Only Edges & Faces (the faces along them go, their points stay). Points cannot be given with it." },
  }, (S, a, C) => {
    const only = a.only === true;
    const { mesh } = meshOf(C, S, a.asset);
    const faces = rowsOf(C, mesh, "face", a.faces, "faces"), edges = rowsOf(C, mesh, "edge", a.edges, "edges"), points = rowsOf(C, mesh, "point", a.points, "points");
    if (!faces.length && !edges.length && !points.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");
    if (only && points.length) fail(C, "only: deleting a point always takes its edges and faces; give faces or edges");
    atomic(C, () => deleteElements(mesh, faces, edges, points, only));
    return NONE;
  }),

  // 2026-11-28（Claude Fable 5.2；user「删除相关的其他东西做完」）：删松散的（Blender 的 Clean Up › Delete Loose，edbm_delete_loose_exec）
  defineFreeformCommand("mesh.delete_loose", "Deletes the loose ones among what is given, the way Blender's Delete Loose does: faces that share no edge with another face, edges with no face, points with no edge. Faces first, then edges, then points.", {
    asset: GUID, points: ROWS("points", true), edges: ROWS("edges", true), faces: ROWS("faces", true),
  }, (S, a, C) => {
    const { mesh } = meshOf(C, S, a.asset);
    const faces = rowsOf(C, mesh, "face", a.faces, "faces"), edges = rowsOf(C, mesh, "edge", a.edges, "edges"), points = rowsOf(C, mesh, "point", a.points, "points");
    if (!faces.length && !edges.length && !points.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");
    atomic(C, () => {
      const r = deleteLoose(mesh, faces, edges, points);
      // 说一句删了几个（Blender 在状态行报数）；一个都不松散 = 也说
      mesh.comment(r.faces + r.edges + r.points ? { code: "deletedLoose", points: r.points, edges: r.edges, faces: r.faces } : { code: "nothingLoose" });
    });
    return NONE;
  }),

  // 2026-11-28（Claude Fable 5.2，上岸表第 14 件前一半）：溶解从 mesh.deleteElements 的开关拆成自己的命令，换到新的底层动作（src/freeform/ops/dissolve.ts，照 Blender 的 bmo_dissolve.cc）
  defineFreeformCommand("mesh.dissolve", "Dissolves points / edges / faces the way Blender's Dissolve Vertices / Edges / Faces do (bmo_dissolve.cc): removes them and joins what was around them, without leaving a hole. Points first, then edges, then faces.", {
    asset: GUID, points: ROWS("points", true), edges: ROWS("edges", true), faces: ROWS("faces", true),
    use_points: { schema: { kind: "boolean" }, optional: true, doc: "Also dissolve points left with exactly two edges. Edges: default true; faces: default false. Blender's use_verts." },
    face_split: { schema: { kind: "boolean" }, optional: true, doc: "Points and edges: first split the corners off the surrounding faces, so those faces are not joined into one (default false). Blender's use_face_split." },
    boundary_tear: { schema: { kind: "boolean" }, optional: true, doc: "Points only: on an open border, remove the corner instead of joining across it (default false). Blender's use_boundary_tear." },
    angle_threshold: { schema: NUM, optional: true, doc: "Edges only: with use_points, do not dissolve a point where its two edges turn by more than this, radians (0 to pi; default pi = no limit). Blender's angle_threshold." },
  }, (S, a, C) => {
    const flag = (k: "use_points" | "face_split" | "boundary_tear"): boolean | undefined => (has(a, k) ? a[k] === true : undefined);
    const angle = has(a, "angle_threshold") ? finite(C, "angle_threshold", a.angle_threshold) : undefined;
    if (angle !== undefined && !(angle >= 0 && angle <= Math.PI + 1e-9)) fail(C, `angle_threshold: ${angle} must be from 0 to pi`);
    const { mesh, glue } = meshOf(C, S, a.asset);
    const faces = rowsOf(C, mesh, "face", a.faces, "faces"), edges = rowsOf(C, mesh, "edge", a.edges, "edges"), points = rowsOf(C, mesh, "point", a.points, "points");
    if (!faces.length && !edges.length && !points.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");
    atomic(C, () => {
      let changed = false;
      if (points.length) changed = dissolveVerts(mesh, points, { faceSplit: flag("face_split"), boundaryTear: flag("boundary_tear") }) || changed;
      const es = edges.filter((e) => mesh.edgeAlive(e));
      if (es.length) changed = dissolveEdges(mesh, es, { useVerts: flag("use_points"), faceSplit: flag("face_split"), angleThreshold: angle }) || changed;
      const fs = faces.filter((f) => mesh.faceAlive(f));
      if (fs.length) {
        const joined = dissolveFaces(mesh, fs, { useVerts: flag("use_points") });
        changed = changed || joined.length > 0;
        const live = joined.filter((f) => mesh.faceAlive(f));   // Blender：并成的面选上（region.out）
        if (live.length) glue.columns.write("face", MESH_COLUMNS.selected, live, live.map(() => 1));
      }
      // 不许悄悄什么都没做（第四十九刀）：一样都溶不了（边上不是正好两张面、点是孤立的、面不挨着……）= 说一句
      if (!changed) mesh.comment({ code: "nothingToDissolve", points: points.length, edges: edges.length, faces: faces.length });
    });
    return NONE;
  }),

  // 2026-11-28（Claude Fable 5.2，上岸表第 14 件剩下的；user「有限溶解、溶解退化的面」）：有限溶解（src/freeform/ops/dissolve-limit.ts，照 Blender 的 BM_mesh_decimate_dissolve_ex）
  defineFreeformCommand("mesh.dissolve_limited", "Limited dissolve, the way Blender's Limited Dissolve does (bmesh_decimate_dissolve.cc): joins faces across the given edges where they are nearly flat, then removes the given points where their two edges are nearly straight.", {
    asset: GUID, points: ROWS("points", true), edges: ROWS("edges", true),
    angle_limit: { schema: NUM, optional: true, doc: "Max angle, radians (0 to pi; default 5 degrees; more than 90 degrees counts as 90, as in Blender). Blender's angle_limit." },
    dissolve_boundaries: { schema: { kind: "boolean" }, optional: true, doc: "Remove every given point that has exactly two edges, whatever the angle (default false). Blender's use_dissolve_boundaries." },
    delimit: { schema: { kind: "json" }, optional: true, doc: "What stops faces from joining: a list of \"normal\" (faces wound opposite ways), \"material\", \"uv_seam\", \"sharp\". Default [\"normal\"], as in Blender." },
  }, (S, a, C) => {
    const angleLimit = has(a, "angle_limit") ? finite(C, "angle_limit", a.angle_limit) : undefined;
    if (angleLimit !== undefined && !(angleLimit >= 0 && angleLimit <= Math.PI + 1e-9)) fail(C, `angle_limit: ${angleLimit} must be from 0 to pi`);
    const delimit = a.delimit ?? ["normal"];
    if (!Array.isArray(delimit) || delimit.some((d) => typeof d !== "string" || !isOneOf(DELIMITS, d))) fail(C, `delimit: a list of ${DELIMITS.join(", ")}`);
    const by = new Set(delimit.filter((d): d is string => typeof d === "string"));
    const { mesh, glue } = meshOf(C, S, a.asset);
    const edges = rowsOf(C, mesh, "edge", a.edges, "edges"), points = rowsOf(C, mesh, "point", a.points, "points");
    if (!edges.length && !points.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges");
    // 分界里要读列的三种在这里包好交给算法（算法不认识列）：接缝、棱（Blender：边没有标「平滑」；我们的棱是单独一列）、两边材质不一样
    const isDelimiter = by.has("uv_seam") || by.has("sharp") || by.has("material") ? (e: number, fa: number, fb: number): boolean =>
      (by.has("uv_seam") && edgeHasMark(glue, "uv_seam", e)) || (by.has("sharp") && edgeHasMark(glue, "sharp_edge", e))
      || (by.has("material") && (glue.columns.read("face", "material_slot", [fa])[0] ?? 0) !== (glue.columns.read("face", "material_slot", [fb])[0] ?? 0)) : undefined;
    atomic(C, () => {
      const r = dissolveLimit(mesh, edges, points, { angleLimit, dissolveBoundaries: a.dissolve_boundaries === true, delimitNormal: by.has("normal"), isDelimiter });
      if (r.faces.length) glue.columns.write("face", MESH_COLUMNS.selected, r.faces, r.faces.map(() => 1));   // Blender：并成的面选上（region.out）
      if (!r.joined && !r.points) mesh.comment({ code: "nothingToDissolve", points: points.length, edges: edges.length, faces: 0 });
    });
    return NONE;
  }),
  // 溶解退化的（src/freeform/ops/dissolve-degenerate.ts，照 Blender 的 bmo_dissolve_degenerate_exec）
  defineFreeformCommand("mesh.dissolve_degenerate", "Dissolves degenerate geometry among the given edges, the way Blender's Degenerate Dissolve does: collapses edges shorter than the distance and clips face corners that have folded flat onto a line.", {
    asset: GUID, edges: ROWS("the edges to look among"),
    distance: { schema: NUM, optional: true, doc: "Shorter than this counts as zero, meters (more than 0; default 0.0001, as in Blender). Blender's threshold." },
  }, (S, a, C) => {
    const dist = has(a, "distance") ? positive(C, "distance", a.distance) : 0.0001;
    const { mesh } = meshOf(C, S, a.asset), es = rowsOf(C, mesh, "edge", a.edges, "edges");
    if (!es.length) cancel(C, "tooFewElements", { kind: "edge", need: 1, got: 0 }, "edges: give at least one edge");
    atomic(C, () => {
      const r = dissolveDegenerate(mesh, es, dist);
      if (!r.collapsed && !r.ears) mesh.comment({ code: "nothingDegenerate" });
    });
    return NONE;
  }),

  defineFreeformCommand("mesh.inset_faces", "Insets faces the way Blender's Inset Faces does (bmo_inset.cc): by default the given faces as one region (only its border is inset); individual = each face on its own. Lengths in meters.", {
    asset: GUID, faces: ROWS("the faces to inset"), distance: { schema: NUM, doc: "Inset thickness, meters (0 or more). Blender's thickness." },
    individual: { schema: { kind: "boolean" }, optional: true, doc: "Each face on its own instead of one region (default false, as in Blender)." },
    depth: { schema: NUM, optional: true, doc: "Raise the inset along the normals, meters (default 0)." },
    even: { schema: { kind: "boolean" }, optional: true, doc: "Offset even: keep the inset width the same at corners (default true)." },
    relative: { schema: { kind: "boolean" }, optional: true, doc: "Offset relative: scale by the lengths of nearby edges (default false)." },
    boundary: { schema: { kind: "boolean" }, optional: true, doc: "Region only: inset open borders too (default true)." },
    edge_rail: { schema: { kind: "boolean" }, optional: true, doc: "Region only: slide along the edge two adjacent faces share (default false)." },
    outset: { schema: { kind: "boolean" }, optional: true, doc: "Region only: outset rather than inset, i.e. inset every face that is not given (hidden ones left out) with no open borders; depth still raises the given faces (Blender's Outset; default false)." },
    select_outer: { schema: { kind: "boolean" }, optional: true, doc: "Select the new ring of faces instead of the given faces (Blender's Select Outer; default false)." },
    clamp_overlap: { schema: { kind: "boolean" }, optional: true, doc: "Stop at the smallest inner ring (just before an inner edge shrinks to nothing and the ring folds over) instead of overshooting; individual = each face stops on its own (default false, as in Blender, whose Inset has no clamp; name from Bevel's clamp_overlap). Comments inset.clamped with the width used." },
    correct_face_attributes: CORRECT(true),
  }, (S, a, C) => {
    // 2026-11-28（Claude Opus 5.5）：从老内核换到新的底层动作（src/freeform/ops/inset.ts，照 Blender）；不再按「这张面最多能收多少」停住
    const d = finite(C, "distance", a.distance);
    if (d < 0) fail(C, `distance: ${d} must be 0 or more`);
    const depth = has(a, "depth") ? finite(C, "depth", a.depth) : 0;
    const { mesh, glue } = meshOf(C, S, a.asset, true, a.correct_face_attributes !== false), fs = rowsOf(C, mesh, "face", a.faces, "faces");
    if (!fs.length) cancel(C, "tooFewElements", { kind: "face", need: 1, got: 0 }, "faces: give at least one face");
    const o = { thickness: d, depth, even: a.even !== false, relative: a.relative === true, clampOverlap: a.clamp_overlap === true }, report: InsetReport = { clampedTo: null };
    atomic(C, () => {
      // 2026-11-29（Claude Opus 5.5）：往外插、选外圈照 Blender 补上。往外插 = 选区以外、没藏起来的面全交进去当「标了的」（整份过网格：从全部点找全部面），破口不插
      const outset = a.individual !== true && a.outset === true;
      const tagged = outset ? (() => {
        const given = new Set(fs), out = new Set<number>();
        for (const q of mesh.allPoints()) for (const f of mesh.facesOfPoint(q)) if (!given.has(f) && glue.columns.read("face", "hidden", [f])[0] !== 1) out.add(f);
        return [...out].sort((x, y) => x - y);
      })() : fs;
      // 对称时（2026-12-09，user 截图：镜像面上多出一张夹层面）：
      //   · 区域 = 躺在夹住的坐标面上的开口边不插（同挤出的 onClipPlanes）；那里的点沿那条边滑，留在面上，夹住照常。
      //   · 各自 = 每张面自己的内圈是这一下新算出来的位置（整份网格里每张面各自往里收，靠镜像面的那一边也收），不夹（Blender 的内插也不夹）；
      //     夹的话内圈贴回坐标面，靠镜像面的那张外圈面躺进坐标面里。
      const rims = a.individual === true
        ? glue.clip.free(() => insetIndividual(mesh, fs, o, report))
        : insetRegion(mesh, tagged, { ...o, boundary: !outset && a.boundary !== false, edgeRail: a.edge_rail === true, depthFaces: fs, edgesExclude: onClipPlanes(S.reader, a.asset, mesh, tagged) }, report);
      if (report.clampedTo !== null) mesh.comment({ code: "inset.clamped", width: report.clampedTo });   // 停在最小了：说一句实际多宽（同倒角的 bevel.clamped）
      // 选区照 Blender（editmesh_inset.cc：插完先全不选、再选「faces」；开了「选外圈」= 选 faces.out）：新长的外圈面照着样板面建、把「选中」也抄过来了
      const born = glue.book.born("face"), all = [...new Set([...born, ...tagged, ...fs])].filter((f) => mesh.faceAlive(f));
      if (all.length) glue.columns.write("face", MESH_COLUMNS.selected, all, all.map(() => 0));
      const pick = (a.select_outer === true ? rims : fs).filter((f) => mesh.faceAlive(f));
      if (pick.length) glue.columns.write("face", MESH_COLUMNS.selected, pick, pick.map(() => 1));
    });
    return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
  }),
] as const;

// 2026-11-28（Claude Opus 5.5，上岸表第 12 件）：倒边从老内核换到新的底层动作、加倒点（src/freeform/ops/bevel.ts）。
// 同日（上岸表第 51 件）：算法换成全量照 Blender 的 bmesh_bevel.cc；参数照 Blender 倒角那个操作的全套（权重、加硬法向、面强度三样网格没有对应的列，不收）。
// 悄悄的都说一句：跳过了几条 / 几个（bevel.skipped）、宽度被夹了（bevel.clamped）、一样都没倒成（bevel.nothing）、有几张面建不成（bevel.badFaces）。
const EDGE_COLS = ["sharp_edge", "smooth", "auxiliary", "hidden", "uv_seam"] as const;   // 边上除了选中的全部保留名字的列（Blender BM_elem_attrs_copy 不抄选中）
const BEVEL_PARAMS = {
  offset_type: { schema: { kind: "string" }, optional: true, doc: "How width is measured, as Blender's Width Type: offset (default) | width | depth | percent | absolute." },
  segments: { schema: NUM, optional: true, doc: "Segments across the bevel (1 to 1000; default 1)." },
  profile: { schema: NUM, optional: true, doc: "Profile shape 0 to 1 (default 0.5 = round; 1 = square; below 0.25 = concave)." },
  custom_profile: { schema: { kind: "json" }, optional: true, doc: "Custom profile: [[x, y], ...] polyline from (1, 0) to (0, 1), sampled evenly by length; replaces the superellipse." },
  clamp_overlap: { schema: { kind: "boolean" }, optional: true, doc: "Clamp the width so the bevel does not overlap (default false, as in Blender)." },
  loop_slide: { schema: { kind: "boolean" }, optional: true, doc: "Prefer sliding along edges over even widths (default true)." },
  mark_seam: { schema: { kind: "boolean" }, optional: true, doc: "Extend seams across the bevel (default false)." },
  mark_sharp: { schema: { kind: "boolean" }, optional: true, doc: "Extend sharp edges across the bevel (default false)." },
  miter_outer: { schema: { kind: "string" }, optional: true, doc: "Outer miter: sharp (default) | patch | arc." },
  miter_inner: { schema: { kind: "string" }, optional: true, doc: "Inner miter: sharp (default) | arc." },
  spread: { schema: NUM, optional: true, doc: "Inner arc miter spread, meters (default 0.1)." },
  vmesh_method: { schema: { kind: "string" }, optional: true, doc: "Corner fill: adj (grid fill, default) | cutoff." },
  material_slot: { schema: NUM, optional: true, doc: "Material slot for the new faces; -1 (default) = take it from the faces next to them." },
} as const satisfies Params;
const bevelOptions = (C: string, a: Args, mesh: EditMesh, glue: MeshGlue, near: readonly number[], amount: number): BevelOptions => {
  const pick = <T extends string>(field: string, all: readonly T[], def: T): T => {
    if (!has(a, field)) return def;
    const v = a[field];
    if (typeof v !== "string" || !isOneOf(all, v)) fail(C, `${field}: ${String(v)} is not one of ${all.join(", ")}`);
    return v;
  };
  const offsetType = pick<BevelOffsetType>("offset_type", ["offset", "width", "depth", "percent", "absolute"], "offset");
  if (offsetType === "percent" && amount > 100) fail(C, `width: ${amount} percent is more than 100`);
  const profile = has(a, "profile") ? finite(C, "profile", a.profile) : 0.5;
  if (profile < 0 || profile > 1) fail(C, `profile: ${profile} must be 0 to 1`);
  let customProfile: [number, number][] | undefined;
  if (has(a, "custom_profile")) {
    const cp = a.custom_profile;
    const isPairs = (v: unknown): v is readonly (readonly [number, number])[] => Array.isArray(v) && v.length >= 2 && v.every((q) => Array.isArray(q) && q.length === 2 && q.every((x) => typeof x === "number" && Number.isFinite(x)));
    if (!isPairs(cp)) fail(C, "custom_profile: give two or more [x, y] pairs of numbers");
    customProfile = cp.map((q) => [q[0], q[1]]);
  }
  const spread = has(a, "spread") ? finite(C, "spread", a.spread) : 0.1;
  if (spread < 0) fail(C, `spread: ${spread} must be 0 or more`);
  // 原来的边上的标记（Blender 读接缝 / 硬边，也照抄到新边上）：趁这些边还活着先读下来
  const snap = new Map<number, number[]>();
  for (const p of near) for (const e of mesh.edgesOfPoint(p)) if (!snap.has(e)) snap.set(e, EDGE_COLS.map((c) => glue.columns.read("edge", c, [e])[0] ?? 0));
  edgeSnap = snap;
  const col = (e: number, c: (typeof EDGE_COLS)[number]): number => (snap.get(e) ?? [])[EDGE_COLS.indexOf(c)] ?? 0;
  return {
    amount, offsetType, profile, customProfile, spread,
    segments: has(a, "segments") ? intIn(C, "segments", a.segments, 1, 1000) : 1,
    clampOverlap: a.clamp_overlap === true, loopSlide: a.loop_slide !== false, markSeam: a.mark_seam === true, markSharp: a.mark_sharp === true,
    miterOuter: pick<BevelMiter>("miter_outer", ["sharp", "patch", "arc"], "sharp"),
    miterInner: pick<"sharp" | "arc">("miter_inner", ["sharp", "arc"], "sharp"),
    vmeshMethod: pick<"adj" | "cutoff">("vmesh_method", ["adj", "cutoff"], "adj"),
    edgeMarks: (e) => ({ seam: col(e, "uv_seam") === 1, sharp: col(e, "sharp_edge") === 1 }),
    // 挑代表面：Blender 先比选中（选中的优先）、再比材质号小的
    faceRank: (f) => [glue.columns.read("face", "selected", [f])[0] === 1 ? 0 : 1, glue.columns.read("face", "material_slot", [f])[0] ?? 0],
  };
};
let edgeSnap = new Map<number, number[]>();
const bevelGlue = (C: string, a: Args, mesh: EditMesh, glue: MeshGlue, r: BevelResult, kind: "edge" | "point", asked: number): void => {
  // 边的值：先把圆角里面的线写成平滑（同 mesh.set_edge_marks 的 smooth 那一档），再照 Blender 的先后抄值、改接缝 / 硬边，最后每列写一次
  const cells = new Map<number, number[]>();
  const cur = (e: number): number[] => {
    let c = cells.get(e);
    if (!c) { c = EDGE_COLS.map((n) => (mesh.edgeAlive(e) ? glue.columns.read("edge", n, [e])[0] ?? 0 : 0)); cells.set(e, c); }
    return c;
  };
  const set = (e: number, name: (typeof EDGE_COLS)[number], v: number): void => { cur(e)[EDGE_COLS.indexOf(name)] = v; };
  for (const e of r.smoothEdges) for (const [n, v] of markValues("smooth")) set(e, n as (typeof EDGE_COLS)[number], v);
  for (const { to, from } of r.edgeCopies) { const src = edgeSnap.get(from); if (src && mesh.edgeAlive(to)) cells.set(to, [...src]); }
  for (const fl of r.edgeFlags) {
    if (!mesh.edgeAlive(fl.edge)) continue;
    if (fl.seam !== undefined) set(fl.edge, "uv_seam", fl.seam ? 1 : 0);
    if (fl.sharp === true) for (const [n, v] of markValues("sharp")) set(fl.edge, n as (typeof EDGE_COLS)[number], v);
    if (fl.sharp === false) set(fl.edge, "sharp_edge", 0);
  }
  const rows = [...cells.keys()].filter((e) => mesh.edgeAlive(e)).sort((x, y) => x - y);
  if (rows.length) EDGE_COLS.forEach((n, i) => glue.columns.write("edge", MESH_COLUMNS[n], rows, rows.map((e) => cells.get(e)![i])));
  edgeSnap = new Map();
  // 材质槽（Blender material ≥ 0：新长的面都用这一个）
  const mat = has(a, "material_slot") ? intIn(C, "material_slot", a.material_slot, -1, 32767) : -1;
  if (mat >= 0 && r.faces.length) glue.columns.write("face", MESH_COLUMNS.material_slot, r.faces, r.faces.map(() => mat));
  // 选区照 Blender（editmesh_bevel.cc：先全不选、再选 faces.out）：重建的面照着原面抄了「选中」，清掉；新长的面选上
  const out = new Set(r.faces), rebuilt = glue.book.born("face").filter((f) => !out.has(f));
  if (rebuilt.length) glue.columns.write("face", MESH_COLUMNS.selected, rebuilt, rebuilt.map(() => 0));
  if (r.faces.length) glue.columns.write("face", MESH_COLUMNS.selected, r.faces, r.faces.map(() => 1));
  if (r.skipped > 0) mesh.comment({ code: "bevel.skipped", kind, count: r.skipped });
  if (r.clamped && r.faces.length) mesh.comment({ code: "bevel.clamped", width: r.width });
  if (r.badFaces > 0) mesh.comment({ code: "bevel.badFaces", count: r.badFaces });
  if (!r.faces.length && !r.rebuilt.length) mesh.comment({ code: "bevel.nothing", kind, count: asked });
};
const BEVEL_COMMANDS = [
  defineFreeformCommand("mesh.bevel_edges", "Bevels edges the way Blender's Bevel (affect edges) does, ported from bmesh_bevel.cc: every width type, profile, miter, corner fill and clamp option. Width in meters (percent: 0 to 100).", {
    asset: GUID, edges: ROWS("the edges to bevel"), width: { schema: NUM, doc: "Bevel amount (more than 0): meters, or percent when offset_type is percent." },
    ...BEVEL_PARAMS,
  }, (S, a, C) => {
    const wd = positive(C, "width", a.width);
    const { mesh, glue } = meshOf(C, S, a.asset), es = rowsOf(C, mesh, "edge", a.edges, "edges");
    if (!es.length) cancel(C, "tooFewElements", { kind: "edge", need: 1, got: 0 }, "edges: give at least one edge");
    const near = [...new Set(es.flatMap((e) => mesh.edgePoints(e)))];
    const o = bevelOptions(C, a, mesh, glue, near, wd);
    atomic(C, () => bevelGlue(C, a, mesh, glue, bevelEdges(mesh, es, o), "edge", es.length));
    return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
  }),

  defineFreeformCommand("mesh.bevel_points", "Bevels points the way Blender's Bevel (affect vertices) does, ported from bmesh_bevel.cc. Width in meters (percent: 0 to 100).", {
    asset: GUID, points: ROWS("the points to bevel"), width: { schema: NUM, doc: "Bevel amount (more than 0): meters, or percent when offset_type is percent." },
    ...BEVEL_PARAMS,
  }, (S, a, C) => {
    const wd = positive(C, "width", a.width);
    const { mesh, glue } = meshOf(C, S, a.asset), ps = rowsOf(C, mesh, "point", a.points, "points");
    if (!ps.length) cancel(C, "tooFewElements", { kind: "point", need: 1, got: 0 }, "points: give at least one point");
    const o = bevelOptions(C, a, mesh, glue, ps, wd);
    atomic(C, () => bevelGlue(C, a, mesh, glue, bevelVerts(mesh, ps, o), "point", ps.length));
    return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
  }),
] as const;

// 2026-11-28（Claude Fable 5.2，上岸表第 14 件前一半）：合并点从老内核换到新的底层动作（src/freeform/ops/merge.ts，照 Blender 的 bmo_removedoubles.cc）；加塌缩、按距离合并两条
/** 合并三条共用的收尾：留下的点选上（Blender 合并时把选中并过去）；一个点都没并 = 说一句。 */
const merged = (mesh: EditMesh, glue: MeshGlue, r: MergeResult, moved = false): AddedRows => {
  const live = r.points.filter((x) => mesh.pointAlive(x));
  if (r.merged > 0 && live.length) glue.columns.write("point", MESH_COLUMNS.selected, live, live.map(() => 1));
  if (r.merged === 0 && !moved) mesh.comment({ code: "nothingToMerge" });
  if (r.merged > 0) mesh.comment({ code: "merged", count: r.merged });   // 并掉了几个点（2026-12-07；user：「能预览看见有多少个点被合并」）
  return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
};
// mesh.merge（2026-12-11 Claude Fable 5.2；用语规范 E11、E12，user 12-11「没排进施工的几条也一起做下」）：原来的四条 mesh.merge_points、mesh.merge_each、mesh.merge_by_distance、mesh.weld_onto 并成这一条。
//   两样分开说：哪些点并在一起（group）、并到哪里（target）。照 Blender 的 M 菜单：At Center / At Cursor / At First / At Last = group all 加 target；Collapse = group connected；By Distance = group by_distance。
//   算法没有动（pointMerge、collapseEdges、removeDoubles）；现在没有算法的组合（connected 配中心以外的 target、by_distance 配 target）= 拒，不是悄悄照别的做。
//   only_unselected = 焊到别的点上（2026-12-07；user：「炸开的时候加一个马后炮就是自动焊接」「就是只焊接两个被合并物体之间的」）：给的点只并到没给的点上，给的点之间不互相并；一个都没并上 = 什么都不做、不说话。
//   API 的登记里 weldElements 这件事叫的就是这一条（group by_distance、only_unselected true）。
const MERGE_FACE_MARK_COMMANDS = [
  defineFreeformCommand("mesh.merge", "Merges points the way Blender's Merge menu does (M). group says which points merge together: \"all\" = all the given points into one (At Center / At First / At Last / At Cursor, see target); \"connected\" = each connected group of the given edges into its own point at that group's center (Merge > Collapse; 分别合并); \"by_distance\" = points closer than distance (Merge > By Distance), each group merging into one point that stays where it was. The points are the given points plus the points of the given edges and faces.", {
    asset: GUID, points: ROWS("points", true), edges: ROWS("edges", true), faces: ROWS("faces", true),
    group: { schema: { kind: "string" }, doc: "\"all\", \"connected\" or \"by_distance\"." },
    target: { schema: { kind: "json" }, optional: true, doc: "Where the merged point goes, for group all: \"center\" (default), \"first\" or \"last\" (of the points as given), or [x, y, z] in meters. group connected always merges at each group's center; group by_distance keeps the surviving point where it was." },
    distance: { schema: NUM, optional: true, doc: "For group by_distance: merge distance, meters (0 or more; default 0.0001, as in Blender)." },
    unselected: { schema: { kind: "boolean" }, optional: true, doc: "For group by_distance: also merge the given points onto points that are not given; those stay where they are and are never merged away (default false). Blender's use_unselected. With it one point is enough." },
    only_unselected: { schema: { kind: "boolean" }, optional: true, doc: "For group by_distance: the given points merge only onto points that are not given, never with each other (weld onto the rest of the mesh; default false). Nothing within the distance = nothing is done." },
  }, (S, a, C) => {
    const group = a.group;
    if (group !== "all" && group !== "connected" && group !== "by_distance") fail(C, "group: \"all\", \"connected\" or \"by_distance\"");
    if (group !== "by_distance") for (const k of ["distance", "unselected", "only_unselected"]) if (has(a, k)) fail(C, `${k}: only with group by_distance`);
    const { mesh, glue } = meshOf(C, S, a.asset);
    if (group === "connected") {
      if (has(a, "target") && a.target !== "center") fail(C, "target: group connected merges at each group's center");
      if (rowsOf(C, mesh, "point", a.points, "points").length || rowsOf(C, mesh, "face", a.faces, "faces").length) fail(C, "group connected takes edges");
      const es = rowsOf(C, mesh, "edge", a.edges, "edges");
      if (!es.length) cancel(C, "tooFewElements", { kind: "edge", need: 1, got: 0 }, "edges: give at least one edge");
      return atomic(C, () => merged(mesh, glue, collapseEdges(mesh, es)));
    }
    // 点 = 给的点（照给的先后）加上给的边、面的点
    const seen = new Set<number>(), ps: number[] = [];
    const take = (x: number): void => { if (!seen.has(x)) { seen.add(x); ps.push(x); } };
    for (const x of rowsOf(C, mesh, "point", a.points, "points")) take(x);
    for (const e of rowsOf(C, mesh, "edge", a.edges, "edges")) for (const x of mesh.edgePoints(e)) take(x);
    for (const f of rowsOf(C, mesh, "face", a.faces, "faces")) for (const c of mesh.ringCorners(f)) take(mesh.cornerPoint(c));
    if (group === "all") {
      if (ps.length < 2) cancel(C, "tooFewElements", { kind: "point", need: 2, got: ps.length }, "give two or more points");
      const t = has(a, "target") ? a.target : "center";
      const co: readonly [number, number, number] = t === "center" ? centerOf(mesh, ps) : t === "first" ? mesh.pointAt(ps[0]) : t === "last" ? mesh.pointAt(ps[ps.length - 1])
        : Array.isArray(t) && t.length === 3 ? (() => { const v = vec(C, "target", t); return [v.x, v.y, v.z] as const; })() : fail(C, "target: \"center\", \"first\", \"last\" or [x, y, z]");
      return atomic(C, () => merged(mesh, glue, pointMerge(mesh, ps, co), true));
    }
    if (has(a, "target")) fail(C, "target: group by_distance keeps the surviving point where it was");
    const only = a.only_unselected === true, unselected = only || a.unselected === true;
    const dist = has(a, "distance") ? finite(C, "distance", a.distance) : 0.0001;
    if (dist < 0) fail(C, `distance: ${dist} must be 0 or more`);
    const need = unselected ? 1 : 2;
    if (ps.length < need) cancel(C, "tooFewElements", { kind: "point", need, got: ps.length }, need === 1 ? "give at least one of points, edges, faces" : "give two or more points");
    return atomic(C, () => {
      if (!unselected) return merged(mesh, glue, removeDoubles(mesh, ps, dist));
      // 并到没给的点上（Blender 的 EDBM_automerge：find_doubles verts = 所有的点、keep_verts = 没选的）：整个网格的点都过一遍，没给的只当目标
      const all = mesh.allPoints(), r = removeDoubles(mesh, all, dist, all.filter((x) => !seen.has(x)), only);
      if (!only) return merged(mesh, glue, r);
      if (r.merged > 0) mesh.comment({ code: "merged", count: r.merged });
      return { points: glue.book.born("point"), edges: glue.book.born("edge"), faces: glue.book.born("face") };
    });
  }),

  defineFreeformCommand("mesh.make_edge_face", "Makes a face from what is given, the way the F menu verb does: fill an open ring of edges, or make one face / one edge from a chain, two edges or points.", {
    asset: GUID, points: ROWS("points", true), edges: ROWS("edges", true), faces: ROWS("faces", true),
  }, (S, a, C) => {
    const { mesh, glue } = meshOf(C, S, a.asset);
    const s = { points: rowsOf(C, mesh, "point", a.points, "points"), edges: rowsOf(C, mesh, "edge", a.edges, "edges"), faces: rowsOf(C, mesh, "face", a.faces, "faces") };
    if (!s.points.length && !s.edges.length && !s.faces.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");
    return atomic(C, () => {
      const born = fillFaces(mesh, s);   // 做不成 = 算法说一句（一格没写），交回空的
      // 选区照 Blender（edbm_add_edge_face_exec：faces.out、edges.out 选上，带冲刷；别的不动）：新面连它的一圈边和点、新边连它的两头（2026-12-02，user「三个和blender对齐」）
      const fs = born.faces.filter((f) => mesh.faceAlive(f)), es = new Set(born.edges.filter((e) => mesh.edgeAlive(e))), ps = new Set<number>();
      for (const f of fs) for (const c of mesh.ringCorners(f)) { const e = mesh.cornerEdge(c); if (e >= 0) es.add(e); ps.add(mesh.cornerPoint(c)); }
      for (const e of es) { const [x, y] = mesh.edgePoints(e); ps.add(x); ps.add(y); }
      const on = (d: Dom, rows: readonly number[]) => { if (rows.length) glue.columns.write(d, MESH_COLUMNS.selected, [...rows], rows.map(() => 1)); };
      on("face", fs); on("edge", [...es]); on("point", [...ps]);
      return born;
    });
  }),

  defineFreeformCommand("mesh.set_edge_marks", "Sets or clears one mark on edges: sharp / smooth (turning one on clears the other; turning one off clears only edges that have it; smooth = the surface neither breaks nor ends here: between two faces no structure line, on an edge with one face no outline), auxiliary (an edge that only exists to define a hole), hidden, uv_seam.", {
    asset: GUID, edges: ROWS("the edges"), mark: { schema: { kind: "string" }, doc: MARKS.join(" | ") }, on: { schema: { kind: "boolean" }, doc: "Set (true) or clear (false)." },
  }, (S, a, C) => {
    const mark = a.mark;
    if (!isOneOf(MARKS, mark)) fail(C, `mark: ${String(a.mark)} is not one of ${MARKS.join(", ")}`);
    const { mesh, glue } = meshOf(C, S, a.asset), es = rowsOf(C, mesh, "edge", a.edges, "edges"), on = a.on === true;
    if (!es.length) cancel(C, "tooFewElements", { kind: "edge", need: 1, got: 0 }, "edges: give at least one edge");
    // 没有几何的那一段（不改几何，只写边上的列）：整条是胶水，读写都经胶水的写列的口（第四十六刀）；列名在这里
    const write = (rows: readonly number[], vals: readonly (readonly [MeshColumnName, 1 | 0])[]) => { for (const [col, v] of vals) glue.columns.write("edge", MESH_COLUMNS[col], rows, rows.map(() => v)); };
    const isMarked = (e: number, m: EdgeMark) => markValues(m).every(([col, v]) => edgeHasMark(glue, col, e) === (v === 1));
    // 只写本来不是要的样子的边；一条都没有 = 说一句 marksUnchanged，什么都不写（2026-11-29：公共乱走撞到「关 sharp、三条都不是 sharp」悄悄什么都没做）
    const col: MeshColumnName = mark === "uv_seam" ? "uv_seam" : mark === "auxiliary" ? "auxiliary" : "hidden";   // 这几种是单独的一列：直接写那一列
    const todo = mark === "sharp" || mark === "smooth"
      ? es.filter((e) => isMarked(e, mark) !== on)   // 开一档 = 另两档清掉；关 = 只清本来就是这一档的
      : es.filter((e) => edgeHasMark(glue, col, e) !== on);
    if (!todo.length) { mesh.comment({ code: "marksUnchanged", mark, edges: es.length }); return NONE; }
    atomic(C, () => {
      if (mark === "sharp" || mark === "smooth") write(todo, markValues(on ? mark : "none"));
      else if (mark === "uv_seam") write(todo, markValues(on ? "seam" : "unseam"));
      else write(todo, [[col, on ? 1 : 0]]);
    });
    return NONE;
  }),
] as const;

// ───── 位置调整（UX 表第 47 件第一轮，2026-12-02 Claude Opus 5.5）：只挪点的十条，照 LoopTools / Blender 对拍；算法在 ops/position-adjust/，和 Blender 的出入写在各个算法文件头上 ─────
// 共同的规矩：只挪点（不加、不删、不改连法），交回 NONE；一个点都没挪 = 说一句 nothingMoved；有几块因为点太少 / 叠在一起 / 在一条线上跳过了 = 说一句 groupsSkipped { count }。
// 力度 influence 一律 0–1（LoopTools 的 0–100% 换成比例）；方向、位置一律这份几何自己的空间、米。
const INFLUENCE = { schema: NUM, optional: true, doc: "How far each point goes toward its new place, 0 to 1 (default 1). LoopTools' Influence as a fraction." } as const satisfies Param;
const GROUPS = { schema: { kind: "string" }, optional: true, doc: "\"connected\" (default; each piece joined by the given edges is done on its own, as LoopTools does) or \"together\" (all the given points as one, as S X 0 in Blender)." } as const satisfies Param;
const ORIGIN = { schema: VEC3, optional: true, doc: "A point the result goes through, meters (default: each piece's center)." } as const satisfies Param;
const AXES = { schema: { kind: "tuple", of: [{ kind: "boolean" }, { kind: "boolean" }, { kind: "boolean" }] }, optional: true, doc: "Which of x, y, z may change (default all three)." } as const satisfies Param;
const unitIn = (C: string, a: Args, f: string, dflt: number, lo = 0, hi = 1): number => { if (!has(a, f)) return dflt; const v = finite(C, f, a[f]); if (v < lo || v > hi) fail(C, `${f}: ${v} must be from ${lo} to ${hi}`); return v; };
const oneOf = <T extends string>(C: string, a: Args, f: string, xs: readonly T[], dflt: T): T => { if (!has(a, f)) return dflt; const v = a[f]; if (typeof v !== "string" || !isOneOf(xs, v)) fail(C, `${f}: ${String(v)} is not one of ${xs.join(", ")}`); return v; };
const dirOf = (C: string, f: string, v: unknown): V3 => { const d = vec(C, f, v); if (!(hypot(d.x, d.y, d.z) > 0)) fail(C, `${f}: the direction has no length`); return [d.x, d.y, d.z]; };
const v3Of = (C: string, a: Args, f: string): V3 | undefined => { if (!has(a, f)) return undefined; const d = vec(C, f, a[f]); return [d.x, d.y, d.z]; };
const axesOf = (a: { readonly axes?: readonly [boolean, boolean, boolean] }): readonly [boolean, boolean, boolean] => a.axes ? [a.axes[0] === true, a.axes[1] === true, a.axes[2] === true] : [true, true, true];
/** 收尾：照算法交的结果说话。 */
const adjusted = (mesh: EditMesh, r: AdjustResult): AddedRows => {
  if (r.skipped > 0) mesh.comment({ code: "groupsSkipped", count: r.skipped });
  if (r.moved === 0) mesh.comment({ code: "nothingMoved" });
  return NONE;
};
/** 点、边、面三样都可以不给（工具照选区递三列）；一样都没有 = tooFewElements。 */
const sel3 = (C: string, mesh: EditMesh, a: Args) => {
  const s = { points: rowsOf(C, mesh, "point", a.points, "points"), edges: rowsOf(C, mesh, "edge", a.edges, "edges"), faces: rowsOf(C, mesh, "face", a.faces, "faces") };
  if (!s.points.length && !s.edges.length && !s.faces.length) cancel(C, "tooFewElements", { kind: "element", need: 1, got: 0 }, "give at least one of points, edges, faces");
  return s;
};
const needPoints = (C: string, mesh: EditMesh, a: Args, need = 1): number[] => {
  const ps = rowsOf(C, mesh, "point", a.points, "points");
  if (ps.length < need) cancel(C, "tooFewElements", { kind: "point", need, got: ps.length }, `points: give at least ${need}`);
  return ps;
};
const needEdges = (C: string, mesh: EditMesh, a: Args): number[] => {
  const es = rowsOf(C, mesh, "edge", a.edges, "edges");
  if (!es.length) cancel(C, "tooFewElements", { kind: "edge", need: 1, got: 0 }, "edges: give at least one edge");
  return es;
};
const SEL3 = { points: ROWS("points", true), edges: ROWS("edges (they join the points into pieces / loops)", true), faces: ROWS("faces", true) };

const POSITION_ADJUST_BISECT_FLIP_COMMANDS = [
  defineFreeformCommand("mesh.flatten", "Flattens points onto a plane (LoopTools Flatten; 拍平, nicknamed 二向箔). The plane is the best fit, the average point normal, or one with a given normal; it goes through each piece's center or a given origin.", {
    asset: GUID, points: ROWS("the points to flatten"), edges: ROWS("edges joining the points into pieces", true),
    plane: { schema: { kind: "json" }, optional: true, doc: "\"best_fit\" (default), \"normal\", or a normal [x, y, z] (S X 0 = [1, 0, 0]; the view direction for LoopTools' View)." },
    origin: ORIGIN, groups: GROUPS, influence: INFLUENCE,
  }, (S, a, C) => {
    const pl = a.plane, plane = pl === undefined || pl === "best_fit" ? "best_fit" as const : pl === "normal" ? "normal" as const : Array.isArray(pl) ? dirOf(C, "plane", pl) : fail(C, "plane: \"best_fit\", \"normal\" or [x, y, z]");
    const origin = v3Of(C, a, "origin"), groups = oneOf(C, a, "groups", ["connected", "together"] as const, "connected"), influence = unitIn(C, a, "influence", 1);
    const { mesh } = meshOf(C, S, a.asset), ps = needPoints(C, mesh, a), es = rowsOf(C, mesh, "edge", a.edges, "edges");
    return atomic(C, () => adjusted(mesh, flatten(mesh, ps, es, { plane, ...(origin ? { origin } : {}), groups, influence })));
  }),

  defineFreeformCommand("mesh.straighten", "Moves points onto a straight line (S X 0 S Y 0 in Blender). The line is the best fit, the line through the two ends of a chain of edges, or one along a given direction.", {
    asset: GUID, points: ROWS("the points to straighten"), edges: ROWS("edges joining the points into pieces (needed for \"ends\")", true),
    line: { schema: { kind: "json" }, optional: true, doc: "\"best_fit\" (default), \"ends\" (through the two ends of each open chain; the ends stay), or a direction [x, y, z]." },
    origin: ORIGIN, groups: GROUPS, influence: INFLUENCE,
  }, (S, a, C) => {
    const ln = a.line, line = ln === undefined || ln === "best_fit" ? "best_fit" as const : ln === "ends" ? "ends" as const : Array.isArray(ln) ? dirOf(C, "line", ln) : fail(C, "line: \"best_fit\", \"ends\" or [x, y, z]");
    const origin = v3Of(C, a, "origin"), groups = oneOf(C, a, "groups", ["connected", "together"] as const, "connected"), influence = unitIn(C, a, "influence", 1);
    const { mesh } = meshOf(C, S, a.asset), ps = needPoints(C, mesh, a), es = rowsOf(C, mesh, "edge", a.edges, "edges");
    return atomic(C, () => adjusted(mesh, straighten(mesh, ps, es, { line, ...(origin ? { origin } : {}), groups, influence })));
  }),

  defineFreeformCommand("mesh.make_circle", "Moves loops into circles (LoopTools Circle). Loops come from the given edges (edges inside the given faces do not count); a lone given point makes the ring of faces around it a circle and is flattened onto it.", {
    asset: GUID, ...SEL3,
    fit: { schema: { kind: "string" }, optional: true, doc: "\"best\" (default; least-squares circle) or \"inside\" (points only move toward the center)." },
    radius: { schema: NUM, optional: true, doc: "Radius in meters (default: the fitted one)." },
    regular: { schema: { kind: "boolean" }, optional: true, doc: "Same distance between all points along the circle (default true)." },
    angle: { schema: NUM, optional: true, doc: "Turn the circle by this many radians (default 0)." },
    influence: INFLUENCE,
  }, (S, a, C) => {
    const fit = oneOf(C, a, "fit", ["best", "inside"] as const, "best"), radius = has(a, "radius") ? finite(C, "radius", a.radius) : undefined;
    if (radius !== undefined && radius < 0) fail(C, `radius: ${radius} must be 0 or more`);
    const angle = has(a, "angle") ? finite(C, "angle", a.angle) : 0, regular = a.regular !== false, influence = unitIn(C, a, "influence", 1);
    const { mesh } = meshOf(C, S, a.asset), s = sel3(C, mesh, a);
    return atomic(C, () => adjusted(mesh, makeCircle(mesh, s.points, s.edges, s.faces, { fit, ...(radius !== undefined ? { radius } : {}), regular, angle, influence })));
  }),

  defineFreeformCommand("mesh.to_sphere", "Pushes points toward a sphere (Blender To Sphere): each point slides along the line from the center, toward the average distance of all of them.", {
    asset: GUID, points: ROWS("the points"),
    factor: { schema: NUM, optional: true, doc: "0 = as they are, 1 = on the sphere (default 1)." },
    center: { schema: VEC3, optional: true, doc: "The center in meters (default: the points' median point)." },
  }, (S, a, C) => {
    const factor = unitIn(C, a, "factor", 1), center = v3Of(C, a, "center");
    const { mesh } = meshOf(C, S, a.asset), ps = needPoints(C, mesh, a);
    return atomic(C, () => adjusted(mesh, toSphere(mesh, ps, { factor, ...(center ? { center } : {}) })));
  }),

  defineFreeformCommand("mesh.space_evenly", "Spaces the points of each chain of edges evenly along it (LoopTools Space): the points move along a spline through where they are now; an open chain's ends stay.", {
    asset: GUID, edges: ROWS("the edges (chains and loops)"),
    interpolation: { schema: { kind: "string" }, optional: true, doc: "\"cubic\" (default) or \"linear\" (points stay on the edges as they are)." },
    influence: INFLUENCE,
  }, (S, a, C) => {
    const interpolation = oneOf(C, a, "interpolation", ["cubic", "linear"] as const, "cubic"), influence = unitIn(C, a, "influence", 1);
    const { mesh } = meshOf(C, S, a.asset), es = needEdges(C, mesh, a);
    return atomic(C, () => adjusted(mesh, spaceEvenly(mesh, es, { interpolation, influence })));
  }),

  defineFreeformCommand("mesh.curve", "Turns loops into smooth curves (LoopTools Curve): along each loop through a given point, the given points are the knots and the other points move onto a spline through them. A fully given loop works on the loops across it instead.", {
    asset: GUID, points: ROWS("the knots"),
    interpolation: { schema: { kind: "string" }, optional: true, doc: "\"cubic\" (default) or \"linear\"." },
    regular: { schema: { kind: "boolean" }, optional: true, doc: "Space the moved points evenly (default true)." },
    boundaries: { schema: { kind: "boolean" }, optional: true, doc: "Only change the part of each loop between its first and last given point (default false)." },
    restriction: { schema: { kind: "string" }, optional: true, doc: "\"none\" (default), \"extrude\" (points only move out along their normal) or \"indent\" (only in)." },
    influence: INFLUENCE,
  }, (S, a, C) => {
    const interpolation = oneOf(C, a, "interpolation", ["cubic", "linear"] as const, "cubic"), restriction = oneOf(C, a, "restriction", ["none", "extrude", "indent"] as const, "none");
    const regular = a.regular !== false, boundaries = a.boundaries === true, influence = unitIn(C, a, "influence", 1);
    const { mesh } = meshOf(C, S, a.asset), ps = needPoints(C, mesh, a);
    return atomic(C, () => adjusted(mesh, curve(mesh, ps, { interpolation, regular, boundaries, restriction, influence })));
  }),

  defineFreeformCommand("mesh.relax", "Relaxes chains of edges so they are smoother (LoopTools Relax): every other point moves halfway to a spline through its neighbours, alternating, for some iterations.", {
    asset: GUID, edges: ROWS("the edges (chains and loops)"),
    interpolation: { schema: { kind: "string" }, optional: true, doc: "\"cubic\" (default) or \"linear\"." },
    iterations: { schema: NUM, optional: true, doc: "How many times, 1 to 100 (default 1; LoopTools offers 1, 3, 5, 10, 25)." },
    regular: { schema: { kind: "boolean" }, optional: true, doc: "Also even out the spacing (default true)." },
  }, (S, a, C) => {
    const interpolation = oneOf(C, a, "interpolation", ["cubic", "linear"] as const, "cubic"), iterations = has(a, "iterations") ? intIn(C, "iterations", a.iterations, 1, 100) : 1, regular = a.regular !== false;
    const { mesh } = meshOf(C, S, a.asset), es = needEdges(C, mesh, a);
    return atomic(C, () => adjusted(mesh, relax(mesh, es, { interpolation, iterations, regular })));
  }),

  defineFreeformCommand("mesh.smooth_points", "Smooths points (Blender Smooth Vertices): each point moves toward the average of all the points joined to it by an edge; all are worked out first, then moved; repeated.", {
    asset: GUID, points: ROWS("the points"),
    factor: { schema: NUM, optional: true, doc: "How far toward the average, -10 to 10 (default 0.5, as Blender's menu gives it)." },
    repeat: { schema: NUM, optional: true, doc: "How many times, 1 to 1000 (default 1)." },
    axes: AXES,
  }, (S, a, C) => {
    const factor = unitIn(C, a, "factor", 0.5, -10, 10), repeat = has(a, "repeat") ? intIn(C, "repeat", a.repeat, 1, 1000) : 1, axes = axesOf(a);
    const { mesh } = meshOf(C, S, a.asset), ps = needPoints(C, mesh, a);
    return atomic(C, () => adjusted(mesh, smoothPoints(mesh, ps, { factor, repeat, axes })));
  }),

  defineFreeformCommand("mesh.smooth_laplacian", "Laplacian smooth (Blender Smooth Laplacian): solves for new places with cotangent weights over the faces whose points are all given; points on an open border or next to faces not given smooth only along the border.", {
    asset: GUID, points: ROWS("the points"),
    repeat: { schema: NUM, optional: true, doc: "How many times, 1 to 1000 (default 1)." },
    lambda_factor: { schema: NUM, optional: true, doc: "Strength inside, 1e-7 to 1000 (default 1)." },
    lambda_border: { schema: NUM, optional: true, doc: "Strength on borders, 1e-7 to 1000 (default 0.00005)." },
    axes: AXES,
    preserve_volume: { schema: { kind: "boolean" }, optional: true, doc: "Scale the points about the origin afterwards so the whole mesh keeps its volume (default true)." },
  }, (S, a, C) => {
    const repeat = has(a, "repeat") ? intIn(C, "repeat", a.repeat, 1, 1000) : 1, lambdaFactor = unitIn(C, a, "lambda_factor", 1, 1e-7, 1000), lambdaBorder = unitIn(C, a, "lambda_border", 5e-5, 1e-7, 1000);
    const axes = axesOf(a), preserveVolume = a.preserve_volume !== false;
    const { mesh } = meshOf(C, S, a.asset), ps = needPoints(C, mesh, a);
    return atomic(C, () => {
      const r = smoothLaplacian(mesh, ps, { repeat, lambdaFactor, lambdaBorder, axes, preserveVolume });
      if (!r.solved) mesh.comment({ code: "solverFailed" });
      return adjusted(mesh, r);
    });
  }),

  defineFreeformCommand("mesh.randomize", "Moves points by random amounts (Blender Randomize): each goes offset × t in a random direction, t between uniform and 1; normal bends the directions toward the point normal. The same seed and points give the same result.", {
    asset: GUID, points: ROWS("the points"),
    offset: { schema: NUM, optional: true, doc: "Distance in meters, -10 to 10 (default 0.1, as Blender's menu gives it)." },
    uniform: { schema: NUM, optional: true, doc: "0 to 1 (default 0): the least share of offset each point moves." },
    normal: { schema: NUM, optional: true, doc: "0 to 1 (default 0): how much the directions follow the point normals." },
    seed: { schema: NUM, optional: true, doc: "Whole number 0 to 10000 (default 0)." },
  }, (S, a, C) => {
    const offset = unitIn(C, a, "offset", 0.1, -10, 10), uniform = unitIn(C, a, "uniform", 0), normal = unitIn(C, a, "normal", 0), seed = has(a, "seed") ? intIn(C, "seed", a.seed, 0, 10000) : 0;
    const { mesh } = meshOf(C, S, a.asset), ps = needPoints(C, mesh, a);
    return atomic(C, () => adjusted(mesh, randomize(mesh, ps, { offset, uniform, normal, seed })));
  }),

  defineFreeformCommand("mesh.bisect", "Cuts the whole geometry along one coordinate plane of its own frame (Blender Bisect): edges and faces that cross the plane are split there, the new points lie exactly on it. clear removes everything on one side (what lies on the plane stays); the cut is left open, no cap. Nothing is selected or deselected.", {
    asset: GUID,
    axis: { schema: { kind: "string" }, doc: "x | y | z: the plane is where this coordinate is 0." },
    clear: { schema: { kind: "string" }, optional: true, doc: "positive | negative: also delete the faces, edges and points on that side of the plane. Left out: only cut." },
  }, (S, a, C) => {
    const axis: BisectAxis = a.axis === "x" ? 0 : a.axis === "y" ? 1 : a.axis === "z" ? 2 : fail(C, `axis: ${String(a.axis)} is not x, y or z`);
    if (has(a, "clear") && a.clear !== "positive" && a.clear !== "negative") fail(C, `clear: ${String(a.clear)} is not positive or negative`);
    const { mesh } = meshOf(C, S, a.asset);
    return atomic(C, () => {
      const r = bisectPlane(mesh, axis, !has(a, "clear") ? null : a.clear === "positive" ? 1 : -1);
      const gone = r.gone.faces + r.gone.edges + r.gone.points;
      if (!r.cutEdges && !r.cutFaces && !r.nudged && !gone) mesh.comment({ code: "nothingToBisect" });
      else mesh.comment({ code: "bisected", cutEdges: r.cutEdges, cutFaces: r.cutFaces, goneFaces: r.gone.faces, goneEdges: r.gone.edges, gonePoints: r.gone.points });
      return { points: r.points, edges: r.edges, faces: [] };
    });
  }),

  defineFreeformCommand("mesh.flip_faces", "Flips faces (reverses their corner order; each corner keeps its values, so they stay with their points).", { asset: GUID, faces: ROWS("the faces to flip") }, (S, a, C) => {
    const { mesh } = meshOf(C, S, a.asset), fs = rowsOf(C, mesh, "face", a.faces, "faces");
    if (!fs.length) cancel(C, "tooFewElements", { kind: "face", need: 1, got: 0 }, "faces: give at least one face");
    atomic(C, () => flipFaces(mesh, fs));
    return NONE;
  }),
] as const;

/** 自由建模的全部命令（mesh.*），顺序就是印在命令清单上的顺序。 */
export const FREEFORM_COMMANDS = [
  ...ADD_MOVE_AND_PICK_COMMANDS, ...SELECT_MORE_LESS_COMMANDS, ...SELECT_AND_EXTRUDE_COMMANDS, ...DUPLICATE_COMMANDS,
  ...BRIDGE_CUT_DELETE_INSET_COMMANDS, ...BEVEL_COMMANDS, ...MERGE_FACE_MARK_COMMANDS, ...POSITION_ADJUST_BISECT_FLIP_COMMANDS,
] as const;
declare module "../systems/api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof FREEFORM_COMMANDS> {} }

/** 跑一条（元婴返工工单第 6 刀起是系统层的命令）：开一段（点名的 = 参数里 GUID 那几格）→ 程序 → 收尾（落到夹住的面不留的那一侧、correctFaceAttributes、夹住了几下、Active Selection、中间层的话），收尾也在那一段里。
 *  clip = 「这样东西挪点时夹在哪几个坐标面上」从哪来（ClipSource；没递 = 哪里都不夹）。 */
function runFreeform(c: FreeformCommandSpec<string, Params>, clip: ClipSource | null, ctx: CommandContext, a: Args, comment: (c: CommandComment) => void): AddedRows {
  const named: Guid[] = [];
  for (const k of c.guids) { const g = a[k]; if (typeof g === "string" && !named.includes(g)) named.push(g); }
  const changed = { born: [] as number[], joined: [] as JoinedFaceJson[] }, own = typeof a.asset === "string" ? a.asset : null;
  const done = ctx.openCommand(named, (tables) => {
    const S: MeshTables = Object.freeze({ reader: ctx.reader, tables });
    const outerOpened = opened, outerClip = clipSource;
    opened = []; clipSource = clip; tableFaces = [];
    try {
      const out = c.program(S, a, c.name);
      // 新造的几何落到夹住的面不留的那一侧（2026-12-09，修改器收尾，试行；./ops/keep-side.ts）：整块在那一侧 = 翻过来；跨着面 = 沿面切开、清掉那一侧
      for (const gl of opened) {
        const mesh = meshOfGlue.get(gl);
        if (!mesh || !gl.clip.planes.some((pl) => pl.keep)) continue;
        const born = gl.book.born("point");
        if (!born.length) continue;
        const r = keepBornOnSide(mesh, born, gl.clip.planes, (fn) => gl.clip.free(fn));
        if (r.mirrored || r.cut) comment({ code: "bornKeptSide", mirrored: r.mirrored, cut: r.cut, goneFaces: r.goneFaces });
      }
      for (const gl of opened) gl.faceAttributes.correct();   // correctFaceAttributes（绘制工单第 12 刀）：点都落定之后（上面翻、切完了）；没开的那几份什么都不做
      for (const gl of opened) { const n = gl.book.clipped(); if (n) comment({ code: "pointsClipped", count: n }); }   // 夹住了几下（ClipPlane）：说一句
      for (const gl of opened) gl.active.settle();   // Active Selection 指着的行这一条命令里没了、不再选中 = 清空（上岸表第 126 件；只在这一处，命令里不各写一遍）
      for (const gl of opened) for (const x of gl.book.comments) comment(x);   // 中间层的话接到命令的口上
      // 这样东西里哪几张面换了（并起来的、新长的）：交给在面上挂着东西的那几家（下面 announceFacesChanged）。抄进另一个定义的不在这里：那是「到了」，统筹的命令叫
      for (const gl of opened) if (gl.asset === own) { for (const f of gl.book.born("face")) changed.born.push(f); changed.joined.push(...gl.book.joined().map(joinedJson)); }
      for (const f of tableFaces) changed.born.push(f);
      return out;
    } finally { opened = outerOpened; clipSource = outerClip; }
  });
  if (own !== null) announceFacesChanged(ctx, { asset: own, ...changed });
  return done;
}

/** 自由建模的命令在 API 里的登记：模块 mesh，系统层（元婴返工工单第 6 刀之前是 adapter：程序登记在元婴里）。号从 1.0.0 起算（user 2026-12-05）；1.1.0 = 加了 mesh.transform（工单第 5 刀）；1.3.0 = 加了 mesh.transformAll 和下面的声明（工单第 8 刀）；1.4.0 = mesh.duplicate 加可以省的 dest、route（工单第 9 刀）；1.5.0 = 加了 mesh.duplicateAll（工单第 10 刀）；1.6.0 = 加了 mesh.separate（2026-12-06）；1.7.0 = 加了 mesh.weldOnto（2026-12-07）；1.8.0 = 加了 mesh.bisect（2026-12-08）；1.9.0 = 加了 mesh.shrinkFatten（2026-12-08）；1.10.0 = 加了 mesh.replaceAll 和声明里的 replaceAll（修改器工单第 5 刀，2026-12-08）；1.10.1 = 签名没变、意思变了（2026-12-09，修改器收尾）：新造的几何落到夹住的面不留的那一侧 = 翻过来 / 切开（ops/keep-side.ts），mesh.addPrimitive 左手的坐标架把面翻回朝外，mesh.extrudeFaces 在夹住的面上不长夹层面；1.10.2 = 同样只是意思变了（2026-12-09）：mesh.insetFaces 区域的那一种在夹住的面上的开口边不插、各自的那一种内圈不夹，都不再长躺在坐标面里的夹层面。 ；2.1.0 = mesh.set_edge_marks 的 mark 拿掉 soft、加 auxiliary，标 sharp / smooth 不再写 soft（平滑工单第 1 刀，2026-12-14；user：「不用bump major」）；2.1.2 = 签名没变（元婴返工工单第 6 刀，2026-12-18）：搬成系统层的命令，命令里说做不了（CommandCanceled）时写过的也退回、说那一句（以前写过了 = 抛） 2.1.3 = 改了 face 之后照声明告诉挂着东西的各家（ApiModule.facesChanged）；桥接、放样出来的面没有 uv，不照旁边的面外推（2026-12-28 Claude Code）。2.1.4 = 抄进开着镜像的定义（duplicate、duplicate_all、separate 带 dest）时点照原位落，不再被压到镜像面上（2026-12-30 Claude Code）。 */
/** 这一家管 mesh 这种几何类型；统筹的系统（selection-broadcasting、部件引擎）要它做的几件事各叫哪条命令（部件引擎工单第 8 刀；user 2026-12-05 批：声明放 API 的登记）。
 *  图元不能藏（没有 hideElements）。 */
const GEOMETRY: readonly GeometryCommands[] = Object.freeze([Object.freeze({ geometryType: "mesh", commands: Object.freeze({ transformElements: "mesh.transform", duplicateElements: "mesh.duplicate", separateElements: "mesh.separate", deleteElements: "mesh.delete_elements", weldElements: "mesh.merge", transformAll: "mesh.transform_all", duplicateAll: "mesh.duplicate_all", replaceAll: "mesh.replace_all" }) })]);
type FreeformName = CommandNamesOf<typeof FREEFORM_COMMANDS>;
/** 这一家的 API 模块：clip = 「这样东西挪点时夹在哪几个坐标面上」从哪来（总接线递修改器系统的 modifierClipPlanes；没递 = 哪里都不夹）。 */
export function freeformApiModule(clip: ClipSource | null = null): ApiModule<FreeformName> {
  return Object.freeze({
    prefix: "mesh", version: version(2, 1, 4), layer: "system" as const, geometry: GEOMETRY,
    commands: Object.freeze(FREEFORM_COMMANDS.map((c): ApiCommandSpec<FreeformName> => Object.freeze({ name: c.name, doc: c.doc, params: c.params, run: (ctx: CommandContext, a: Args, comment: (x: CommandComment) => void) => runFreeform(c, clip, ctx, a, comment) }))),
  });
}
/** 不夹的那一份（测试、脚本）。 */
export const FREEFORM_API_MODULE: ApiModule<FreeformName> = freeformApiModule(null);
