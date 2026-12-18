// test/freeform-atoms.test.ts —— 大刀第四十刀：新内核的三条检查，挂在公共随机走上（常驻，公共乱走那一样）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十刀）。
//   ① 每个原子做完（一条命令里一个一个地查，不是等命令做完碰巧查到）：lib/mesh 认得出；行号列指的都是活的行（删掉的行没人指着）；
//      原子自己记的「现在的样子」= 从表现算的邻接。原子拒了（前提不满足）= 表一格没动。
//      上岸表第 113 件（2026-11-30，Claude Opus 5.5）：原子不再查死行（死行不在约定里，读不查）、不再查改完之后的拓扑（归每条命令之后的规矩）。
//      所以乱走不喂死行；喂坏拓扑的（一圈经过同一个点两次、自己连自己）原子照做，接着确认 mesh 规矩拒得掉，这一步不再往下做、交给每条命令之后的门拒。
//      原子当场拒的只剩「给了两遍」「个数不对」「这个操作做不成」。
//   ② 现算的邻接两头对得上：面 ↔ 点对、面 ↔ 点、角 ↔ 点、边 ↔ 点对、边 ↔ 点。
//   ③ 翻两次 = 一模一样，角上的列也一样（角不换行，角上的列跟着点走）。
// 原子经一条只在这里登记的测试命令 atomtest.step 跑（产品里没有这条命令；一下 2–6 个原子）；随机挑的原子和公共乱走的 mesh.* 命令、底层命令掺着走。
//   第四十一刀（底座补齐）开头加一道：④ mesh.add_primitive 造出来的封闭形状每张面朝外 = 有向边两两相反（封闭、朝向一致）+ 有向体积是正的（转过的坐标架上算；方块再和包围盒的体积对一次）。
import { WALK_FULL, covered, walkSeeds } from "./walk-share.ts";
import type { Json } from "../src/document-model/undo/index.ts";
import { fileOf, inspectDocument, savedFiles } from "./document-file-kit.ts";
import { describe, it, eq, assert, todo } from "./runner.mjs";
import { createDocument as createBareDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document, type Registration } from "../src/document-model/document/index.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
/** 建文档，建好就递「几何类型 → 读法」（产品里是总接线递的；修改器工单第 1 刀）。 */
const createDocument: typeof createBareDocument = (opts, contents) => withGeometryReadings(createBareDocument(opts, contents));
import { memoryFiles } from "../src/catsup-file/index.ts";
import type { AssetReader, Guid } from "../src/document-model/asset-workpiece/index.ts";
import type { Call } from "../src/document-model/undo/index.ts";
import { meshTablesOf, readMesh } from "../lib/mesh/index.ts";
import { MESH_GEOMETRY_TYPE } from "../src/document-model/geometry-type/index.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";
import { adjacencyOf, type Adjacency } from "./freeform-adjacency-oracle.ts";
import { openEditMesh, ATOMS, meshViewOf, type MeshGlue } from "../src/freeform/kernel/edit-mesh-on-asset.ts";   // 大刀第四十六刀：原 kernel/atoms.ts 改名、照接口收窄（写值挪到胶水的口）
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { walkDocument, runAny, withWalkModules, type WalkAction } from "./document-walk-kit.ts";
import { defineCommand, type ApiModule } from "../src/systems/api/index.ts";
import { version } from "../src/backward-compatibility/index.ts";
import { meshCall } from "./freeform-walk-kit.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import { MESH_BUILTIN_COLUMNS as MESH_COLUMNS } from "../src/document-model/geometry-type/index.ts";
import type { ColumnSpec } from "../src/document-model/undo/index.ts";
/** 测试自己加的一列（用户以后自己加的那一类）：声明照「一样才留」。 */
const ATOMTEST_MARK: ColumnSpec = { name: "atomtest_mark", type: "bool", inheritance: { merge: "same", grown: "default_value", differ: "say", interpolation: "nearest" } };

const J = (v: unknown) => JSON.stringify(v);
const GEO = ["point", "corner", "face", "edge"] as const;
const sorted = (xs: readonly number[]) => [...xs].sort((a, b) => a - b);
const mulberry = seededRandom;   // 随机数只有一个来源（src/utilities/exact-math/random.ts）
const liveRows = (r: AssetReader, g: Guid, d: string): number[] => { const t = r.table(g, d), out: number[] = []; if (t) for (let i = 0; i < t.end; i++) if (t.alive(i)) out.push(i); return out; };
/** 表的全部内容（含 has），比「一格没动」「翻两次一样」用。 */
const snap = (r: AssetReader, g: Guid) => J(GEO.map((d) => { const t = r.table(g, d); return t ? [d, t.end, Array.from({ length: t.end }, (_, i) => t.alive(i) ? 1 : 0), t.columns().map((c) => [c.name, Array.from(t.column(c.name))])] : [d]; }));

