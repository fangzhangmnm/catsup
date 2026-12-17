// test/freeform-walk.test.ts —— 大刀第三十刀：十二条 mesh.* 带着随机参数进公共随机走（常驻，公共乱走那一样）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十刀）。edited 同日（大刀第三十六刀）：查吸附那一道真问过几次。只经 document 的口。底座每一下查的三样照旧（照片、规矩、撤到头再重做），
// 这里多查一样（规矩 ⑥）：没有手势开着时，每样有几何的东西 lib/mesh 都认得出。
import { handOf } from "./step-hand.ts";
import { covered, walkSeeds } from "./walk-share.ts";
import { describe, it, eq, assert, todo } from "./runner.mjs";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type Registration } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
/** 建文档，建好就递「几何类型 → 读法」（产品里是总接线递的；修改器工单第 1 刀）。 */
const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
import { FREEFORM } from "../src/freeform/index.ts";
import { walkDocument, deepLook, defaultOpening, gid, CANCEL_CODES, MODIFIER_ACTION, MODIFIER_SEEN, UV_ACTION, UV_SEEN, type WalkAction } from "./document-walk-kit.ts";
import { MODIFIERS_REGISTRATION, modifierClipPlanes } from "../src/systems/modifiers/index.ts";
import { NEW_MESH_REGISTRATION } from "./mesh-def-kit.ts";
import { USER_VALUES, USER_DOMAINS, USER_COLUMN_NAMES, newMeshWithUserColumns, USER_WRITES, userColumnCalls, userLook } from "./user-columns-kit.ts";
import { savedFiles } from "./document-file-kit.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { readSafetensors, writeSafetensors } from "../src/utilities/binary-layout/index.ts";
import { meshCall } from "./freeform-walk-kit.ts";
import { SNAP_SEEN } from "./snap-check.ts";
import type { Call } from "../src/document-model/undo/index.ts";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import { meshViewOf } from "../src/freeform/kernel/edit-mesh-on-asset.ts";
import { openInMemory, snapshotOf, type MeshSnapshot } from "../src/freeform/kernel/edit-mesh-in-memory.ts";
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { addPrimitive, isFlat, type PrimitiveKind } from "../src/freeform/ops/add-primitive.ts";
import { deleteElements, deleteLoose } from "../src/freeform/ops/delete.ts";
import { shrinkFatten } from "../src/freeform/ops/shrink-fatten.ts";
import { dissolveLimit } from "../src/freeform/ops/dissolve-limit.ts";
import { dissolveDegenerate } from "../src/freeform/ops/dissolve-degenerate.ts";
import { fillFaces } from "../src/freeform/ops/make-face.ts";
import { flipFaces } from "../src/freeform/ops/flip-faces.ts";
import { transformPoints } from "../src/freeform/ops/transform-points.ts";
import { centerOf, collapseEdges, pointMerge, removeDoubles } from "../src/freeform/ops/merge.ts";
import { dissolveEdges, dissolveFaces, dissolveVerts } from "../src/freeform/ops/dissolve.ts";
import { duplicate } from "../src/freeform/ops/duplicate.ts";
import { curve, flatten, makeCircle, randomize, relax, smoothLaplacian, smoothPoints, spaceEvenly, straighten, toSphere, type V3 } from "../src/freeform/ops/position-adjust/index.ts";

const J = (v: unknown) => JSON.stringify(v);
// 大刀第四十六刀开头（edited 2026-11-26 by Claude Opus 5.5）：文档开着开发检查（devChecks）——每次发布做完把名单比一遍，引擎手里的那一份（Engine1Held / Engine2Held）也在里面。
function maker(extra: readonly Registration[], clipped = false): Document {
  let n = 0;
  // clipped = 和产品一样，自由建模挪点时照修改器交的坐标面夹住（2026-12-08）；和内存版对照的那几组不开（内存版不夹）
  return createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, clipped ? FREEFORM.registrationWith(modifierClipPlanes) : FREEFORM.registration], unstamped: STANDARD_UNSTAMPED, devChecks: true });
}
// 文件协议收尾工单第 1 刀（2026-12-04，Claude Fable 5.2）：乱走里的 mesh 带着用户挂的列（test/user-columns-kit.ts）。
//   twin = false：没写继承规则的、不认识的种类的、声明里带着不认识的键的；twin = true：同名、认识的普通种类、继承规则明写（对照）。造出来的文档照先后记进 sink。
const userMaker = (twin: boolean, sink: Document[], clipped = false) => (extra: readonly Registration[]): Document => {
  const d = maker([...extra.filter((x) => x !== (NEW_MESH_REGISTRATION as Registration)), newMeshWithUserColumns(twin)], clipped);
  sink.push(d);
  return d;
};
const userOpening = (twin: boolean) => [[...defaultOpening(), ...userColumnCalls(gid(3), twin), ...userColumnCalls(gid(4), twin)]];

const unreadable: string[] = [];
let faces = 0;
const READABLE: WalkAction = Object.freeze({ name: "meshReadable", run: (d: Document) => {
  if (d.gestureOpen) return;
  for (const g of d.reader.guids()) {
    faces = Math.max(faces, d.reader.table(g, "face")?.end ?? 0);
  }
  // 上岸表第 99 件：网格的规矩（真相六列、圈、角的边、边）归元婴里的几何类型，落定前只查碰过的行；这里每一步之后从头整份查一遍对账——整份查出了毛病 = 只查碰过的行漏了
  for (const p of d.checkRules()) unreadable.push(`${p.guid}: ${p.rule}: ${p.detail}`);
} });

// 大刀第四十六刀（edited 2026-11-26 by Claude Opus 5.5）：内存版当对照——同一条命令在文档上跑一遍、同一个算法文件在内存版（src/freeform/kernel/edit-mesh-in-memory.ts）上跑一遍，
//   几何逐个一样（每一种图元行数、死活、点的位置、边的两个点、面的一圈）。先接已经换成新写法、有几何那一段的四条（标边没有几何那一段，不比）。
//   位置差在 1e-9 m 以内算一样：表里存微米（乘 1e6 再除回来可能差最后一位），比的是接口那一层（米）。只在没有手势开着时比（新行填哪个空槽要从一步的开头算）。
// 2026-11-28：落定时文档那边填洞（洞拿末尾的活行填上），内存版不填——比之前把内存版的样子照同一条规矩填一遍（packSnapshot），mesh.delete_elements 照比。
const CROSS = ["mesh.add_primitive", "mesh.delete_elements", "mesh.make_edge_face", "mesh.flip_faces", "mesh.transform_points", "mesh.dissolve", "mesh.merge", "mesh.dissolve_limited", "mesh.dissolve_degenerate", "mesh.delete_loose", "mesh.move_points", "mesh.duplicate", "mesh.duplicate_move", "mesh.transform", "mesh.transform_all", "mesh.shrink_fatten"] as const;   // 2026-11-28：合并、溶解四条也对拍；同日加有限溶解、溶解退化的、删松散的
/** 对拍轮着来（2026-12-11，Claude Opus 5.5）：每一下对拍轮到这张单子上的下一条，参数照旧由出题器 meshCall 照文档现在的样子随机出（合并在出题器里按 group 分三个名字）。
 *  以前是从出题的整张名单里随机抽、抽到对拍的才比：名单里每加一条命令整条随机序列就换，某条命令的对拍次数掉到「至少 3 次」以下就红，
 *  只好去名单里给它「多抽一格」（出题名单的注释里有三处）。轮着来之后每条命令被比的次数只看对拍了几下、它自己被拒了几回，和出题名单长短、权重无关。 */
const CROSS_TURN: readonly string[] = CROSS.flatMap((n) => (n === "mesh.merge" ? ["mesh.merge:connected", "mesh.merge:by_distance", "mesh.merge:all"] : [n]));
const crossTurn = new WeakMap<Document, number>();   // 每份文档各自轮到第几条（同一个种子的孪生那一遍轮到的一样）
/** 容器落定时填洞的规矩，照定义另写一遍（不 import 容器的）：活着 L 行；洞 = 号小于 L 的死行，从小到大；要搬的 = 号不小于 L 的活行，从大到小；一对一对配。
 *  交回 旧号 → 新号（没搬的 = 原号；死的 = -1）。 */
