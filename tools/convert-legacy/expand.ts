// tools/convert-legacy/expand.ts —— 验收比内容不比字节（施工单第四十六节第 3 条）：老文件和转出来的新文件各展开一次，
// 得到每个物体的「父子路径、世界位置、用的几何」，两边对。不经 convert.ts / verify.ts 的推法：老的一边只读现行读法读出来的文档，
// 新的一边只经新库读表和几何的块。
// · 物体 = 从根定义往下一层层摆出来的每一份；根定义自己算一个（路径空）。路径 = 从外到里的部件（老文件里是摆放）的 GUID。
// · 世界位置 = 一路乘下来的 3×4 矩阵。老的一边乘老矩阵；新的一边每层照 位置 × 旋转 × 缩放 拼（契约第三稿第六节的约定）。
// · 几何比内容：格式变了，字节不会一样。两边都化成同一个样子再比——点（米）和每张面的每一圈角（点的序号）；点差 < 1 µm（取整到 1 µm 格），角一位不差。
//   材质、标记、曲线、贴图坐标这些每一列由 verify.ts 对，这里不重复。硬表面另比每张面属于第几个包（组接在根后面，点号往后挪）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟，刀 5 丁）
import type { CatsupDocument, DefinitionDoc } from "../../src/format/document.ts";
import { ProjectFile, blockId } from "../../lib/file-format/index.ts";
import { Arrays } from "./verify.ts";

type M34 = readonly number[];
const I34: M34 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
/** 3×4 仿射矩阵相乘（行优先，m[4i+j]，第 4 列是平移）。 */
function mul(a: M34, b: M34): number[] {
  const o = new Array<number>(12);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 4; j++) o[4 * i + j] = a[4 * i] * b[j] + a[4 * i + 1] * b[4 + j] + a[4 * i + 2] * b[8 + j] + (j === 3 ? a[4 * i + 3] : 0);
  }
  return o;
}
/** 一份几何的内容：点（米，平铺 xyz）和每张面的圈（每圈是角的点序号）。空的定义 = null。 */
interface Shape { points: number[]; faces: number[][][]; /** 硬表面：每张面属于第几个包，-1 = 不在包里（网格体没有）。 */ faceBag?: number[] }
interface Obj { path: string; world: M34; def: string }

function oldShape(x: DefinitionDoc): Shape | null {
  const kind = x.kind ?? "brep";
  if (kind === "empty") return null;
  if (kind === "mesh") {
    const m = x.mesh!;
    return { points: Array.from(m.positions), faces: Array.from(m.faceLen, (n, f) => [Array.from(m.loopVert.subarray(m.faceStart[f], m.faceStart[f] + n))]) };
  }
  // 组（施工单第十九节，edited by Claude Opus 5.5 2026-11-18）：组的几何在定义的坐标里，接在根后面、点号往后挪；每张面记第几个组（-1 = 根上的）
  const points: number[] = [], faces: number[][][] = [], faceBag: number[] = [];
  [x.brep, ...x.groups.map((g) => g.brep)].forEach((b, i) => {
    const v0 = points.length / 3;
    points.push(...b.vertices.flatMap((p) => [p.x, p.y, p.z]));
    for (const f of b.faces) { faces.push([f.outer.map((q) => q + v0), ...f.holes.map((h) => h.map((q) => q + v0))]); faceBag.push(i - 1); }
  });
  return { points, faces, faceBag };
}
function newShape(kind: string, a: Arrays): Shape {
  const points = Array.from(a.opt("point.position", "I32") ?? [], (q) => q * 1e-6);
  const cp = a.opt("corner.point", "I32") ?? new Int32Array(0), faces: number[][][] = [];
  if (kind === "mesh") {
    let at = 0;
    for (const e of a.opt("face.corner_end", "I32") ?? []) { faces.push([Array.from(cp.subarray(at, e))]); at = e; }
  } else {
    const le = a.opt("loop.corner_end", "I32") ?? new Int32Array(0);
    let li = 0, ci = 0;
    for (const fe of a.opt("face.loop_end", "I32") ?? []) { const loops: number[][] = []; for (; li < fe; li++) { loops.push(Array.from(cp.subarray(ci, le[li]))); ci = le[li]; } faces.push(loops); }
    const g = a.opt("face.group", "I32"), gh = a.opt("face.group.has", "BOOL");
    return { points, faces, faceBag: faces.map((_, f) => (g && gh && gh[f] ? g[f] : -1)) };
  }
  return { points, faces };
}