/** 行号列指的都是活的行（照 has 一行一个）。交回不对的地方。 */
function indexProblems(r: AssetReader, g: Guid): string[] {
  const out: string[] = [];
  for (const d of GEO) {
    const t = r.table(g, d); if (!t) continue;
    for (const c of t.columns()) {
      if (c.type !== "index" || !c.of) continue;
      const to = r.table(g, c.of), col = t.column(c.name), w = c.tuple_size ?? 1;
      for (let i = 0; i < t.end; i++) {
        if (!t.alive(i)) continue;
        for (let k = 0; k < w; k++) { const v = col[i * w + k]; if (v !== -1 && (!to || !to.alive(v))) out.push(`${d}.${c.name}[${i}] = ${v}: not a live ${c.of}`); }
      }
    }
  }
  return out;
}

/** ① 原子的账 = 现算的邻接。 */
function overlayProblems(r: AssetReader, g: Guid, A: EditMesh): string[] {
  const out: string[] = [];
  const f0 = adjacencyOf(r, g);
  if (f0.kind !== "ok") return [`adjacency: ${f0.detail}`];
  const F = f0.adj, same = (what: string, a: readonly number[], b: readonly number[]) => { if (J(a) !== J(b)) out.push(`${what}: atoms ${J(a)} vs fresh ${J(b)}`); };
  for (const d of ["point", "edge", "face"] as const) {
    const t = r.table(g, d), n = (t?.end ?? 0) + 2;
    for (let x = -1; x < n; x++) {
      const mine = d === "point" ? A.pointAlive(x) : d === "edge" ? A.edgeAlive(x) : A.faceAlive(x);
      if (mine !== (!!t && x >= 0 && x < t.end && t.alive(x))) out.push(`${d} ${x} alive: atoms ${mine}`);
    }
  }
  const pairs: [number, number][] = [];
  for (const f of liveRows(r, g, "face")) { const p = F.ringPoints(f); same(`face ${f} ring`, A.ringPoints(f), p); p.forEach((a, i) => pairs.push([a, p[(i + 1) % p.length]])); }
  for (const e of liveRows(r, g, "edge")) { if (r.table(g, "edge")!.column("point")[2 * e] === -1) continue; const ep = F.edgePoints(e); same(`edge ${e} points`, [...A.edgePoints(e)], [...ep]); pairs.push([ep[0], ep[1]]); }
  for (const [a, b] of pairs) { same(`faces on ${a}-${b}`, sorted(A.facesOnPair(a, b)), [...F.facesOfPair(a, b)]); same(`edges of ${a}-${b}`, sorted(A.edgeRowsOfPair(a, b)), [...F.edgeRows(a, b)]); }
  for (const p of liveRows(r, g, "point")) {
    same(`faces at ${p}`, sorted(A.facesOfPoint(p)), [...F.facesOfPoint(p)]);
    same(`edges at ${p}`, sorted(A.edgesOfPoint(p)), [...F.edgesOfPoint(p)]);
    if (A.pointUsed(p) !== (F.facesOfPoint(p).length > 0 || F.edgesOfPoint(p).length > 0)) out.push(`point ${p} used: atoms ${A.pointUsed(p)}`);
    const pos = r.table(g, "point")!.column("position"), at = A.pointAt(p);   // 表里存微米，pointAt 交米
    if ([0, 1, 2].some((k) => at[k] !== pos[3 * p + k] / 1e6)) out.push(`point ${p} at: atoms ${J(at)} vs table ${J([0, 1, 2].map((k) => pos[3 * p + k]))} µm`);
  }
  return out;
}

/** ② 现算的邻接两头对得上。 */
function bothWays(r: AssetReader, g: Guid, F: Adjacency): string[] {
  const out: string[] = [], bad = (s: string) => out.push(s);
  const consecutive = (ring: readonly number[], a: number, b: number) => ring.some((p, i) => { const q = ring[(i + 1) % ring.length]; return (p === a && q === b) || (p === b && q === a); });
  const faces = liveRows(r, g, "face"), points = liveRows(r, g, "point");
  for (const f of faces) {
    const ring = F.ringPoints(f), cs = F.ring(f);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if (!F.facesOfPair(a, b).includes(f)) bad(`face ${f} goes ${a}-${b} but facesOfPair misses it`);
      for (const h of F.facesOfPair(a, b)) if (!consecutive(F.ringPoints(h), a, b)) bad(`facesOfPair ${a}-${b} has ${h}, whose ring does not go ${a}-${b}`);
      if (!F.facesOfPoint(a).includes(f)) bad(`face ${f} uses ${a} but facesOfPoint misses it`);
    });
    for (const c of cs) if (!F.cornersOfPoint(F.cornerPoint[c]).includes(c)) bad(`corner ${c} of face ${f} missing from cornersOfPoint`);
  }
  for (const p of points) {
    for (const f of F.facesOfPoint(p)) if (!F.ringPoints(f).includes(p)) bad(`facesOfPoint ${p} has ${f}, whose ring has no ${p}`);
    for (const c of F.cornersOfPoint(p)) if (F.cornerPoint[c] !== p) bad(`cornersOfPoint ${p} has ${c}, which is at ${F.cornerPoint[c]}`);
    for (const e of F.edgesOfPoint(p)) if (!F.edgePoints(e).includes(p)) bad(`edgesOfPoint ${p} has ${e}, which is ${J(F.edgePoints(e))}`);
  }
  const et = r.table(g, "edge");
  for (const e of liveRows(r, g, "edge")) {
    if (et!.column("point")[2 * e] === -1) continue;
    const [a, b] = F.edgePoints(e);
    if (!F.edgeRows(a, b).includes(e)) bad(`edge ${e} (${a}-${b}) missing from edgeRows`);
    for (const x of F.edgeRows(a, b)) { const q = F.edgePoints(x); if (!((q[0] === a && q[1] === b) || (q[0] === b && q[1] === a))) bad(`edgeRows ${a}-${b} has ${x} = ${J(q)}`); }
    for (const p of [a, b]) if (!F.edgesOfPoint(p).includes(e)) bad(`edge ${e} missing from edgesOfPoint ${p}`);
    if (J(F.facesOfEdge(e)) !== J(F.facesOfPair(a, b))) bad(`facesOfEdge ${e} ≠ facesOfPair ${a}-${b}`);
  }
  return out;
}

