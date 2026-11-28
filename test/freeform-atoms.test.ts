// test/freeform-atoms.test.ts —— 大刀第四十刀：新内核的三条检查，挂在公共随机走上（常驻，公共乱走那一样）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十刀）。
//   ① 每个原子做完（一条命令里一个一个地查，不是等命令做完碰巧查到）：lib/mesh 认得出；行号列指的都是活的行（删掉的行没人指着）；
//      原子自己记的「现在的样子」= 从表现算的邻接。原子拒了（前提不满足）= 表一格没动。
//   ② 现算的邻接两头对得上：面 ↔ 点对、面 ↔ 点、角 ↔ 点、边 ↔ 点对、边 ↔ 点。
//   ③ 翻两次 = 一模一样，角上的列也一样（角不换行，角上的列跟着点走）。
// 原子经一条只在这里登记的测试命令 atomtest.step 跑（产品里没有这条命令；一下 2–6 个原子）；随机挑的原子和公共乱走的 mesh.* 命令、底层命令掺着走。
//   第四十一刀（底座补齐）开头加一道：④ mesh.addPrimitive 造出来的封闭形状每张面朝外 = 有向边两两相反（封闭、朝向一致）+ 有向体积是正的（转过的坐标架上算；方块再和包围盒的体积对一次）。
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument, inspectDocument, STANDARD_REGISTRATIONS, STANDARD_UNSTAMPED, type Document, type Registration } from "../lib/document/index.ts";
import { memoryFiles } from "../lib/catsup-file/index.ts";
import type { AssetReader, AssetWriter, Guid } from "../lib/asset-workpiece/index.ts";
import type { CommandRegistry } from "../lib/command-registry/index.ts";
import type { Call } from "../lib/undo/index.ts";
import { meshTablesOf, readMesh } from "../lib/mesh/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { ADJACENCY_COLUMNS } from "../src/freeform/adjacency.ts";   // 第 62 刀：三圈不是真相，翻两次只比真相（三圈对不对由名单那一行的从头建来比）
import { adjacencyOf, type Adjacency } from "./freeform-adjacency-oracle.ts";
import { openEditMesh, ATOMS, type MeshGlue } from "../src/freeform/kernel/edit-mesh-on-asset.ts";   // 大刀第四十六刀：原 kernel/atoms.ts 改名、照接口收窄（写值挪到胶水的口）
import type { EditMesh } from "../src/freeform/kernel/edit-mesh.ts";
import { walkDocument, type WalkAction } from "./document-walk-kit.ts";
import { meshCall } from "./freeform-walk-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const GEO = ["point", "corner", "face", "edge"] as const;
const sorted = (xs: readonly number[]) => [...xs].sort((a, b) => a - b);
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const liveRows = (r: AssetReader, g: Guid, d: string): number[] => { const t = r.table(g, d), out: number[] = []; if (t) for (let i = 0; i < t.end; i++) if (t.alive(i)) out.push(i); return out; };
/** 表的全部内容（含 has），比「一格没动」「翻两次一样」用。 */
const snap = (r: AssetReader, g: Guid) => J(GEO.map((d) => { const t = r.table(g, d); return t ? [d, t.end, Array.from({ length: t.end }, (_, i) => t.alive(i) ? 1 : 0), t.columns().filter((c) => !ADJACENCY_COLUMNS.includes(`${d}.${c.name}`)).map((c) => [c.name, Array.from(t.column(c.name)), t.has(c.name) && Array.from(t.has(c.name)!)])] : [d]; }));

/** 行号列指的都是活的行（照 has 一行一个）。交回不对的地方。 */
function indexProblems(r: AssetReader, g: Guid): string[] {
  const out: string[] = [];
  for (const d of GEO) {
    const t = r.table(g, d); if (!t) continue;
    for (const c of t.columns()) {
      if (c.type !== "index" || !c.of) continue;
      const to = r.table(g, c.of), col = t.column(c.name), h = t.has(c.name), w = c.width ?? 1;
      for (let i = 0; i < t.end; i++) {
        if (!t.alive(i) || (h && h[i] === 0)) continue;
        for (let k = 0; k < w; k++) { const v = col[i * w + k]; if (!to || !to.alive(v)) out.push(`${d}.${c.name}[${i}] = ${v}: not a live ${c.of}`); }
      }
    }
  }
  return out;
}