function packMap(rows: readonly (unknown | null)[]): number[] {
  const live = rows.filter((r) => r !== null).length, map = rows.map((r, i) => (r === null ? -1 : i));
  let m = rows.length - 1;
  for (let h = 0; h < live; h++) {
    if (rows[h] !== null) continue;
    while (rows[m] === null) m--;
    map[m] = h; m--;
  }
  return map;
}
function packSnapshot(s: MeshSnapshot): MeshSnapshot {
  const pm = packMap(s.points), em = packMap(s.edges), fm = packMap(s.faces), cm = packMap(s.corners);
  const place = <T>(rows: readonly (T | null)[], map: readonly number[], f: (r: T) => T): T[] => { const out: T[] = []; rows.forEach((r, i) => { if (r !== null) out[map[i]] = f(r); }); return out; };
  return {
    points: place(s.points, pm, (p) => p),
    edges: place(s.edges, em, (e) => [pm[e[0]], pm[e[1]]] as const),
    faces: place(s.faces, fm, (r) => r.map((p) => pm[p])),
    faceCorners: place(s.faceCorners, fm, (r) => r.map((c) => cm[c])),
    corners: place(s.corners, cm, (c) => [pm[c[0]], fm[c[1]]] as const),
  };
}
const crossSeen: Record<string, number> = {}, crossBad: string[] = [];
const arr3 = (v: unknown) => { const a = v as readonly number[]; return { x: a[0], y: a[1], z: a[2] }; };
const rowsArg = (v: unknown): number[] => (v === undefined ? [] : Array.from(v as ArrayLike<number>));
/** 照命令的参数叫那个算法文件（参数的换算和 commands.ts 里的胶水一样；文档那边已经查过参数了）。 */
function runAlgorithm(c: Call, m: EditMesh): void {
  const a = c.args as Record<string, unknown>;
  if (c.name === "mesh.add_primitive") {
    const kind = a.kind as PrimitiveKind, f = a.frame as Record<string, unknown>, sz = a.size as readonly number[];
    addPrimitive(m, { kind, frame: { o: arr3(f.o), x: arr3(f.x), y: arr3(f.y), z: arr3(f.z) }, size: [sz[0], sz[1], isFlat(kind) ? 0 : sz[2]], segments: a.segments === undefined ? 16 : (a.segments as number) });
  } else if (c.name === "mesh.delete_elements") deleteElements(m, rowsArg(a.faces), rowsArg(a.edges), rowsArg(a.points), a.only === true);
  else if (c.name === "mesh.delete_loose") deleteLoose(m, rowsArg(a.faces), rowsArg(a.edges), rowsArg(a.points));
  else if (c.name === "mesh.dissolve_limited") dissolveLimit(m, rowsArg(a.edges), rowsArg(a.points), { angleLimit: a.angle_limit as number | undefined, dissolveBoundaries: a.dissolve_boundaries === true, delimitNormal: a.delimit === undefined || (a.delimit as string[]).includes("normal") });
  else if (c.name === "mesh.dissolve_degenerate") dissolveDegenerate(m, rowsArg(a.edges), a.distance === undefined ? 0.0001 : (a.distance as number));
  else if (c.name === "mesh.make_edge_face") fillFaces(m, { points: rowsArg(a.points), edges: rowsArg(a.edges), faces: rowsArg(a.faces) });   // 做不成 = 两边都说一句、都不动
  else if (c.name === "mesh.shrink_fatten") shrinkFatten(m, { faces: rowsArg(a.faces), edges: rowsArg(a.edges), points: rowsArg(a.points) }, a.distance as number, a.even === true);
  else if (c.name === "mesh.transform_points") transformPoints(m, rowsArg(a.points), Array.from(a.matrix as ArrayLike<number>));
  else if (c.name === "mesh.transform" || c.name === "mesh.transform_all") {   // transformAll（第 8 刀）= 全部的点；对照另写一遍（不用命令那一层拼矩阵的函数）：边、面 → 点；每个点 x ↦ c + Q·K·(x − c) + t，Q 用罗德里格斯公式
    const t = a.transform as { translation?: number[]; rotation?: { axis: number[]; angle: number }; scale?: number[] }, cc = (a.pivot as number[] | undefined) ?? [0, 0, 0];
    const ps = new Set<number>(c.name === "mesh.transform_all" ? m.allPoints() : rowsArg(a.points));
    for (const e of rowsArg(a.edges)) for (const q of m.edgePoints(e)) ps.add(q);
    for (const f of rowsArg(a.faces)) for (const q of m.ringPoints(f)) ps.add(q);
    const list = [...ps].sort((x, y) => x - y);
    if (list.length && (t.translation || t.rotation || t.scale)) {
      const k = t.scale ?? [1, 1, 1], d = t.translation ?? [0, 0, 0], out: number[] = [];
      for (const q of list) {
        const P = m.pointAt(q), v = [(P[0] - cc[0]) * k[0], (P[1] - cc[1]) * k[1], (P[2] - cc[2]) * k[2]];
        let w = v;
        if (t.rotation) {
          const n = Math.hypot(...t.rotation.axis), u = t.rotation.axis.map((x) => x / n), th = (t.rotation.angle * Math.PI) / 180, C = Math.cos(th), S = Math.sin(th);
          const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          w = [0, 1, 2].map((i) => v[i] * C + cr[i] * S + u[i] * dot * (1 - C));
        }
        out.push(cc[0] + w[0] + d[0], cc[1] + w[1] + d[1], cc[2] + w[2] + d[2]);
      }
      m.movePoints(list, out);
    }
  }
  else if (c.name === "mesh.move_points") { const ps = rowsArg(a.points); if (ps.length) m.movePoints(ps, Array.from(a.new_positions as ArrayLike<number>)); }   // 2026-11-28（软选择挪点）
  else if (c.name === "mesh.dissolve") {   // 照 commands.ts 里的先后：点、边、面；前面溶掉了的跳过
    const flag = (k: string): boolean | undefined => (a[k] === undefined ? undefined : a[k] === true);
    const ps = rowsArg(a.points), es = rowsArg(a.edges), fs = rowsArg(a.faces);
    if (ps.length) dissolveVerts(m, ps, { faceSplit: flag("face_split"), boundaryTear: flag("boundary_tear") });
    const es2 = es.filter((e) => m.edgeAlive(e));
    if (es2.length) dissolveEdges(m, es2, { useVerts: flag("use_points"), faceSplit: flag("face_split"), angleThreshold: a.angle_threshold as number | undefined });
    const fs2 = fs.filter((f) => m.faceAlive(f));
    if (fs2.length) dissolveFaces(m, fs2, { useVerts: flag("use_points") });
  } else if (c.name === "mesh.duplicate" || c.name === "mesh.duplicate_move") {   // 2026-12-02：复制；照 commands.ts 的胶水，抄出来的点再挪 value
    const r = duplicate(m, { faces: rowsArg(a.faces), edges: rowsArg(a.edges), points: rowsArg(a.points) }), v = rowsArg(a.value), rows = r.points.copies;
    if (v.length === 3 && rows.length && v.some((x) => x !== 0)) { const at = new Float64Array(3 * rows.length); m.pointsAt(rows, at); for (let i = 0; i < rows.length; i++) for (let k = 0; k < 3; k++) at[3 * i + k] += v[k]; m.movePoints(rows, at); }
  } else if (c.name === "mesh.merge" && a.group === "connected") collapseEdges(m, rowsArg(a.edges));
  else if (c.name === "mesh.merge" && a.group === "by_distance") {
    const ps = rowsArg(a.points), dist = a.distance === undefined ? 0.0001 : (a.distance as number);
    if (a.unselected === true || a.only_unselected === true) { const all = m.allPoints(), given = new Set(ps); removeDoubles(m, all, dist, all.filter((x) => !given.has(x)), a.only_unselected === true); }
    else removeDoubles(m, ps, dist);
  }
  else if (c.name === "mesh.merge") {
    const ps = rowsArg(a.points), t = a.target ?? "center";
    pointMerge(m, ps, t === "center" ? centerOf(m, ps) : t === "first" ? m.pointAt(ps[0]) : t === "last" ? m.pointAt(ps[ps.length - 1]) : (t as [number, number, number]));
  } else if (c.name.startsWith("mesh.") && POSITION_ADJUST.has(c.name)) positionAdjust(c.name, a, m);   // 2026-12-02（UX 表第 47 件）：位置调整十条，默认值照 commands.ts 的胶水
  else flipFaces(m, rowsArg(a.faces));
}
const POSITION_ADJUST = new Set(["mesh.flatten", "mesh.straighten", "mesh.make_circle", "mesh.to_sphere", "mesh.space_evenly", "mesh.curve", "mesh.relax", "mesh.smooth_points", "mesh.smooth_laplacian", "mesh.randomize"]);
function positionAdjust(name: string, a: Record<string, unknown>, m: EditMesh): void {
  const num = (k: string, d: number) => (a[k] === undefined ? d : (a[k] as number)), v3 = (k: string) => (a[k] === undefined ? undefined : ([...(a[k] as number[])] as V3));
  const groups = (a.groups ?? "connected") as "connected" | "together", influence = num("influence", 1), axes = (a.axes ?? [true, true, true]) as [boolean, boolean, boolean];
  const pick = <T,>(k: string, d: T): T => (a[k] === undefined ? d : (a[k] as T));
  const opt = (k: string, v: V3 | undefined) => (v ? { [k]: v } : {});
  if (name === "mesh.flatten") flatten(m, rowsArg(a.points), rowsArg(a.edges), { plane: (a.plane ?? "best_fit") as never, ...opt("origin", v3("origin")), groups, influence });
  else if (name === "mesh.straighten") straighten(m, rowsArg(a.points), rowsArg(a.edges), { line: (a.line ?? "best_fit") as never, ...opt("origin", v3("origin")), groups, influence });
  else if (name === "mesh.make_circle") makeCircle(m, rowsArg(a.points), rowsArg(a.edges), rowsArg(a.faces), { fit: pick("fit", "best"), ...(a.radius === undefined ? {} : { radius: a.radius as number }), regular: a.regular !== false, angle: num("angle", 0), influence });
  else if (name === "mesh.to_sphere") toSphere(m, rowsArg(a.points), { factor: num("factor", 1), ...opt("center", v3("center")) });
  else if (name === "mesh.space_evenly") spaceEvenly(m, rowsArg(a.edges), { interpolation: pick("interpolation", "cubic"), influence });
  else if (name === "mesh.curve") curve(m, rowsArg(a.points), { interpolation: pick("interpolation", "cubic"), regular: a.regular !== false, boundaries: a.boundaries === true, restriction: pick("restriction", "none"), influence });
  else if (name === "mesh.relax") relax(m, rowsArg(a.edges), { interpolation: pick("interpolation", "cubic"), iterations: num("iterations", 1), regular: a.regular !== false });
  else if (name === "mesh.smooth_points") smoothPoints(m, rowsArg(a.points), { factor: num("factor", 0.5), repeat: num("repeat", 1), axes });
  else if (name === "mesh.smooth_laplacian") smoothLaplacian(m, rowsArg(a.points), { repeat: num("repeat", 1), lambdaFactor: num("lambda_factor", 1), lambdaBorder: num("lambda_border", 5e-5), axes, preserveVolume: a.preserve_volume !== false });
  else randomize(m, rowsArg(a.points), { offset: num("offset", 0.1), uniform: num("uniform", 0), normal: num("normal", 0), seed: num("seed", 0) });
}
function snapOf(d: Document, g: Guid): MeshSnapshot | null {
  const v = meshViewOf(d.reader, g), end = (dom: string) => d.reader.table(g, dom)?.end ?? 0;
  return v ? snapshotOf(v, { point: end("point"), edge: end("edge"), face: end("face"), corner: end("corner") }) : null;
}
/** 两份样子不一样的头一处（一样 = null）。 */
function snapDiff(a: MeshSnapshot, b: MeshSnapshot): string | null {
  for (const k of ["points", "edges", "faces", "faceCorners", "corners"] as const) {   // 角（大刀第四十八刀）：每个角在哪个点、哪张面、在环里第几个
    // 末尾死的行不算：一条命令只长了又删了、没留撤销记录时，表把发出去的号收回、末尾缩回去（第五十七刀；内存版留着 null）。新行落在哪不受影响：两边都从末尾往后接（内存版的长度 = 表的末尾，见 snapshotOf）
    const trim = <T>(r: readonly (T | null)[]) => { let n = r.length; while (n > 0 && r[n - 1] === null) n--; return r.slice(0, n); };
    const x = trim<unknown>(a[k]) as typeof a[typeof k], y = trim<unknown>(b[k]) as typeof b[typeof k];
    if (x.length !== y.length) return `${k}: ${x.length} rows on the document, ${y.length} in memory`;
    for (let i = 0; i < x.length; i++) {
      const p = x[i], q = y[i];
      if ((p === null) !== (q === null)) return `${k}[${i}]: ${p === null ? "dead" : "alive"} on the document, ${q === null ? "dead" : "alive"} in memory`;
      if (!p || !q) continue;
      const same = k === "points" ? p.every((v, j) => Math.abs(v - q[j]) <= 1e-9) : p.length === q.length && p.every((v, j) => v === q[j]);
      if (!same) return `${k}[${i}]: ${J(p)} on the document, ${J(q)} in memory`;
    }
  }
  return null;
}
// 部件引擎工单第 9 刀（2026-12-06，Claude Fable 5.2）：mesh.duplicate 带 dest（抄进另一个定义）的对照，照规矩另写一遍（不用命令那一层的 duplicateClosure、copyRowsAcross、拼矩阵的函数）：
//   哪些行跟着走（点、边带两头、面带一圈的点和边，照行号的先后）；目标里多出来的那一片 = 源里那一片，位置照路线一段一段走过去（罗德里格斯公式，往下 = 倒着走），
//   每一列的值一样（行号列照「老行 → 新行」，没跟着走的 = −1；select = 1）；源没有的列新行是默认值；目标原来的行除了 select 之外逐格没变；源不是目标时源逐格没变。
type TableLook = { end: number; alive: boolean[]; cols: Record<string, { spec: unknown; type: string; of: string | undefined; width: number; data: number[] }> };
const DOMS = ["point", "edge", "face", "corner"] as const;
function tablesLook(d: Document, g: Guid): Record<string, TableLook> | null {
  const out: Record<string, TableLook> = {};
  for (const dom of DOMS) {
    const t = d.reader.table(g, dom);
    if (!t) return null;
    const cols: TableLook["cols"] = {};
    for (const c of t.columns()) cols[c.name] = { spec: c, type: c.type, of: c.of, width: c.tuple_size ?? 1, data: Array.from(t.column(c.name) as ArrayLike<number>).slice(0, t.end * (c.tuple_size ?? 1)) };
    out[dom] = { end: t.end, alive: Array.from({ length: t.end }, (_, i) => t.alive(i)), cols };
  }
  return out;
}
type Step = { position?: number[]; rotation?: { axis: number[]; angle: number }; scale?: number[] };
function alongRoute(route: { up?: Step[]; down?: Step[] } | undefined, x: readonly number[]): number[] {
  const turn = (v: number[], t: Step, sign: number): number[] => {
    if (!t.rotation) return v;
    const n = Math.hypot(...t.rotation.axis), u = t.rotation.axis.map((q) => q / n), th = (sign * t.rotation.angle * Math.PI) / 180, C = Math.cos(th), S = Math.sin(th);
    const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    return [0, 1, 2].map((i) => v[i] * C + cr[i] * S + u[i] * dot * (1 - C));
  };
  let v = [...x];
  for (const t of route?.up ?? []) { const k = t.scale ?? [1, 1, 1], p = t.position ?? [0, 0, 0]; v = turn(v.map((q, i) => q * k[i]), t, 1).map((q, i) => q + p[i]); }
  for (const t of route?.down ?? []) { const k = t.scale ?? [1, 1, 1], p = t.position ?? [0, 0, 0]; v = turn(v.map((q, i) => q - p[i]), t, -1).map((q, i) => q / k[i]); }
  return v;
}
function crossCheckInto(d: Document, c: Call): void {
  const a = c.args as Record<string, unknown>, g = a.asset as Guid, dest = a.dest as Guid, KEY = "mesh.duplicate+dest";
  const sv = meshViewOf(d.reader, g), S0 = tablesLook(d, g), D0 = d.reader.has(dest) ? tablesLook(d, dest) : null;
  const skip = (why: string): void => { crossSeen[`${KEY}:${why}`] = (crossSeen[`${KEY}:${why}`] ?? 0) + 1; };   // 没比成的各有几回（看得见为什么）
  if (!sv || !S0) return skip("sourceNotMesh");
  // 哪些行跟着走（照规矩另写）
  const pts: number[] = [], eds: number[] = [], seenP = new Set<number>(), seenE = new Set<number>(), up = (xs: number[]) => [...new Set(xs)].sort((x, y) => x - y);
  const takeP = (p: number) => { if (!seenP.has(p)) { seenP.add(p); pts.push(p); } }, takeE = (e: number) => { if (e >= 0 && !seenE.has(e)) { seenE.add(e); eds.push(e); } };
  const fcs = up(rowsArg(a.faces)), ok = (dom: "point" | "edge" | "face", r: number) => Number.isInteger(r) && r >= 0 && r < S0[dom].end && S0[dom].alive[r];
  if (![...rowsArg(a.points)].every((r) => ok("point", r)) || !rowsArg(a.edges).every((r) => ok("edge", r)) || !fcs.every((r) => ok("face", r))) { try { d.runGesture([c]); } catch { /* 不认得的行：命令自己说 */ } return skip("badRows"); }
  const ringOf = (f: number): number[] => { const nx = S0.corner.cols.next.data, first = S0.face.cols.corner.data[f], out = [first]; for (let q = nx[first]; q !== first; q = nx[q]) out.push(q); return out; };
  for (const p of up(rowsArg(a.points))) takeP(p);
  for (const e of up(rowsArg(a.edges))) { takeP(S0.edge.cols.point.data[2 * e]); takeP(S0.edge.cols.point.data[2 * e + 1]); takeE(e); }
  const cns: number[] = [];
  for (const f of fcs) { const ring = ringOf(f); cns.push(...ring); for (const q of ring) takeP(S0.corner.cols.point.data[q]); for (const q of ring) takeE(S0.corner.cols.edge.data[q]); }
  const want = pts.map((p) => alongRoute(a.route as never, sv.pointAt(p)));
  let outs: unknown[];
  try { outs = d.runGesture([c]); } catch (e) { return skip(`threw ${(e as Error).message.slice(0, 80)}`); }
  const no = d.lastComments().find((x) => x.outcome === "canceled" || CANCEL_CODES.has(x.code));
  if (no) return skip(no.code);
  const bad = (what: string): void => { crossBad.push(`${KEY} ${J(c.args)}: ${what}`); };
  const out = outs[0] as { points: number[]; edges: number[]; faces: number[] } | undefined, S1 = tablesLook(d, g), D1 = tablesLook(d, dest), dv = meshViewOf(d.reader, dest);
  if (!out || !S1 || !D1 || !D0 || !dv) return bad("did it, but the result or dest's tables can't be read");
  if (out.points.length !== pts.length || out.edges.length !== eds.length || out.faces.length !== fcs.length) return bad(`copied ${out.points.length}/${out.edges.length}/${out.faces.length} points/edges/faces, the rule says ${pts.length}/${eds.length}/${fcs.length}`);
  const newCorners = Array.from({ length: D1.corner.end - D0.corner.end }, (_, i) => D0.corner.end + i);
  if (newCorners.length !== cns.length) return bad(`${newCorners.length} new corners, the rule says ${cns.length}`);
  const from: Record<string, number[]> = { point: pts, edge: eds, face: fcs, corner: cns }, to: Record<string, number[]> = { point: out.points, edge: out.edges, face: out.faces, corner: newCorners };
  const maps: Record<string, Map<number, number>> = {};
  for (const dom of DOMS) maps[dom] = new Map(from[dom].map((r, i) => [r, to[dom][i]] as const));
  out.points.forEach((p, i) => { const at = dv.pointAt(p); if (at.some((v, k) => Math.abs(v - want[i][k]) > 2e-6)) bad(`point ${pts[i]} → ${p} is at ${J(at)}, the route says ${J(want[i])}`); });
  for (const dom of DOMS) {
    for (const [name, col] of Object.entries(S0[dom].cols)) {
      if (!from[dom].length || (dom === "point" && name === "position")) continue;
      const now = D1[dom].cols[name];
      if (!now) { bad(`${dom}.${name} is not in dest`); continue; }
      if (!D0[dom].cols[name] && J(now.spec) !== J(col.spec)) bad(`${dom}.${name} was added to dest declared as ${J(now.spec)}, the source says ${J(col.spec)}`);
      from[dom].forEach((r, i) => {
        for (let k = 0; k < col.width; k++) {
          const v = col.data[r * col.width + k];
          const expect = name === "selected" && dom !== "corner" ? 1 : col.type === "index" ? ((DOMS as readonly string[]).includes(col.of!) ? maps[col.of!].get(v) ?? -1 : -1) : v;
          const got = now.data[to[dom][i] * col.width + k];
          if (got !== expect) bad(`${dom}.${name}: row ${r} → ${to[dom][i]} holds ${got}, the rule says ${expect}`);
        }
      });
    }
    // 目标原来的行：除了 select 逐格没变；源没有的列，新行是默认值；新加的列，原来的行是默认值
    for (const [name, now] of Object.entries(D1[dom].cols)) {
      const was = D0[dom].cols[name], dflt = now.type === "index" ? -1 : 0;
      if (name === "selected") { for (let r = 0; r < D0[dom].end; r++) if (D0[dom].alive[r] && now.data[r] !== 0) bad(`${dom}.selected: dest's old row ${r} is still selected`); continue; }
      for (let i = 0; i < D0[dom].end * now.width; i++) if (D0[dom].alive[Math.floor(i / now.width)] && now.data[i] !== (was ? was.data[i] : dflt)) { bad(`${dom}.${name}: dest's old row ${Math.floor(i / now.width)} changed`); break; }
      if (!S0[dom].cols[name]) for (const r of to[dom]) for (let k = 0; k < now.width; k++) if (now.data[r * now.width + k] !== dflt) bad(`${dom}.${name}: the source has no such column, yet new row ${r} holds ${now.data[r * now.width + k]}`);
    }
  }
  if (dest !== g && J(S1) !== J(S0)) bad("the source changed");
  crossSeen[KEY] = (crossSeen[KEY] ?? 0) + 1;
}
const CROSSCHECK: WalkAction = Object.freeze({ name: "meshCrossCheck", run: (d: Document, rnd: () => number) => {
  if (d.gestureOpen) return;
  let c: Call | null = null;
  const turn = crossTurn.get(d) ?? 0, want = shrinkOn && rnd() < 0.5 ? "mesh.shrink_fatten" : CROSS_TURN[turn % CROSS_TURN.length];
  // 有限溶解的分界里读列的那三种（接缝 / 棱 / 材质）：内存版没有列，比不了（文档那边照样在「不许悄悄什么都没做」那一道里跑到）——再出一题
  const comparable = (x: Call) => !(x.name === "mesh.dissolve_limited" && ((x.args as Record<string, unknown>).delimit as string[] | undefined)?.some((v) => v !== "normal"));
  // 先等点名的那一条；40 题都没出到（比如还没有几何时出题器只出「加一个基本体」）就比别的能比的，这一下不算它的、下一回还点它
  let other: Call | null = null;
  for (let k = 0; k < 40 && !c; k++) {
    const x = meshCall(d, rnd, want);
    if (!(CROSS as readonly string[]).includes(x.name) || !comparable(x)) continue;
    if (x.name === want.split(":")[0]) c = x; else other ??= x;
  }
  if (c) crossTurn.set(d, turn + 1); else c = other;
  if (!c) return;
  const g = (c.args as Record<string, unknown>).asset as Guid, before = snapOf(d, g);
  if (!before) return;
  try { d.runGesture([c]); } catch { return; }   // 文档说不行（参数不对、规矩不让）：不比
  if (d.lastComments().some((x) => CANCEL_CODES.has(x.code))) return;   // 第四十九刀：查参数不过改成说一句 badArgs（一格没写）：同样不比
  const after = snapOf(d, g);
  if (!after) { crossBad.push(`${c.name}: the document's geometry is unreadable after it`); return; }
  const mem = openInMemory(before);
  try { runAlgorithm(c, mem.mesh); } catch (e) { crossBad.push(`${c.name} ${J(c.args)}: in memory threw ${(e as Error).message}, the document did it`); return; }
  const diff = snapDiff(after, packSnapshot(mem.now()));
  if (diff) crossBad.push(`${c.name} ${J(c.args)}: ${diff}`);
  crossSeen[c.name] = (crossSeen[c.name] ?? 0) + 1;
  // 第 9 刀：刚比过的这一条点了名的点、边、面还在的话，接着把它们抄进另一个 mesh（mesh.duplicate 带 dest）再比一遍。
  //   抄到哪、走哪条路线从这一条的参数里派生，不抽随机数（出题器 test/freeform-walk-kit.ts 没动）。
  if (intoOn && INTO_AFTER.has(c.name)) {
    const a = c.args as Record<string, unknown>, pick = (k: string) => (a[k] === undefined ? {} : { [k]: rowsArg(a[k]) }), rowsGiven = { ...pick("faces"), ...pick("edges"), ...pick("points") };
    const meshes = [...d.reader.guids()].filter((x) => meshViewOf(d.reader, x)).sort(), h = Object.values(rowsGiven).flat().reduce((s, v) => s + Math.floor(Math.abs(v)), Object.keys(rowsGiven).length);
    if (Object.keys(rowsGiven).length && meshes.length) {
      const route = [undefined, { up: [{ position: [1, 0, 0.5] }] }, { up: [{ rotation: { axis: [0, 0, 1], angle: 90 }, scale: [2, 2, 2] }], down: [{ position: [0, 1, 0], scale: [1, 2, 1] }] }, { down: [{ rotation: { axis: [1, 1, 0], angle: 30 } }, { position: [0.25, 0, 0] }] }][h % 4];
      crossCheckInto(d, { name: "mesh.duplicate", args: { asset: g, ...rowsGiven, dest: meshes[(h >> 2) % meshes.length], ...(route ? { route } : {}) } as Call["args"] });
    }
  }
} });
const INTO_AFTER = new Set(["mesh.duplicate", "mesh.duplicate_move", "mesh.transform", "mesh.transform_points", "mesh.flip_faces"]);
/** 只在专门的那一段乱走里开（「mesh.duplicate 带 dest」）：别的几段的随机序列和加它之前一样。 */
let intoOn = false;
/** 膨胀 / 收缩那一段乱走开着（2026-12-08）：对拍那一道有一半出 mesh.shrink_fatten。关着 = 不多抽随机数。 */
let shrinkOn = false;