// ---- 测试命令：一步随机做 2–6 个原子，每个之后查 ① ②
const bothProblems: string[] = [];
let bothFaces = 0;
const atomProblems: string[] = [];
const atomSeen: Record<string, number> = {}, atomRefused: Record<string, number> = {}, ruleCaught: Record<string, number> = {};
/** 交回 true = 这个原子留下了规矩不认的样子（照约定该由每条命令之后的门拒），这一步别再往下做。 */
function randomAtom(w: AssetReader, g: Guid, A: EditMesh, glue: MeshGlue, rnd: () => number): boolean {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const lv = (d: "point" | "edge" | "face") => liveRows(w, g, d).filter((x) => (d === "point" ? A.pointAlive(x) : d === "edge" ? A.edgeAlive(x) : A.faceAlive(x)));
  const some = (xs: number[], k: number) => { const out = new Set<number>(); for (let i = 0; i < k && xs.length; i++) out.add(pick(xs)); return [...out]; };
  const wild = rnd() < 0.2, pts = lv("point"), es = lv("edge"), fs = lv("face");
  const v3 = () => [(rnd() - 0.5) * 4, (rnd() - 0.5) * 4, (rnd() - 0.5) * 4];
  let name = pts.length < 6 ? "addPoints" : fs.length < 10 && rnd() < 0.5 ? "buildFaces" : pick(["addPoints", "movePoints", "buildFaces", "buildFaces", "addEdges", "deleteFaces", "deleteEdges", "deleteEdges", "deleteEdges", "deletePoints", "flipFaces", "flipFaces", "separateEdges", "separatePoints", "separateCorners", "copyEdges", "splicePoints", "writeValues", "copyPoints", "dropUnused", "splitEdges", "splitFaces", "joinFaces", "joinEdges", "weldPoints"]);   // 第六十一刀甲：拷贝点、换圈、清没用的；乙：五个现成动作
  const run = (): void => {
    switch (name) {
      case "addPoints": { const n = 1 + Math.floor(rnd() * 5); A.addPoints(wild ? [1, 2] : Array.from({ length: n }, v3).flat()); return; }
      case "movePoints": { const ps = some(pts, 3); A.movePoints(wild ? [...ps, ps[0]] : ps, ps.flatMap(v3)); return; }
      case "buildFaces": {
        const rings = Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => some(pts, 3 + Math.floor(rnd() * 3)));
        if (wild) rings[0] = [pts[0], pts[1], pts[0]];   // 经过同一个点两次：原子照做，mesh 规矩拒
        const how = rings.map(() => (fs.length && rnd() < 0.4 ? (rnd() < 0.5 ? { from: pick(fs) } : { near: pick(fs) }) : undefined));   // 照着 / 挨着 / 凭空
        A.buildFaces(rings, how); return;
      }
      case "copyPoints": { const ps = some(pts, 1 + Math.floor(rnd() * 3)); A.copyPoints(wild ? [...ps, ps[0]] : ps); return; }
      case "separateEdges": {   // 第 65 刀：拆一条边上的一个角 → 接着拆两头的点；两头还分不开（一对点还两行）= 把挂在新边上的那张面和新边删掉，命令返回时不留两行边
        const cs = fs.flatMap((f) => A.ringCorners(f)), ok = cs.filter((c) => A.cornersAcross(c).length > 0);
        if (!cs.length) return;
        const c = wild || !ok.length ? pick(cs) : pick(ok), e = A.cornerEdge(c), [ne] = A.separateEdges([{ edge: e, corner: c }]);
        const [a, b] = A.edgePoints(ne);
        A.separatePoints([a, b]);
        const [x, y] = A.edgePoints(e), [u, v] = A.edgePoints(ne);
        if ((x === u && y === v) || (x === v && y === u)) { A.deleteFaces([A.cornerFace(c)]); A.deleteEdges([ne]); }
        return;
      }
      case "separateCorners": { const cs = fs.flatMap((f) => A.ringCorners(f)), one = some(cs, 1); A.separateCorners(wild ? [...one, ...one] : some(cs, 2)); return; }   // 2026-11-28 插入样板加的拆角
      case "copyEdges": { if (!es.length) return; const e = pick(es); const [ne] = A.copyEdges(wild ? [e, e] : [e]); A.deleteEdges([ne]); return; }   // 2026-11-28：拷一行重边，命令返回前删掉，不留两行
      case "splicePoints": {   // 2026-11-28：并两个不共边、不共面的点（Blender 断言不共面）；wild = 自己并自己
        const a = pick(pts), nb = (p: number) => A.edgesOfPoint(p).map((e) => { const [x, y] = A.edgePoints(e); return x === p ? y : x; });
        const na = nb(a), ok = pts.filter((q) => q !== a && !na.includes(q) && !nb(q).some((x) => na.includes(x)) && !A.facesOfPoint(q).some((f) => A.facesOfPoint(a).includes(f)));
        A.splicePoints([{ from: a, into: wild || !ok.length ? a : pick(ok) }]); return;
      }
      case "separatePoints": { const one = some(pts, 1); A.separatePoints(wild ? [...one, ...one] : some(pts, 2)); return; }
      case "dropUnused": A.dropUnused(some(pts, 3), some(es, 3)); return;
      case "splitEdges": { const cut = some(es, 2); A.splitEdges(wild && cut.length ? [{ edge: cut[0], t: 0.3 }, { edge: cut[0], t: 0.6 }] : cut.map((edge) => ({ edge, t: 0.1 + 0.8 * rnd() }))); return; }
      case "splitFaces": {
        if (!fs.length) return;
        const f = pick(fs), r = A.ringPoints(f), i = Math.floor(rnd() * r.length), j = wild ? i : (i + 1 + Math.floor(rnd() * (r.length - 1))) % r.length;
        A.splitFaces([{ face: f, a: r[i], b: r[j], inner: rnd() < 0.5 ? v3() : [] }]); return;
      }
      case "joinFaces": { const ok = es.filter((e) => A.whyNotJoinFaces(e) === ""); A.joinFaces(wild || !ok.length ? some(es, 1) : some(ok, 1)); return; }
      case "joinEdges": { const ok = pts.filter((p) => A.whyNotJoinEdges(p) === ""); A.joinEdges(wild || !ok.length ? some(pts, 1) : some(ok, 1)); return; }
      case "weldPoints": {
        const ps = some(pts, 2 + Math.floor(rnd() * 2));
        A.weldPoints([{ points: wild ? [...ps, ps[0]] : ps, to: rnd() < 0.5 ? "first" : { weights: ps.map(() => rnd() + 0.1) } }]); return;
      }
      case "addEdges": { A.addEdges(Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => { const a = pick(pts), others = pts.filter((q) => q !== a); return [a, wild ? a : pick(others)] as const; })); return; }
      case "deleteFaces": A.deleteFaces(some(fs, 2)); return;
      // 删边、删点往上连带（2026-11-28 照 Blender，设计 ai-docs/20261127-freeform-modeling/20261128-delete-like-blender-design.md）：活着的一定删成（第 113 件之后不喂死行，就没有拒的）
      case "deleteEdges": A.deleteEdges(some(es, 2)); return;
      case "deletePoints": A.deletePoints(some(pts, 2)); return;
      case "flipFaces": { const one = some(fs, 1); A.flipFaces(wild ? [...one, ...one] : some(fs, 3)); return; }
      default: { const rows = some(es, 2); glue.columns.write("edge", pick([MESH_COLUMNS.sharp_edge, MESH_COLUMNS.uv_seam, ATOMTEST_MARK]), rows, rows.map(() => (rnd() < 0.5 ? 1 : 0))); }
    }
  };
  const before = snap(w, g);
  try { run(); atomSeen[name] = (atomSeen[name] ?? 0) + 1; }
  catch (e) {
    atomRefused[name] = (atomRefused[name] ?? 0) + 1;
    if (!/^Error: atoms\./.test(String(e))) atomProblems.push(`${name} threw something that is not an atom refusal: ${String(e)}`);
    if (snap(w, g) !== before) atomProblems.push(`${name} refused (${String(e)}) but wrote`);
    return false;
  }
  // 喂了坏拓扑的：mesh 规矩要拒得掉（每条命令之后的门照这个拒），这一步不再往下做
  if (wild && (name === "buildFaces" || name === "addEdges")) {
    const why = MESH_GEOMETRY_TYPE.check!(w, g, null);
    if (why === null) atomProblems.push(`${name} was given a broken shape, and the mesh rule did not refuse it`);
    else { ruleCaught[name] = (ruleCaught[name] ?? 0) + 1; return true; }
  }
  const idx = indexProblems(w, g), ov = overlayProblems(w, g, A), fresh = adjacencyOf(w, g), bw = fresh.kind === "ok" ? bothWays(w, g, fresh.adj) : [];
  if (idx.length || ov.length) atomProblems.push(`after ${name}: ${[...idx, ...ov].slice(0, 4).join(" | ")}`);
  if (bw.length) bothProblems.push(`after ${name}: ${bw.slice(0, 3).join(" | ")}`);
  bothFaces += liveRows(w, g, "face").length;
  return false;
}
// 元婴返工工单第 6 刀（2026-12-18）：写的底座只在开着的命令里开得出来（openEditMesh 收 MeshTables）：测试的这一条是系统层的命令，经 APIRegistry 叫（乱走里照名字分路，document-walk-kit 的 withWalkModules）。
const ATOM_TEST: ApiModule = Object.freeze({
  prefix: "atomtest", version: version(1, 0, 0), layer: "system",
  commands: [defineCommand({
    name: "atomtest.step", doc: "Test only: runs 2 to 6 random atoms and checks after each one.",
    params: { guid: { schema: { kind: "guid" }, doc: "geometry" }, seed: { schema: { kind: "number" }, doc: "random seed" } },
    run(ctx, a) {
      const g = a.guid as Guid, rnd = mulberry(a.seed);
      if (!ctx.reader.has(g)) throw new Error(`atomtest: ${g} is not here`);
      return ctx.openCommand([g], (tables) => {
        const o = openEditMesh({ reader: ctx.reader, tables }, g);
        if (o.kind !== "ok") throw new Error(`atomtest: unreadable ${o.detail}`);
        const n = 2 + Math.floor(rnd() * 5);
        for (let i = 0; i < n; i++) if (randomAtom(ctx.reader, g, o.mesh, o.glue, rnd)) break;
        return {};
      });
    },
  })],
});