export function expandOld(d: CatsupDocument): { objects: Obj[]; shapes: Map<string, Shape | null> } {
  const byGuid = new Map(d.definitions.map((x) => [x.guid, x])), objects: Obj[] = [], shapes = new Map<string, Shape | null>();
  const walk = (x: DefinitionDoc, path: string[], world: M34, depth: number): void => {
    if (depth > 64) throw new Error(`placements nest deeper than 64 at ${path.join("/")}`);
    if (!shapes.has(x.guid)) shapes.set(x.guid, oldShape(x));
    objects.push({ path: path.join("/"), world, def: x.guid });
    for (const it of x.instances) walk(byGuid.get(it.definition)!, [...path, it.guid], mul(world, it.xform), depth + 1);
  };
  walk(d.root, [], I34, 0);
  return { objects, shapes };
}

/** 新文件展开：从带 scene 记号的定义（应该只有一个）往下，照每一块存部件的块里的 part.in / part.of 和位置、旋转、缩放。 */
export function expandNew(f: ProjectFile): { objects: Obj[]; shapes: Map<string, Shape | null>; scenes: string[] } {
  const C = f.table("common", "entity"), live = (t: { end: number; alive(r: number): boolean }): number[] => { const o: number[] = []; for (let r = 0; r < t.end; r++) if (t.alive(r)) o.push(r); return o; };
  const scenes = live(f.table("common", "scene")).map((r) => C.guid(f.table("common", "scene").col("entity")[r]));
  const kindOf = new Map<string, string>();
  const dt = f.table("common", "definition");
  for (const r of live(dt)) kindOf.set(C.guid(dt.col("entity")[r]), dt.text("kind", r));
  const childrenOf = new Map<string, { guid: string; of: string; m: M34 }[]>();
  for (const b of f.blocks()) {
    if (b.kind !== "parts") continue;
    const ent = f.table(b.id, "entity"), pt = f.table(b.id, "part");
    const rowOf = (comp: string): Map<number, number> => { const t = f.table(b.id, comp), m = new Map<number, number>(); for (const r of live(t)) m.set(t.col("entity")[r], r); return m; };
    const pos = rowOf("position"), rot = rowOf("rotation"), scl = rowOf("scale");
    const P = f.table(b.id, "position"), R = f.table(b.id, "rotation"), S = f.table(b.id, "scale"), step = P.grid("xyz")?.step ?? NaN;
    for (const r of live(pt)) {
      const e = pt.col("entity")[r];
      const at = pos.get(e), ro = rot.get(e), sc = scl.get(e);
      const t = at === undefined ? [0, 0, 0] : [0, 1, 2].map((k) => P.col("xyz")[3 * at + k] * step);
      let rm = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      if (ro !== undefined) {
        const ax = [0, 1, 2].map((k) => R.col("axis")[3 * ro + k]), n = Math.hypot(ax[0], ax[1], ax[2]), u = ax.map((v) => v / n);
        const th = (R.col("angle")[ro] * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), q = 1 - c;
        rm = [c + u[0] * u[0] * q, u[0] * u[1] * q - u[2] * s, u[0] * u[2] * q + u[1] * s, u[1] * u[0] * q + u[2] * s, c + u[1] * u[1] * q, u[1] * u[2] * q - u[0] * s, u[2] * u[0] * q - u[1] * s, u[2] * u[1] * q + u[0] * s, c + u[2] * u[2] * q];
      }
      const sv = sc === undefined ? [1, 1, 1] : [0, 1, 2].map((k) => S.col("xyz")[3 * sc + k]);
      const m = [0, 1, 2].flatMap((i) => [rm[3 * i] * sv[0], rm[3 * i + 1] * sv[1], rm[3 * i + 2] * sv[2], t[i]]);
      const inG = ent.guid(pt.col("in")[r]);
      if (!childrenOf.has(inG)) childrenOf.set(inG, []);
      childrenOf.get(inG)!.push({ guid: ent.guid(e), of: ent.guid(pt.col("of")[r]), m });
    }
  }
  const objects: Obj[] = [], shapes = new Map<string, Shape | null>();
  const walk = (def: string, path: string[], world: M34, depth: number): void => {
    if (depth > 64) throw new Error(`parts nest deeper than 64 at ${path.join("/")}`);
    if (!shapes.has(def)) {
      const k = kindOf.get(def);
      if (k === undefined) throw new Error(`${def} is not a definition of this file`);
      shapes.set(def, k === "empty" ? null : newShape(k, new Arrays(f.bytesOf(blockId("geometry", def)))));
    }
    objects.push({ path: path.join("/"), world, def });
    for (const c of childrenOf.get(def) ?? []) walk(c.of, [...path, c.guid], mul(world, c.m), depth + 1);
  };
  for (const s of scenes) walk(s, [], I34, 0);
  return { objects, shapes, scenes };
}