/** ① 原子的账 = 现算的邻接。 */
function overlayProblems(r: AssetReader, g: Guid, A: EditMesh): string[] {
  const out: string[] = [], m = readMesh(meshTablesOf(r, g));
  if (r.table(g, "point") && m.kind === "unreadable") return [`lib/mesh: ${m.detail}`];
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
  for (const e of liveRows(r, g, "edge")) { const h = r.table(g, "edge")!.has("point"); if (h && h[e] === 0) continue; const ep = F.edgePoints(e); same(`edge ${e} points`, [...A.edgePoints(e)], [...ep]); pairs.push([ep[0], ep[1]]); }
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
  const et = r.table(g, "edge"), eh = et?.has("point");
  for (const e of liveRows(r, g, "edge")) {
    if (eh && eh[e] === 0) continue;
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
const atomSeen: Record<string, number> = {}, atomRefused: Record<string, number> = {};
function randomAtom(w: AssetWriter, g: Guid, A: EditMesh, glue: MeshGlue, rnd: () => number): void {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const lv = (d: "point" | "edge" | "face") => liveRows(w, g, d).filter((x) => (d === "point" ? A.pointAlive(x) : d === "edge" ? A.edgeAlive(x) : A.faceAlive(x)));
  const some = (xs: number[], k: number) => { const out = new Set<number>(); for (let i = 0; i < k && xs.length; i++) out.add(pick(xs)); return [...out]; };
  const wild = rnd() < 0.2, pts = lv("point"), es = lv("edge"), fs = lv("face");
  const v3 = () => [(rnd() - 0.5) * 4, (rnd() - 0.5) * 4, (rnd() - 0.5) * 4];
  let name = pts.length < 6 ? "addPoints" : fs.length < 10 && rnd() < 0.5 ? "buildFaces" : pick(["addPoints", "movePoints", "buildFaces", "buildFaces", "addEdges", "deleteFaces", "deleteEdges", "deleteEdges", "deleteEdges", "deletePoints", "flipFaces", "flipFaces", "writeValues", "copyPoints", "setRing", "setRing", "dropUnused", "splitEdges", "splitFaces", "joinFaces", "joinEdges", "weldPoints"]);   // 第六十一刀甲：拷贝点、换圈、清没用的；乙：五个现成动作
  // 删边要先没有面走它：一条都没有时这一下先删一条边上的面（下一回就有能删的边）
  let forced: number[] | null = null;
  if (name === "deleteEdges" && !wild && es.length && !es.some((e) => { const [a, b] = A.edgePoints(e); return !A.facesOnPair(a, b).length; })) { const [a, b] = A.edgePoints(pick(es)); forced = A.facesOnPair(a, b); name = "deleteFaces"; }
  const run = (): void => {
    switch (name) {
      case "addPoints": { const n = 1 + Math.floor(rnd() * 5); A.addPoints(wild ? [1, 2] : Array.from({ length: n }, v3).flat()); return; }
      case "movePoints": { const ps = some(pts, 3); A.movePoints(wild ? [...ps, ps[0]] : ps, ps.flatMap(v3)); return; }
      case "buildFaces": {
        const rings = Array.from({ length: 1 + Math.floor(rnd() * 2) }, () => some(pts, 3 + Math.floor(rnd() * 3)));
        if (wild) rings[0] = rnd() < 0.5 ? [pts[0], pts[0], pts[1]] : [pts[0], pts[1], 1e6];
        const how = rings.map(() => (fs.length && rnd() < 0.4 ? (rnd() < 0.5 ? { from: pick(fs) } : { near: pick(fs) }) : undefined));   // 照着 / 挨着 / 凭空
        A.buildFaces(rings, how); return;
      }
      case "copyPoints": { const ps = some(pts, 1 + Math.floor(rnd() * 3)); A.copyPoints(wild ? [...ps, ps[0]] : ps); return; }
      case "setRing": {   // 一张面：圈上的点换几个成它们的拷贝 / 加一个别的点 / 去掉一个
        if (!fs.length) { A.setRing(wild ? -1 : 0, [0, 1, 2]); return; }
        const f = pick(fs), ring = A.ringPoints(f), k = wild ? 1 : Math.floor(rnd() * 3);   // 坏圈那一下不先拷贝（拷贝本身会写）
        let next = [...ring];
        if (k === 0) { const i = Math.floor(rnd() * ring.length), [c] = A.copyPoints([ring[i]]); next[i] = c; }
        else if (k === 1) { const other = pts.filter((p) => !ring.includes(p)); if (other.length) next.splice(Math.floor(rnd() * (ring.length + 1)), 0, pick(other)); }
        else if (ring.length > 3) next.splice(Math.floor(rnd() * ring.length), 1);
        if (wild) next = rnd() < 0.5 ? [next[0], next[0], ...next.slice(1)] : next.slice(0, 2);
        A.setRing(f, next); return;
      }
      case "dropUnused": A.dropUnused(wild ? [-1] : some(pts, 3), some(es, 3)); return;
      case "splitEdges": { const cut = some(es, 2); A.splitEdges(wild ? [{ edge: cut[0] ?? -1, t: 1.5 }] : cut.map((edge) => ({ edge, t: 0.1 + 0.8 * rnd() }))); return; }
      case "splitFaces": {
        if (!fs.length) { A.splitFaces([{ face: -1, a: 0, b: 1 }]); return; }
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
      case "deleteFaces": A.deleteFaces(wild ? [-1] : forced ?? some(fs, 2)); return;
      case "deleteEdges": { const free = es.filter((e) => { const [a, b] = A.edgePoints(e); return !A.facesOnPair(a, b).length; }); A.deleteEdges(wild || !free.length ? some(es, 1) : some(free, 2)); return; }
      case "deletePoints": { const free = pts.filter((p) => !A.pointUsed(p)); A.deletePoints(wild || !free.length ? some(pts, 1) : some(free, 2)); return; }
      case "flipFaces": { const one = some(fs, 1); A.flipFaces(wild ? [...one, ...one, -1] : some(fs, 3)); return; }
      default: { const rows = some(es, 2); glue.columns.write("edge", pick(["sharp_edge", "uv_seam", "atomtest_mark"]), "bool", rows, rows.map(() => (rnd() < 0.5 ? 1 : 0))); }
    }
  };
  const before = snap(w, g);
  try { run(); atomSeen[name] = (atomSeen[name] ?? 0) + 1; }
  catch (e) {
    atomRefused[name] = (atomRefused[name] ?? 0) + 1;
    if (!/^Error: atoms\./.test(String(e))) atomProblems.push(`${name} threw something that is not an atom refusal: ${String(e)}`);
    if (snap(w, g) !== before) atomProblems.push(`${name} refused (${String(e)}) but wrote`);
    return;
  }
  const idx = indexProblems(w, g), ov = overlayProblems(w, g, A), fresh = adjacencyOf(w, g), bw = fresh.kind === "ok" ? bothWays(w, g, fresh.adj) : [];
  if (idx.length || ov.length) atomProblems.push(`after ${name}: ${[...idx, ...ov].slice(0, 4).join(" | ")}`);
  if (bw.length) bothProblems.push(`after ${name}: ${bw.slice(0, 3).join(" | ")}`);
  bothFaces += liveRows(w, g, "face").length;
}
const ATOM_TEST: Registration = Object.freeze({
  name: "atomtest",
  commands(reg: CommandRegistry<AssetWriter>) {
    reg.define({
      name: "atomtest.step", tier: "high", doc: "Test only: runs 2 to 6 random atoms and checks after each one.",
      params: { guid: { shape: { kind: "guid" }, doc: "geometry" }, seed: { shape: { kind: "number" }, doc: "random seed" } },
      run: (w, p, a) => {
        const g = (a as { guid: Guid }).guid, rnd = mulberry((a as { seed: number }).seed);
        if (!w.has(g)) throw new Error(`atomtest: ${g} is not here`);
        const o = openEditMesh(w, p, g);
        if (o.kind !== "ok") throw new Error(`atomtest: unreadable ${o.detail}`);
        const n = 2 + Math.floor(rnd() * 5);
        for (let i = 0; i < n; i++) randomAtom(w, g, o.mesh, o.glue, rnd);
        // 第 62 刀：等边的角、暂时重了的边只许活在一条命令里面——这条测试命令在同一条命令里删掉重的、补上缺的边，再问一句（和登记命令那一层一样）
        const dup = o.glue.book.leftover().edges, keep = new Set<string>(), drop: number[] = [];
        for (const e of dup) { const [a, b] = o.mesh.edgePoints(e), k = a < b ? `${a},${b}` : `${b},${a}`; if (keep.has(k)) drop.push(e); else keep.add(k); }
        if (drop.length) o.mesh.deleteEdges(drop);
        const ct = w.table(g, "corner"), need = new Map<string, readonly [number, number]>();
        for (const c of o.glue.book.leftover().corners) { const a = ct!.column("point")[c], b = ct!.column("point")[ct!.column("next")[c]]; need.set(a < b ? `${a},${b}` : `${b},${a}`, [a, b]); }
        if (need.size) o.mesh.addEdges([...need.values()]);
        const l = o.glue.book.leftover();
        if (l.corners.length || l.edges.length) throw new Error(`atomtest: left the adjacency unfinished (corners [${l.corners.join(", ")}], edges [${l.edges.join(", ")}])`);
        return {};
      },
    });
  },
}) as Registration;

function maker(extra: readonly Registration[]): Document {
  let n = 0;
  return createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, FREEFORM.registration, ATOM_TEST], unstamped: STANDARD_UNSTAMPED }, { conventions: {}, writtenBy: "freeform-atoms" });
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
  const n = d.reader.table(g, "corner")!.end, flip: Call = { name: "mesh.flipFaces", args: { guid: g, faces: pickF } as never };
  d.runGesture([{ name: "asset.addAttribute", args: { guid: g, domain: "corner", spec: { name: "flipcheck", type: "f64", width: 2, optional: true }, values: Array.from({ length: 2 * n }, (_, i) => i + 0.5) } as never }]);
  const before = snap(d.reader, g);
  try { d.runGesture([flip]); d.runGesture([flip]); } catch (e) { flipProblems.push(`${g} ${J(pickF)}: flip threw ${String(e)}`); }
  if (snap(d.reader, g) !== before) flipProblems.push(`${g} ${J(pickF)}: flip twice is not the same`);
  else flipped++;
  while (d.canUndo() && d.reader.table(g, "corner")?.columns().some((c) => c.name === "flipcheck")) d.undo();
} });