function maker(extra: readonly Registration[]): Document {
  let n = 0;
  return withWalkModules(createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra], unstamped: STANDARD_UNSTAMPED }), [ATOM_TEST]);
}
const geometries = (d: Document): Guid[] => [...d.reader.guids()].filter((g) => !!d.reader.table(g, "point")).sort() as Guid[];
function calls(d: Document, rnd: () => number): Call {
  if (rnd() < 0.3) return meshCall(d, rnd);
  const gs = [...d.reader.guids()].sort() as Guid[];
  if (!gs.length) return meshCall(d, rnd);
  const withGeo = geometries(d), g = withGeo.length && rnd() < 0.8 ? withGeo[Math.floor(rnd() * withGeo.length)] : gs[Math.floor(rnd() * gs.length)];
  return { name: "atomtest.step", args: { guid: g, seed: Math.floor(rnd() * 2 ** 31) } as never };
}

// ② 每个原子做完（上面）和每一下之后（没有手势开着）
const BOTH: WalkAction = Object.freeze({ name: "adjacencyBothWays", run: (d: Document) => {
  if (d.gestureOpen) return;
  for (const g of geometries(d)) {
    const r = adjacencyOf(d.reader, g);
    if (r.kind !== "ok") continue;
    const ps = bothWays(d.reader, g, r.adj);
    if (ps.length) bothProblems.push(`${g}: ${ps.slice(0, 3).join(" | ")}`);
    bothFaces += liveRows(d.reader, g, "face").length;
  }
} });
// ③ 给角加一列各不相同的数（同一个手势里）→ 翻两次 → 和翻之前一样（那一列也一样）→ 撤掉这一步
const flipProblems: string[] = [];
let flipped = 0;
const FLIP_TWICE: WalkAction = Object.freeze({ name: "flipTwice", run: (d: Document, rnd: () => number) => {
  if (d.gestureOpen) return;
  const gs = geometries(d).filter((g) => liveRows(d.reader, g, "face").length);
  if (!gs.length) return;
  const g = gs[Math.floor(rnd() * gs.length)], fs = liveRows(d.reader, g, "face"), pickF = [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => fs[Math.floor(rnd() * fs.length)]))];
  const n = d.reader.table(g, "corner")!.end, flip: Call = { name: "mesh.flip_faces", args: { asset: g, faces: pickF } as never };
  d.runGesture([{ name: "document.asset.add_attribute", args: { asset: g, domain: "corner", spec: { name: "flipcheck", type: "generic_float", tuple_size: 2, inheritance: { merge: "same", grown: "neighbour", differ: "say" } }, values: Array.from({ length: 2 * n }, (_, i) => i + 0.5) } }]);
  const before = snap(d.reader, g);
  try { runAny(d, [flip]); runAny(d, [flip]); } catch (e) { flipProblems.push(`${g} ${J(pickF)}: flip threw ${String(e)}`); }
  if (snap(d.reader, g) !== before) flipProblems.push(`${g} ${J(pickF)}: flip twice is not the same`);
  else flipped++;
  while (d.canUndo() && d.reader.table(g, "corner")?.columns().some((c) => c.name === "flipcheck")) d.undo();
} });