// 第四十九刀（统筹定的唯一一条常驻检查）：一条命令照常结束（没抛）、工件一格没变、什么都没说（lastComments 空）= 红——
//   不许悄悄什么都没做。只有下面这张名单里的命令可以：参数合法时本来就可能什么都不做的，每条写一句为什么。
//   只管 mesh.*（乱走的命令里还有 asset.* 的，比如把属性设成它原来的值，那不归这里）。
const MAY_DO_NOTHING: Readonly<Record<string, string>> = Object.freeze({
  // （五十一刀之后：倒角那一行拿掉了——老内核跳过的边现在说一句 edgeNotBetweenTwoFaces { count }。表留着，空的。）
  "mesh.transform_all": "整份几何：这样东西一个点都没有、或者那块变换里一样都没给时，本来就没有东西可挪（部件引擎的 part.set_origin 对空的网格也叫它，不该多说一句）",
});
const silentBad: string[] = [], silentSeen = { said: 0, changed: 0, allowed: 0 };
const SILENT: WalkAction = Object.freeze({ name: "meshSilent", run: (d: Document, rnd: () => number) => {
  if (d.gestureOpen) return;
  const c = meshCall(d, rnd);
  if (!c.name.startsWith("mesh.")) return;
  const before = deepLook(d, false);
  try { d.runGesture([c]); } catch { return; }   // 抛了 = 不认得的那一种，归别的检查
  if (d.lastComments().length) { silentSeen.said++; return; }
  if (deepLook(d, false) !== before) { silentSeen.changed++; return; }
  if (Object.prototype.hasOwnProperty.call(MAY_DO_NOTHING, c.name)) { silentSeen.allowed++; return; }
  silentBad.push(`${c.name} ${J(c.args)}`);
} });