export interface ExpandCompare { objects: number; diffs: string[]; maxPositionM: number; maxMatrix: number; maxPointM: number; shapesCompared: number }

/** 两边展开对一遍：路径一样多、一一对上；每个物体世界矩阵（旋转缩放那 9 个数 ≤ 1e-9 × 层数，平移 ≤ 1 µm × 层数）、用的几何的内容一样。 */
export async function compareExpansions(d: CatsupDocument, bytes: Uint8Array, open: (b: Uint8Array) => Promise<ProjectFile>): Promise<ExpandCompare> {
  const f = await open(bytes);
  f.unlock(); await f.loadAll();
  const A = expandOld(d), B = expandNew(f);
  const r: ExpandCompare = { objects: A.objects.length, diffs: [], maxPositionM: 0, maxMatrix: 0, maxPointM: 0, shapesCompared: 0 };
  if (B.scenes.length !== 1) r.diffs.push(`新文件里带 scene 记号的定义 ${B.scenes.length} 个，应该 1 个`);
  const byPath = new Map(B.objects.map((o) => [o.path, o]));
  if (byPath.size !== B.objects.length) r.diffs.push("新文件展开出来有两个物体路径一样");
  if (B.objects.length !== A.objects.length) r.diffs.push(`物体：老文件展开 ${A.objects.length} 个，新文件 ${B.objects.length} 个`);
  const shapeOk = new Map<string, boolean>();
  for (const o of A.objects) {
    const n = byPath.get(o.path);
    const where = o.path || "（根）";
    if (!n) { r.diffs.push(`${where}：新文件展开里没有这条路径`); continue; }
    const depth = Math.max(1, o.path ? o.path.split("/").length : 1);
    let mm = 0, mt = 0;
    for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) mm = Math.max(mm, Math.abs(o.world[4 * i + j] - n.world[4 * i + j])); mt = Math.max(mt, Math.abs(o.world[4 * i + 3] - n.world[4 * i + 3])); }
    r.maxMatrix = Math.max(r.maxMatrix, mm); r.maxPositionM = Math.max(r.maxPositionM, mt);
    if (mm > 1e-9 * depth) r.diffs.push(`${where}：世界矩阵的旋转缩放差 ${mm.toExponential(2)}`);
    if (mt > 1e-6 * depth) r.diffs.push(`${where}：世界位置差 ${(mt * 1e6).toFixed(3)} µm`);
    const key = `${o.def}→${n.def}`;
    if (!shapeOk.has(key)) {
      const sa = A.shapes.get(o.def)!, sb = B.shapes.get(n.def)!;
      let ok: boolean;
      if (sa === null || sb === null) ok = sa === sb;
      else {
        ok = sa.points.length === sb.points.length && JSON.stringify(sa.faces) === JSON.stringify(sb.faces) && JSON.stringify(sa.faceBag ?? null) === JSON.stringify(sb.faceBag ?? null);
        if (ok) for (let i = 0; i < sa.points.length; i++) { const e = Math.abs(sa.points[i] - sb.points[i]); r.maxPointM = Math.max(r.maxPointM, e); if (!(e < 1e-6)) ok = false; }
      }
      shapeOk.set(key, ok); r.shapesCompared++;
      if (!ok) r.diffs.push(`${where}：用的几何内容不一样（老 ${o.def}，新 ${n.def}）`);
    }
  }
  return r;
}