describe("第四十刀：新内核的原子、现算的邻接、翻两次（挂在公共随机走上）", () => {
  it("8 组 × 200 下：每个原子做完都对；邻接两头对得上；翻两次一样；原子真都做过、真都拒过", () => {
    const r = walkDocument({ make: maker, seeds: walkSeeds([11, 12, 13, 14, 15, 16, 17, 18], 3), steps: 200, actions: [BOTH, BOTH, ...new Array<WalkAction>(8).fill(FLIP_TWICE)], calls });
    eq(r.steps, walkSeeds([11, 12, 13, 14, 15, 16, 17, 18], 3).length * 200, "每组 200 下都走完");
    eq(atomProblems.slice(0, 5).join("\n"), "", "① 原子");
    eq(bothProblems.slice(0, 5).join("\n"), "", "② 邻接两头");
    eq(flipProblems.slice(0, 5).join("\n"), "", "③ 翻两次");
    // 「真走到过」的门槛只要求至少 1 次（统筹 11-26）：以前的 10 / 3 / 1000 / 20 是凑的数，随机序列一变就红，查的不是对错
    // 第 113 件之后喂坏拓扑的那一步会提前停下，随机序列变了，哪个原子这几组里没做成看运气（覆盖面，不是对错）：没做成的标待办、写进报告，不改轮数去凑。
    if (WALK_FULL) for (const a of ATOMS) if (a.done && !(atomSeen[a.method] ?? 0)) todo(`${a.name} 这一轮没做成过（随机序列没撞到）：拒过 ${J(atomRefused)}`);
    // 第 113 件之后：原子当场拒的是「给了两遍」（翻面、拆点各给两遍）；坏拓扑由 mesh 规矩拒（建面、补边）。各至少一次 = 真走到过。
    //   哪一个原子撞上看运气，所以门槛只要两类各至少一次。
    const twice = ["flipFaces", "separatePoints", "separateCorners", "splitEdges", "weldPoints", "copyEdges"].reduce((n, m) => n + (atomRefused[m] ?? 0), 0);
    covered(twice >= 1, `「给了两遍」真被原子拒过：${J(atomRefused)}`);
    covered((ruleCaught.buildFaces ?? 0) + (ruleCaught.addEdges ?? 0) >= 1, `坏拓扑真被 mesh 规矩拒过：${J(ruleCaught)}`);
    covered(bothFaces >= 1 && flipped >= 1, `真查过：面 ${bothFaces}、翻两次 ${flipped}`);
  });
});