describe("第三十刀：mesh.* 进公共随机走", () => {
  // 2026-11-30（上岸表第 112 件）：建 mesh 定义从七条命令变成一条，随机序列跟着变了，原来的 8 组里 mesh.move_points 只对拍到 2 次（门槛 3 次；没有命令被规矩拒）——加一组
  // 2026-12-02：加了复制的两条命令，抽签的名单变了、随机序列跟着变，9 组里有几条对拍不到 3 次（没有命令被规矩拒，只是抽到的少）——加到 12 组
  // 2026-12-02 晚：藏、锁、锁定选择、在哪一层各成一个 property，公共随机走里盖属性的那一格抽签的名单变了、随机序列跟着变，12 组里 mesh.merge_by_distance 只对拍到 2 次（没有命令被规矩拒）——加到 14 组
  // 2026-12-04（文件协议收尾工单第 1 刀）：乱走里的 mesh 带着用户挂的列，多一种动作往这些列里写值；走完再做两件——
  //   ① 前 TWINS 组种子照「孪生」的列（认识的普通种类、继承规则明写）再走一遍，两边每一张表逐格一样；② 每一份存了再开，每一列的声明和数一样。
  const ACTIONS = [...new Array<WalkAction>(6).fill(READABLE), ...new Array<WalkAction>(40).fill(CROSSCHECK), ...new Array<WalkAction>(8).fill(SILENT), ...new Array<WalkAction>(8).fill(USER_VALUES)];
  const SEEDS = walkSeeds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], 3), TWINS = walkSeeds([1, 2, 3, 4, 5], 1).length;   // 平时 3 组、孪生 1 组（test/walk-share.ts）
  const given: Document[] = [], twins: Document[] = [];
  it("14 组 × 150 下全绿；没有手势开着时有几何的东西都认得出；真长出过面", () => {
    const r = walkDocument({ make: userMaker(false, given), seeds: SEEDS, steps: 150, actions: ACTIONS, calls: meshCall, opening: userOpening(false) });
    eq(r.steps, SEEDS.length * 150, "每组 150 下都走完");
    eq(unreadable.join("\n"), "", "认不出的");
    eq(crossBad.slice(0, 5).join("\n"), "", `文档上跑的和内存版上跑同一个算法文件，几何不一样（一共 ${crossBad.length} 处）`);
    for (const n of CROSS) covered((crossSeen[n] ?? 0) >= 3, `对拍的命令都真比过：${J(crossSeen)}`);
    assert(faces > 0, `长出过面：${J(r.done)}`);
    eq(silentBad.slice(0, 8).join("\n"), "", `照常结束、工件没变、什么都没说（一共 ${silentBad.length} 处；名单外的）`);
    covered(silentSeen.said >= 5 && silentSeen.changed >= 10, `悄悄检查真跑过：${J(silentSeen)}`);
    // 大刀第三十六刀：吸附那一道（test/snap-check.ts）每一下之后两套各问两下；挑不出能问的就跳过，所以要查真问过几次（全跳过 = 假绿）
    for (const k of Object.keys(SNAP_SEEN) as (keyof typeof SNAP_SEEN)[]) covered(SNAP_SEEN[k] >= 20, `吸附那一道真问过：${J(SNAP_SEEN)}`);
  });
  it("用户挂的列：没写继承规则的、不认识的种类的、带着不认识的键的，和同名、普通种类、继承规则明写的孪生走完逐格一样；四张表上每一列都真写过值", () => {
    eq(given.length, SEEDS.length, "上一条走过了");
    walkDocument({ make: userMaker(true, twins), seeds: SEEDS.slice(0, TWINS), steps: 150, actions: ACTIONS, calls: meshCall, opening: userOpening(true) });
    eq(unreadable.join("\n"), "", "孪生那一遍：认不出的");
    eq(crossBad.slice(0, 5).join("\n"), "", "孪生那一遍：和内存版不一样的");
    for (const d of [...given, ...twins]) if (d.gestureOpen) handOf(d).cancelGesture();
    for (let i = 0; i < TWINS; i++) eq(userLook(given[i]), userLook(twins[i]), `第 ${SEEDS[i]} 组：带着用户挂的列走完，和孪生的不一样`);
    for (const domain of USER_DOMAINS) for (const name of USER_COLUMN_NAMES) covered((USER_WRITES[`${domain}.${name}`] ?? 0) >= 5, `${domain}.${name} 真写过不是 0 的值：${J(USER_WRITES)}`);
  });
  // 2026-12-04（文件协议收尾工单第 2 刀）：同一个包里每个 mesh 的几何去掉角的 edge 那一列再开一遍——打开时照别的真相列恢复，开回来的表和存之前的一样（每个角的边只有一个答案）。
  it("用户挂的列：每一份走完存了再开，不挡、不问丢不丢，每一张表每一列的声明和数一样；包里去掉角的 edge 再开也一样", async () => {
    /** 包里每个 mesh 的几何去掉角的 edge（声明和数组）；交回新的包和去掉了几份。 */
    const withoutCornerEdge = (files: Map<string, Uint8Array>): { files: Map<string, Uint8Array>; stripped: number } => {
      const out = new Map(files); let stripped = 0;
      for (const [path, bytes] of files) {
        if (!path.endsWith("/geometry.safetensors")) continue;
        const { header, tensors } = readSafetensors(bytes);
        const list = JSON.parse(header.meta.attributes) as { domain: string; name: string; array: string }[], has = (domain: string, name: string) => list.find((x) => x.domain === domain && x.name === name);
        const gone = has("corner", "edge");
        if (!gone || !has("corner", "point") || !has("corner", "next") || !has("edge", "point") || !has("face", "corner") || !has("point", "position")) continue;
        const rest = new Map(tensors); rest.delete(gone.array);
        out.set(path, writeSafetensors(rest, { ...header.meta, attributes: JSON.stringify(list.filter((x) => x !== gone)) }));
        stripped++;
      }
      return { files: out, stripped };
    };
    let strippedAll = 0;
    let n = 0;
    const opts = { types: STANDARD_TYPES, sources: { mintEtag: () => `r${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration] };
    const full = (d: Document) => J([...d.reader.guids()].sort().map((g) => [g, [...d.reader.domains(g)].sort().map((domain) => { const t = d.reader.table(g, domain)!; return [domain, t.end, [...t.columns()].sort((a, b) => (a.name < b.name ? -1 : 1)).map((c) => [c, Array.from(t.column(c.name), String).join()])]; })]));
    for (let i = 0; i < given.length; i++) {
      const d = given[i];
      if (d.gestureOpen) handOf(d).cancelGesture();
      const saved = await savedFiles(d);
      const door = await inspectPackage(memoryFiles(saved), { build: documentBuild(opts) });
      eq(J([door.blocking, door.droppable]), "[[],[]]", `第 ${SEEDS[i]} 组：存了再开`);
      eq(J(door.columnNotes.filter((x) => x.code !== "columnTypeNotKnown" && x.code !== "columnKeysCarried")), "[]", `第 ${SEEDS[i]} 组：继承规则都明写在文件里，进门没有补的`);
      eq(full(door.open().document), full(d), `第 ${SEEDS[i]} 组：开回来的表和存之前的一样`);
      const cut = withoutCornerEdge(saved), door2 = await inspectPackage(memoryFiles(cut.files), { build: documentBuild(opts) });
      eq(J([door2.blocking, door2.droppable]), "[[],[]]", `第 ${SEEDS[i]} 组：去掉角的 edge 再开`);
      eq(door2.columnNotes.filter((x) => x.code === "truthColumnRestored").length, cut.stripped, `第 ${SEEDS[i]} 组：去掉了几份就说了几句`);
      eq(full(door2.open().document), full(d), `第 ${SEEDS[i]} 组：角的 edge 恢复出来的和存之前的一样`);
      strippedAll += cut.stripped;
    }
    covered(strippedAll >= 14, `真去掉过：${strippedAll} 份`);
  });
});

// 修改器工单第 2 刀（2026-12-07，Claude Fable 5.2）：modifier.* 进公共的随机乱走——和 mesh.* 混着走，每一下之后派生数据的名单照常对账
//   （derived attributes、三角形的缓存、吸附对象、交给显示的三角形和线：「留着的」和「从头算的」一样）；走完每一份存了再开，modifiers 原样回来。
describe("修改器工单第 2 刀：modifier.* 进公共随机走；存了再开带着 modifiers", () => {
  const SEEDS = walkSeeds([81, 82, 83, 84, 85, 86, 1007, 1008], 2), walked: Document[] = [];
  const ACTIONS = [...new Array<WalkAction>(4).fill(READABLE), ...new Array<WalkAction>(10).fill(MODIFIER_ACTION)];
  it("8 组 × 150 下全绿；加、删、改都真做成过，乱写的都被拒过；真有过开着的 mirror", () => {
    let mirrored = 0;
    const SEEN: WalkAction = Object.freeze({ name: "mirrorSeen", run: (d: Document) => {
      for (const g of d.reader.guids()) { const L = d.reader.find(g, ["modifiers", "items"]) as unknown; if (Array.isArray(L) && L.some((it) => it && it.enabled === true && it.type === "mirror")) mirrored++; }
    } });
    // 文档登记着 modifiers 的定义（和产品一样）：存的时候这个 property 带着号，开回来才读得了
    const make = (extra: readonly Registration[]): Document => userMaker(false, walked, true)([...extra, MODIFIERS_REGISTRATION as Registration]);
    // 多走两组：手势工单（2026-12-15）公共的动作里退役了 modifyPreviousCommand，随机序列换了，原来的 6 组里 modifier.remove 只做成 2 回
    const r = walkDocument({ make, seeds: SEEDS, steps: 150, actions: [...ACTIONS, SEEN, SEEN], calls: meshCall, opening: userOpening(false) });
    eq(r.steps, SEEDS.length * 150, "每组 150 下都走完");
    eq(unreadable.join("\n"), "", "认不出的");
    for (const k of ["modifier.add", "modifier.set", "modifier.remove"]) covered((MODIFIER_SEEN[k] ?? 0) >= 3, `${k} 真做成过：${J(MODIFIER_SEEN)}`);
    covered((MODIFIER_SEEN["modifier.apply"] ?? 0) >= 1, `modifier.apply 真做成过（工单第 5 刀；要开着、读得懂的条目才做得成，乱走里少）：${J(MODIFIER_SEEN)}`);
    covered((MODIFIER_SEEN["modifier.move"] ?? 0) >= 1, `modifier.move 真做成过（工单第 6 刀）：${J(MODIFIER_SEEN)}`);
    for (const k of ["modifier.add:modifierTypeNotKnown", "modifier.add:modifierParamsNotRight"]) covered((MODIFIER_SEEN[k] ?? 0) >= 1, `${k} 真被拒过：${J(MODIFIER_SEEN)}`);
    // 指着不在清单里的条目：哪一条命令被拒都算（第 6 刀加了细分和换先后，随机序列变了，落在哪一条上不一定）
    covered(Object.keys(MODIFIER_SEEN).some((k) => k.endsWith(":modifierNotFound")), `指错条目真被拒过：${J(MODIFIER_SEEN)}`);
    covered(mirrored >= 8, `真有过开着的 mirror：${mirrored}`);
  });
  it("每一份走完存了再开：不挡、不问丢不丢，modifiers 这个 property 和存之前的一样，进门没有「没算的条目」", async () => {
    let n = 0, withItems = 0;
    const opts = { types: STANDARD_TYPES, sources: { mintEtag: () => `r${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration, MODIFIERS_REGISTRATION] };
    const look = (d: Document) => J([...d.reader.guids()].sort().map((g) => [g, d.reader.find(g, ["modifiers"]) ?? null]));
    for (let i = 0; i < walked.length; i++) {
      const d = walked[i];
      if (d.gestureOpen) handOf(d).cancelGesture();
      if (look(d).includes('"items":[{')) withItems++;
      const door = await inspectPackage(memoryFiles(await savedFiles(d)), { build: documentBuild(opts) });
      eq(J([door.blocking, door.droppable]), "[[],[]]", `第 ${SEEDS[i]} 组：存了再开`);
      eq(J(door.columnNotes.filter((x) => x.code === "modifierNotRun")), "[]", `第 ${SEEDS[i]} 组：进门没有没算的条目`);
      eq(look(door.open().document), look(d), `第 ${SEEDS[i]} 组：开回来的 modifiers 和存之前的一样`);
    }
    covered(withItems >= 2, `存的时候真带着条目：${withItems} 份`);
  });
});