describe("第四十刀：新内核的原子、现算的邻接、翻两次（挂在公共随机走上）", () => {
  it("8 组 × 200 下：每个原子做完都对；邻接两头对得上；翻两次一样；原子真都做过、真都拒过", () => {
    const r = walkDocument({ make: maker, seeds: [11, 12, 13, 14, 15, 16, 17, 18], steps: 200, actions: [BOTH, BOTH, ...new Array<WalkAction>(8).fill(FLIP_TWICE)], calls });
    eq(r.steps, 1600, "8 × 200");
    eq(atomProblems.slice(0, 5).join("\n"), "", "① 原子");
    eq(bothProblems.slice(0, 5).join("\n"), "", "② 邻接两头");
    eq(flipProblems.slice(0, 5).join("\n"), "", "③ 翻两次");
    // 「真走到过」的门槛只要求至少 1 次（统筹 11-26）：以前的 10 / 3 / 1000 / 20 是凑的数，随机序列一变就红，查的不是对错
    for (const a of ATOMS) if (a.done) assert((atomSeen[a.method] ?? 0) >= 1, `${a.name} 真做过：${J(atomSeen)}；拒过 ${J(atomRefused)}；命令 ${J(r.done)}`);
    for (const m of ["buildFaces", "deleteEdges", "deletePoints", "flipFaces"]) assert((atomRefused[m] ?? 0) >= 1, `${m} 真拒过：${J(atomRefused)}`);
    assert(bothFaces >= 1 && flipped >= 1, `真查过：面 ${bothFaces}、翻两次 ${flipped}`);
  });
});