// 第四十一刀（底座补齐，统筹 11-26：user 看图说方块面的朝向有问题，查出是拍图脚本留着一个开口的方块；这一道把「造出来的封闭形状面朝外」坐实、常驻）。
describe("第四十一刀：造出来的封闭形状每张面朝外", () => {
  /** 有向体积 = 每张面扇形切成三角形，Σ p0·(pi × pi+1) / 6；面的环逆时针朝外 = 正的。只看体积，翻一张面可能还是正的，所以另数有向边：
   *  每条恰好一次、反向也恰好一次 = 封闭且朝向一致；再加体积为正 = 每张面朝外。 */
  function signedVolume(d: Document, g: Guid): { v: number; ext: number[]; odd: string[] } {
    const rings = readMesh(meshTablesOf(d.reader, g));
    const r = d.reader, pos = r.table(g, "point")!.column("position"), cp = r.table(g, "corner")!.column("point");
    const P = (c: number): number[] => { const p = cp[c]; return [pos[3 * p], pos[3 * p + 1], pos[3 * p + 2]]; };
    let v = 0;
    const dir = new Map<string, number>();   // 有向边 a→b 出现几次：封闭、朝向一致 = 每条恰好一次、反过来的也恰好一次
    for (let f = 0; f + 1 < rings.start.length; f++) {
      const a = rings.start[f], b = rings.start[f + 1];
      for (let i = a; i < b; i++) { const k = `${cp[rings.corners[i]]}>${cp[rings.corners[i + 1 < b ? i + 1 : a]]}`; dir.set(k, (dir.get(k) ?? 0) + 1); }
      if (b - a < 3) continue;
      const p0 = P(rings.corners[a]);
      for (let i = a + 1; i + 1 < b; i++) {
        const p1 = P(rings.corners[i]), p2 = P(rings.corners[i + 1]);
        v += p0[0] * (p1[1] * p2[2] - p1[2] * p2[1]) + p0[1] * (p1[2] * p2[0] - p1[0] * p2[2]) + p0[2] * (p1[0] * p2[1] - p1[1] * p2[0]);
      }
    }
    const pts = liveRows(r, g, "point").map((p) => [pos[3 * p], pos[3 * p + 1], pos[3 * p + 2]]);
    const ext = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k])));
    const odd = [...dir].filter(([k, n]) => n !== 1 || dir.get(k.split(">").reverse().join(">")) !== 1).map(([k]) => k);
    return { v: v / 6, ext, odd };
  }
  function made(kind: string, frame: Json, size: number[]): { d: Document; g: Guid } {
    const g = "00000000-0000-4000-8000-0000000000a1" as Guid;
    const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: (() => { let n = 0; return () => `e${++n}`; })(), now: () => "t" }, registrations: [...STANDARD_REGISTRATIONS], unstamped: STANDARD_UNSTAMPED });
    runAny(d, [{ name: "document.asset.add", args: { asset: g, type: "definitions", properties: { name: { value: "shape" }, geometry_type: { value: "mesh" } } } }, { name: "mesh.add_primitive", args: { asset: g, kind, frame, size, segments: 12 } }]);
    return { d, g };
  }
  it("④ 方块 / 圆柱 / 圆锥 / 球：转过的坐标架上有向边两两相反、有向体积是正的；方块（不转）的有向体积 = 包围盒长宽高的乘积", async () => {
    const c = Math.cos(0.5), s = Math.sin(0.5), tilt = { o: [0.3, -0.2, 0.1], x: [c, s, 0], y: [-s * Math.cos(0.3), c * Math.cos(0.3), Math.sin(0.3)], z: [s * Math.sin(0.3), -c * Math.sin(0.3), Math.cos(0.3)] };
    for (const kind of ["box", "cylinder", "cone", "sphere"]) {
      const { d, g } = made(kind, tilt, [0.8, 0.6, 0.5]), { v, odd } = signedVolume(d, g);
      eq(odd.join(" "), "", `${kind}：这些有向边不是正好一次、反向也正好一次 = 不封闭或有面翻了`);
      assert(v > 0, `${kind}：有向体积 ${v} 不是正的 = 整个朝里`);
    }
    const { d, g } = made("box", { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, [0.8, 0.6, 0.5]), { v, ext } = signedVolume(d, g), box = ext[0] * ext[1] * ext[2];
    assert(Math.abs(v - box) <= 1e-9 * box, `方块：有向体积 ${v}，包围盒 ${box}`);
    // 上岸表第 95 件（edited 2026-11-29 by Claude Fable 5.2）：存出去的是真相六列，corner.edge 在文件里；重开直接读，不建任何东西
    const files = await savedFiles(d);
    const door = await inspectDocument(memoryFiles(files), { sources: { mintEtag: () => "r", now: () => "r" }, registrations: [...STANDARD_REGISTRATIONS], unstamped: STANDARD_UNSTAMPED, devChecks: true });
    eq(J([...door.blocking, ...door.droppable]), "[]", "saved box: the door raises nothing");
    const e = door.open();
    const truth = ["point", "edge", "corner", "face"].flatMap((k) => e.reader.table(g, k)!.columns().map((c) => `${k}.${c.name}`)).sort();
    // 2026-12-02：新建基本体照 Blender 做完选上新的，所以点、边、面各多一列「选中」
    eq(J(truth), J([...MESH_GEOMETRY_TYPE.truthColumns.map((c) => `${c.domain}.${c.column}`), "point.selected", "edge.selected", "face.selected"].sort()), "reopened: the tables carry the six truth columns (corner.edge came from the file) and the three select columns");
    const look = (x: Document): string => { const v = meshViewOf(x.reader, g); if (!v) return "not a mesh"; return J([liveRows(x.reader, g, "face").map((f) => v.ringPoints(f)), liveRows(x.reader, g, "corner").map((c) => v.cornerEdge(c)), liveRows(x.reader, g, "point").map((p) => [v.edgesOfPoint(p), v.facesOfPoint(p), v.cornersOfPoint(p)])]); };
    eq(look(e), look(d), "reopened reads the same as before saving (rings, each corner's edge, what hangs on each point)");
    // 行号反查的放法：被问到就建、建了就留着；说放就放，放了再问答案不变
    eq(J(e.thingsWithRowReferrers()), J([g]), "the reads above built the reverse lookup of this thing");
    const kept = look(e);
    e.releaseRowReferrers(g);
    eq(J(e.thingsWithRowReferrers()), "[]", "releaseRowReferrers drops it");
    eq(look(e), kept, "asked again after the release: the same answers");
  });
});