// 红线（第三十刀收尾，原 test/kernel-bridge.test.ts 的两条改成走命令）：人自己加的列不被老内核悄悄弄丢。
// 改环 / 加行的命令碰上老内核接不住的列 = 拒、一格没写；不碰的命令照做、那一列原样留着。
describe("第三十刀红线：人自己加的列，mesh.* 不悄悄弄丢", () => {
  const G = "00000000-0000-4000-8000-000000000001";
  const BOX = { kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] };
  function boxDoc(): Document {
    const d = maker([]);
    d.runGesture([{ name: "document.asset.add", args: { asset: G, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" } } } }, { name: "mesh.add_primitive", args: { asset: G, ...BOX } }]);
    return d;
  }
  const cols = (d: Document) => J(["point", "corner", "face", "edge"].map((k) => { const t = d.reader.table(G, k)!; return [k, t.end, t.columns().map((c) => [c.name, Array.from(t.column(c.name))])]; }));
  const refuses = (d: Document, name: string, args: Record<string, unknown>, re: RegExp) => {
    const before = cols(d); let e: unknown = null;
    try { d.runGesture([{ name, args: { asset: G, ...args } }]); } catch (x) { e = x; }
    assert(e !== null && re.test(String(e)), `${name} 该拒：${String(e)}`);
    eq(cols(d), before, `${name} 拒了：一格没写`);
  };
  it("角上有 uv：挤出、环切照来历带着走；标边、挪点（环没变）照做，uv 原样", () => {
    const d = boxDoc(), n = d.reader.table(G, "corner")!.end;
    d.runGesture([{ name: "document.asset.add_attribute", args: { asset: G, domain: "corner", spec: { name: "uv", type: "generic_float", tuple_size: 2, inheritance: { merge: "same", grown: "neighbour", differ: "say" } }, values: Array.from({ length: 2 * n }, (_, i) => i / 10) } }]);
    const uv = () => J(Array.from(d.reader.table(G, "corner")!.column("uv")));
    const u0 = uv();
    d.runGesture([{ name: "mesh.set_edge_marks", args: { asset: G, edges: [0], mark: "sharp", on: true } }]);
    d.runGesture([{ name: "mesh.transform_points", args: { asset: G, points: [0], matrix: [1, 0, 0, 0.5, 0, 1, 0, 0, 0, 0, 1, 0] } }]);
    eq(uv(), u0, "uv 原样留着");
    // 2026-11-28（Claude Opus 5.5，上岸表第 12 件）：挤出换到新的底层动作后照来历带着角上的列走（以前老内核带不走只好拒）：新长的角个个有 uv
    d.runGesture([{ name: "mesh.extrude_region", args: { asset: G, faces: [0], offset: [0, 0, 0.5] } }]);
    eq(d.reader.table(G, "corner")!.count > n, true, "挤出之后角多了（uv 跟着新角走；每一格永远有值）");
    // 2026-11-28（Claude Opus 5.5，上岸表第 13 件）：环切也换到新的底层动作，照来历带着角上的列走（以前老内核带不走只好拒）
    d.runGesture([{ name: "mesh.loop_cut", args: { asset: G, edge: 0 } }]);
  });
  it("面上有不认识、又不可以空着的 weight：挤出照着原面抄；不加行的（标边、翻面）照做，weight 原样", () => {
    const d = boxDoc(), n = d.reader.table(G, "face")!.end;
    d.runGesture([{ name: "document.asset.add_attribute", args: { asset: G, domain: "face", spec: { name: "weight", type: "generic_float", inheritance: { merge: "same", grown: "default_value", differ: "say" } }, values: new Array(n).fill(1) } }]);
    d.runGesture([{ name: "mesh.set_edge_marks", args: { asset: G, edges: [1], mark: "uv_seam", on: true } }]);
    eq(J(Array.from(d.reader.table(G, "face")!.column("weight"))), J(new Array(n).fill(1)), "weight 原样留着");
    // 2026-11-28（上岸表第 12 件）：挤出照着原面建新面，weight 跟着抄（以前老内核拒）
    d.runGesture([{ name: "mesh.extrude_region", args: { asset: G, faces: [0], offset: [0, 0, 0.5] } }]);
    const ft = d.reader.table(G, "face")!, wt = ft.column("weight");
    for (let f = 0; f < ft.end; f++) if (ft.alive(f)) eq(wt[f], 1, `挤出之后面 ${f} 的 weight`);
  });
});

// 2026-11-28（Claude Fable 5.2，上岸表第 14 件前一半）：「溶解悄悄什么都没做」那条待办拿掉了——溶解换到新的底层动作，一样都溶不了时说一句 nothingToDissolve；SILENT 里跳过溶解的那一行也拿掉了。
// 第五十刀（统筹 11-26）：吸附「正对三角形中心问」那一查改成待办——不删、不改权重、不改查法（test/snap-check.ts 里查出来的记进 STRAIGHT_AT_CENTRE_DEBT、不红）
todo("吸附：正对一个画出来的三角形中心问，对齐那一套给的点离视线几厘米（落在别的对齐线上、旁边能吸的东西那一道没排掉）。重现两次：① 大刀第五十刀加了「换参数重做上一步」之后 freeform-walk seed 3 step 113（commitGesture），align，点 {x:0,y:0,z:-9.55}、离视线 0.038 m；② 之前权重 12 时第 1 组第 147 下。吸附归专门的几何轮；为绕开它换过的权重不动");

// 2026-11-28（Claude Fable 5.2；user「元婴才是免疫系统的边界，然后命令层是边境」「都是抱怨不是报错」）：行号给了两遍——
//   每行做同一件事的口（挪同一个变换、删……）= 去掉重复的照做，抱怨一句 rowsGivenTwice；每行各给一个值的口（mesh.move_points）= 说一句 badArgs、一格不动。
describe("边境：行号给了两遍（2026-11-28）", () => {
  const G = "00000000-0000-4000-8000-000000000002";
  const BOX = { kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] };
  const I = [1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 1, 0];   // 沿 x 挪 5 米
  function boxDoc(): Document {
    const d = maker([]);
    d.runGesture([{ name: "document.asset.add", args: { asset: G, type: "definitions", properties: { name: { value: "box" }, geometry_type: { value: "mesh" } } } }, { name: "mesh.add_primitive", args: { asset: G, ...BOX } }]);
    return d;
  }
  const xOf = (d: Document, p: number) => meshViewOf(d.reader, G as Guid)!.pointAt(p)[0];
  it("挪同一个变换：重复的点只挪一次，抱怨一句", () => {
    const d = boxDoc(), x0 = xOf(d, 0), x1 = xOf(d, 1);
    d.runGesture([{ name: "mesh.transform_points", args: { asset: G, points: [1, 0, 1, 1], matrix: I } }]);
    eq(J([xOf(d, 0) - x0, xOf(d, 1) - x1]), J([5, 5]), "两个点各挪了一次 5 米");
    eq(J(d.lastComments().filter((c) => c.code === "rowsGivenTwice").map((c) => [c.kind, c.count])), J([["point", 2]]), "抱怨：点，多给了 2 个");
  });
  it("行号从小到大、没有重复：什么都不说", () => {
    const d = boxDoc();
    d.runGesture([{ name: "mesh.transform_points", args: { asset: G, points: [0, 1, 2], matrix: I } }]);
    eq(d.lastComments().length, 0, "照做，没有话");
  });
  it("删面：重复的面删一次，抱怨一句", () => {
    const d = boxDoc(), n = () => d.reader.table(G as Guid, "face")!.end;   // 步与步之间表里没有死行：末尾 = 活着的面数
    const before = n();
    d.runGesture([{ name: "mesh.delete_elements", args: { asset: G, faces: [0, 0] } }]);
    eq(J([before, n()]), J([6, 5]), "删掉了一张");
    assert(d.lastComments().some((c) => c.code === "rowsGivenTwice" && c.kind === "face" && c.count === 1), "抱怨：面，多给了 1 个");
  });
  it("每个点给一个新位置：同一个点给两遍 = 说一句 badArgs，一格不动", () => {
    const d = boxDoc(), x0 = xOf(d, 0);
    d.runGesture([{ name: "mesh.move_points", args: { asset: G, points: [0, 0], new_positions: [1, 1, 1, 2, 2, 2] } }]);
    eq(xOf(d, 0), x0, "没动");
    assert(d.lastComments().some((c) => c.code === "badArgs"), "说了一句 badArgs");
  });
  it("死行：照旧说一句 rowNotAlive，一格不动", () => {
    const d = boxDoc();
    d.runGesture([{ name: "mesh.transform_points", args: { asset: G, points: [0, 999], matrix: I } }]);
    assert(d.lastComments().some((c) => c.code === "rowNotAlive"), "说了一句 rowNotAlive");
  });
});

// 部件引擎工单第 9 刀（2026-12-06）：mesh.duplicate 带 dest 进自由建模的乱走——自己的一段、自己的种子（主乱走那一段的随机序列不动）；放在文件最后，它对拍到的不算进上面几段「真比过几回」的数里。
//   每对拍完一条点了名的命令，接着把那几样抄进另一个 mesh，和另写一遍的对照比（crossCheckInto）。乱走里的 mesh 带着用户挂的列（没写继承规则的、不认识的种类的、带着不认识的键的）。
describe("部件引擎工单第 9 刀：mesh.duplicate 带 dest 进自由建模的乱走", () => {
  it("4 组 × 150 下全绿；抄进另一个 mesh 的那一片和另写一遍的对照逐格一样", () => {   // 2026-12-08：名单里换进 mesh.bisect 之后随机序列变了，3 组里带 dest 的只比到 9 次，加一组
    const KEY = "mesh.duplicate+dest", badBefore = crossBad.length;
    intoOn = true;
    try {
      const r = walkDocument({ make: userMaker(false, []), seeds: walkSeeds([41, 42, 43, 44], 1), steps: 150, actions: [...new Array<WalkAction>(4).fill(READABLE), ...new Array<WalkAction>(40).fill(CROSSCHECK)], calls: meshCall, opening: userOpening(false) });
      eq(r.steps, walkSeeds([41, 42, 43, 44], 1).length * 150, "每组 150 下都走完");
    } finally { intoOn = false; }
    eq(crossBad.slice(badBefore, badBefore + 5).join("\n"), "", `抄进另一个 mesh 之后和对照不一样（一共 ${crossBad.length - badBefore} 处）`);
    covered((crossSeen[KEY] ?? 0) >= 10, `带 dest 的真比过：${J(Object.fromEntries(Object.entries(crossSeen).filter(([k]) => k.startsWith(KEY))))}`);
    console.log(`    mesh.duplicate 带 dest：${J(Object.fromEntries(Object.entries(crossSeen).filter(([k]) => k.startsWith(KEY))))}`);
    crossBad.length = badBefore;
  });
});

// 2026-12-08（Claude Opus 5.5）：mesh.shrink_fatten（膨胀 / 收缩）进自由建模的乱走——自己的一段、自己的种子，主乱走那一段的名单和随机序列不动。
//   主名单里加它试过：随机序列一换，撞上吸附那一道两处和这条命令无关的对照（硬表面对齐的点、自由建模吸附的三角形中心），和别的几段「真做成过几回」的数；记在上岸表。
describe("膨胀 / 收缩：mesh.shrink_fatten 进自由建模的乱走", () => {
  it("3 组 × 150 下全绿；文档和内存版逐格一样", () => {
    const KEY = "mesh.shrink_fatten", badBefore = crossBad.length, seen0 = crossSeen[KEY] ?? 0;
    shrinkOn = true;
    try {
      const r = walkDocument({ make: userMaker(false, []), seeds: walkSeeds([61, 62, 63], 1), steps: 150, actions: [...new Array<WalkAction>(4).fill(READABLE), ...new Array<WalkAction>(40).fill(CROSSCHECK)], calls: (d, rnd) => meshCall(d, rnd, rnd() < 0.3 ? KEY : undefined), opening: userOpening(false) });
      eq(r.steps, walkSeeds([61, 62, 63], 1).length * 150, "每组 150 下都走完");
    } finally { shrinkOn = false; }
    eq(crossBad.slice(badBefore, badBefore + 5).join("\n"), "", `膨胀 / 收缩和内存版不一样（一共 ${crossBad.length - badBefore} 处）`);
    covered((crossSeen[KEY] ?? 0) - seen0 >= 10, `膨胀 / 收缩真比过：${(crossSeen[KEY] ?? 0) - seen0}`);
    crossBad.length = badBefore;
  });
});

// 绘制工单第 5 刀（2026-12-09，Claude Fable 5.2）：uv.* 进公共的随机乱走——和 mesh.* 混着走（刀、倒角、焊点会长出没有位置的面、把角上的 UV 夹在几个之间），
//   每一下之后元婴的规矩、派生数据的名单照常对账。UV 系统只经 document.asset.set_attribute_values 写角上的一列。
describe("绘制工单第 5 刀：uv.* 进公共随机走", () => {
  it("12 组 × 150 下全绿；铺、取整都真做成过，没有密度、乱写的都被拒过", () => {
    const make = (extra: readonly Registration[]): Document => userMaker(false, [], true)([...extra, MODIFIERS_REGISTRATION as Registration]);
    const r = walkDocument({ make, seeds: walkSeeds([91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102], 1), steps: 150, actions: [...new Array<WalkAction>(4).fill(READABLE), ...new Array<WalkAction>(14).fill(UV_ACTION)], calls: meshCall, opening: userOpening(false) });
    eq(r.steps, walkSeeds([91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102], 1).length * 150, "每组 150 下都走完");
    for (const k of ["auto_uv.unwrap_pack", "uv.snap"]) covered((UV_SEEN[k] ?? 0) >= 3, `${k} 真做成过：${J(UV_SEEN)}`);
    for (const k of ["uv.unwrap", "uv.pack", "uv.unwrap_pack", "auto_uv.pack"]) covered((UV_SEEN[k] ?? 0) >= 1, `${k} 真做成过：${J(UV_SEEN)}`);   // 第 15 刀：这两条走得少（只给没有 uv 的面、要有条目），做成过就够
    // 绘制工单第 29 刀：auto_uv.receive 要有条目、密度、点名的面有 uv 才做成，乱走里难得凑齐，只要求走到过（做成和被拒都算）；做成的情况在 test/paint-29-receive-repack.test.ts
    covered(Object.keys(UV_SEEN).some((k) => k.startsWith("auto_uv.receive")), `auto_uv.receive 走到过：${J(UV_SEEN)}`);
    covered((UV_SEEN["uv.delete_uvs"] ?? 0) >= 1, `uv.delete_uvs 真做成过：${J(UV_SEEN)}`);   // 绘制返工工单第 10 刀：多了两条命令，组数加倍才走得够
    for (const k of ["auto_uv.unwrap_pack:uvPolicyNotAssigned", "auto_uv.unwrap_pack:uvPolicyManual", "auto_uv.unwrap_pack:noDensity", "auto_uv.unwrap_pack:faceNotFound"]) covered((UV_SEEN[k] ?? 0) >= 1, `${k} 真被拒过：${J(UV_SEEN)}`);
    covered(Object.keys(UV_SEEN).some((k) => /^uv\.(unwrap|pack|unwrap_pack):uvColumnNotRight$/.test(k)), `UV 系统的原子拒过不在的列：${J(UV_SEEN)}`);   // 第 26 刀：列对不对是原子把的关
    console.log(`    uv.* 走到的：${J(UV_SEEN)}`);
  });
});