// 第四十一刀（底座补齐，统筹 11-26：user 看图说方块面的朝向有问题，查出是拍图脚本留着一个开口的方块；这一道把「造出来的封闭形状面朝外」坐实、常驻）。
describe("第四十一刀：造出来的封闭形状每张面朝外", () => {
  /** 有向体积 = 每张面扇形切成三角形，Σ p0·(pi × pi+1) / 6；面的环逆时针朝外 = 正的。只看体积，翻一张面可能还是正的，所以另数有向边：
   *  每条恰好一次、反向也恰好一次 = 封闭且朝向一致；再加体积为正 = 每张面朝外。 */
  function signedVolume(d: Document, g: Guid): { v: number; ext: number[]; odd: string[] } {
    const m = readMesh(meshTablesOf(d.reader, g));
    if (m.kind !== "mesh") throw new Error(m.detail);
    const r = d.reader, pos = r.table(g, "point")!.column("position"), cp = r.table(g, "corner")!.column("point");
    const P = (c: number): number[] => { const p = cp[c]; return [pos[3 * p], pos[3 * p + 1], pos[3 * p + 2]]; };
    let v = 0;
    const dir = new Map<string, number>();   // 有向边 a→b 出现几次：封闭、朝向一致 = 每条恰好一次、反过来的也恰好一次
    for (let f = 0; f + 1 < m.rings.start.length; f++) {
      const a = m.rings.start[f], b = m.rings.start[f + 1];
      for (let i = a; i < b; i++) { const k = `${cp[m.rings.corners[i]]}>${cp[m.rings.corners[i + 1 < b ? i + 1 : a]]}`; dir.set(k, (dir.get(k) ?? 0) + 1); }
      if (b - a < 3) continue;
      const p0 = P(m.rings.corners[a]);
      for (let i = a + 1; i + 1 < b; i++) {
        const p1 = P(m.rings.corners[i]), p2 = P(m.rings.corners[i + 1]);
        v += p0[0] * (p1[1] * p2[2] - p1[2] * p2[1]) + p0[1] * (p1[2] * p2[0] - p1[0] * p2[2]) + p0[2] * (p1[0] * p2[1] - p1[1] * p2[0]);
      }
    }
    const pts = liveRows(r, g, "point").map((p) => [pos[3 * p], pos[3 * p + 1], pos[3 * p + 2]]);
    const ext = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])) - Math.min(...pts.map((p) => p[k])));
    const odd = [...dir].filter(([k, n]) => n !== 1 || dir.get(k.split(">").reverse().join(">")) !== 1).map(([k]) => k);
    return { v: v / 6, ext, odd };
  }
  function made(kind: string, frame: unknown, size: number[]): { d: Document; g: Guid } {
    const g = "00000000-0000-4000-8000-0000000000a1" as Guid;
    const d = createDocument({ sources: { mintEtag: (() => { let n = 0; return () => `e${++n}`; })(), now: () => "t" }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED }, { conventions: {}, writtenBy: "freeform-atoms" });
    d.runGesture([{ name: "asset.add", args: { guid: g, type: "definitions", properties: { name: "shape", definition_type: "mesh" } } }] as never);
    d.runGesture([{ name: "mesh.addPrimitive", args: { guid: g, kind, frame, size, segments: 12 } }] as never);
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
    // 第 63 刀（edited 2026-11-27 by Claude Opus 5.5）：存出去的只有真相五列（角表里没有 face：带着 = 门口会拦）；这一份 lib/mesh 认得出，自由建模重开时建得出三圈（名单那一行存着的 = 从头建）
    const files = new Map(await d.file.freeze({ full: true }).files());
    const door = await inspectDocument(memoryFiles(files), { sources: { mintEtag: () => "r", now: () => "r" }, registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration], unstamped: STANDARD_UNSTAMPED, devChecks: true });
    eq(J([...door.blocking, ...door.droppable]), "[]", "saved box: the door raises nothing (a corner.face in the file would be raised)");
    const e = door.open(), m = readMesh(meshTablesOf(e.reader, g)), row = e.derived.photos().find((p) => p.name === "derivedEditTime:definitions");
    eq([m.kind, e.reader.table(g, "corner")!.columns().some((c) => c.name === "face"), row ? String(row.error) : "no row", J(row?.snapshot) === J(row?.scratch)].join(" "), "mesh true null true", "reopened: lib/mesh reads it; corner.face built at opening; kept = from scratch");
  });
});