// 上岸表第 100 件（edited 2026-11-29 by Claude Opus 5.5）：原来这里有一组「lib/mesh 查角起头的边」——readMesh 不再查（几何类型在落定前和打开文件时查过，公共乱走每一步从头查一遍对账），那一组删了。

// 第 65 刀（created 2026-11-27 by Claude Opus 5.5，catsup小弟二号）：拆边、拆点的几个点名情形（施工单 ③）。命令返回时对一遍规矩（上岸表第 100 件起问文档的 checkRules，不再问 lib/mesh）。
describe("第 65 刀：拆边、拆点", () => {
  type Script = (A: EditMesh) => unknown;
  let script: Script = () => null, out: unknown = null;
  const SCRIPT: ApiModule = Object.freeze({
    prefix: "atomscript", version: version(1, 0, 0), layer: "system",
    commands: [defineCommand({
      name: "atomscript.run", doc: "Test only: runs one fixed script of atoms.",
      params: { guid: { schema: { kind: "guid" }, doc: "geometry" } },
      run(ctx, a) { const g = a.guid as Guid; return ctx.openCommand([g], (tables) => { const o = openEditMesh({ reader: ctx.reader, tables }, g); if (o.kind !== "ok") throw new Error(`atomscript: ${o.detail}`); out = script(o.mesh); return {}; }); },
    })],
  });
  const g = "00000000-0000-4000-8000-0000000000b1" as Guid;
  function doc(): Document {
    let n = 0;
    const d = createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS], unstamped: STANDARD_UNSTAMPED, devChecks: true });
    withWalkModules(d, [SCRIPT]);
    d.runGesture(emptyMeshCalls(g, { name: { value: "shape" } }));
    return d;
  }
  const run = (d: Document, f: Script): unknown => { script = f; out = null; runAny(d, [{ name: "atomscript.run", args: { guid: g } }]); return out; };
  // 上岸表第 100 件：对不对问几何类型的规矩（整份从头查）
  const meshOk = (d: Document): string => { const ps = d.checkRules(); return ps.length ? ps.map((p) => p.detail).join("; ") : "mesh"; };
  const onEdge = (A: EditMesh, e: number, cs: readonly number[]): number => cs.filter((c) => A.cornerEdge(c) === e).length;

  it("拆边：两张面共一条边 → 两行边各挂一个角；只有一个角的边 → 抛、一格不写；接着拆两头的点 → 两张面分开，命令返回时对账不红", () => {
    const d = doc();
    run(d, (A) => { A.addPoints([0, 0, 0, 1, 0, 0, 2, 0, 0, 0, 1, 0, 1, 1, 0, 2, 1, 0]); A.buildFaces([[0, 1, 4, 3], [1, 2, 5, 4]]); });   // 两个方格共边 1–4
    const before = snap(d.reader, g);
    let threw = "";
    try { run(d, (A) => A.separateEdges([{ edge: A.edgeRowsOfPair(0, 1)[0], corner: A.ringCorners(0)[0] }])); } catch (e) { threw = String(e); }
    assert(/edge \d+ would be left with no corner/.test(threw), `一个角的边拆不了：${threw}`);
    eq(snap(d.reader, g) === before, true, "抛了 = 一格没写");
    const r = run(d, (A) => {
      const e = A.edgeRowsOfPair(1, 4)[0], cs = [...A.ringCorners(0), ...A.ringCorners(1)], c = cs.find((x) => A.cornerEdge(x) === e && A.cornerFace(x) === 1)!;
      const [ne] = A.separateEdges([{ edge: e, corner: c }]);
      const mid = [A.edgeRowsOfPair(1, 4).length, onEdge(A, e, cs), onEdge(A, ne, cs)];
      const split = A.separatePoints([1, 4]);
      return { mid, split, rings: [A.ringPoints(0), A.ringPoints(1)], pairs: [A.edgeRowsOfPair(1, 4).length, A.edgesOfPoint(1).length, A.edgesOfPoint(4).length] };
    }) as { mid: number[]; split: number[][]; rings: number[][]; pairs: number[] };
    eq(J(r.mid), "[2,1,1]", "拆完边：一对点两行边，各挂一个角");
    eq(J(r.split.map((x) => x.length)), "[2,2]", "两头各拆成两个点");
    const shared = r.rings[0].filter((p) => r.rings[1].includes(p));
    eq(J([shared, r.pairs]), "[[],[1,2,2]]", "两张面不再共点；1–4 只剩一行边；1、4 各剩两条边");
    eq(meshOk(d), "mesh", "命令返回时规矩从头查不红（每个角起头的边两头对得上、一对点只有一行边）");
  });

  it("拆点：蝴蝶结的那个点 → 两个点各带一把；只有一把扇子的点 → 什么都不变", () => {
    const d = doc();
    run(d, (A) => { A.addPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, -1, -1, 0]); A.buildFaces([[0, 1, 2], [0, 3, 4]]); });   // 两个三角只在点 0 上碰着
    const before = snap(d.reader, g);
    eq(J(run(d, (A) => A.separatePoints([1]))), "[[1]]", "一把扇子：交回原来的点");
    eq(snap(d.reader, g) === before, true, "一把扇子：一格没写");
    const r = run(d, (A) => { const [s] = A.separatePoints([0]); return { s, faces: s.map((p) => A.facesOfPoint(p).length), at: s.map((p) => A.pointAt(p)), edges: s.map((p) => A.edgesOfPoint(p).length) }; }) as { s: number[]; faces: number[]; at: number[][]; edges: number[] };
    eq(J([r.s.length, r.faces, r.edges]), "[2,[1,1],[2,2]]", "两个点，各一张面、两条边");
    eq(J(r.at[0]) === J(r.at[1]), true, "新点位置照原来的点抄");
    eq(meshOk(d), "mesh", "命令返回时规矩从头查不红");
  });
});
