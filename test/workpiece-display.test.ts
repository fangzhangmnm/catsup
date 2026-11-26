// test/workpiece-display.test.ts —— 第六刀第二段：显示几何（src/workpiece-view/display-geometry.ts）。施工单 ai-docs/20261121-knife6-display-rewrite-workorder.md 第七节第 1–5、19 条。
// created 2026-11-21 by Claude Opus 5.5（Catsup小弟，第六刀）
// 老的那条线 = test/display-old-line.ts（新几何摆成老的网格体载荷 → 老内核 → 老的面和边的记录）；只在这里当标准答案。
import { describe, it, eq, assert } from "./runner.mjs";
import { open, type Geometry, type Guid, type Json, type Workpiece } from "../lib/workpiece/index.ts";
import { displayGeometry as display, type DisplayResult } from "../src/workpiece-view/display-geometry.ts";
import type { MeshTables } from "../lib/mesh/index.ts";
import type { PoolGeometry } from "../src/minccino/contract/scene-source.ts";
import { oldLine } from "./display-old-line.ts";
import type { CatsupDocument } from "../src/format/document.ts";
// 大刀第零刀（edited 2026-11-21 by Claude Opus 5.5）：样本读冻住的工件（转换工具删了）。
import { frozenSamples } from "./frozen-workpieces.ts";

async function samples(): Promise<{ name: string; doc: CatsupDocument; wp: Workpiece }[]> {
  return (await frozenSamples({ devChecks: true })).map(({ name, doc, wp }) => ({ name, doc, wp }));   // 转换工具跳过的（第五刀名单）冻的时候就没有
}

/** 大刀第二十四刀 + 第二十七刀甲（edited 2026-11-26 by Claude Opus 5.5）：老的工件（lib/workpiece，不动）没有行号列这个类型，面的角是 face.corner_end 一段一段。
 *  这里把它摆成现在的写法给显示：corner.point、edge.point 标成指着 point 的行号列；照 corner_end 现算 corner.face、corner.next、face.corner；
 *  不在哪张活着的面那一段里的角当死的（老的写法里它们本来就不进任何面）。这份测试里的 displayGeometry 都经它。 */
const asDisplay = (g: Geometry): MeshTables => {
  const nC = g.rows("corner"), nF = g.rows("face"), ce = g.column("face", "corner_end");
  const cf = new Int32Array(nC), cn = new Int32Array(nC), ch = new Uint8Array(nC), fc = new Int32Array(nF), fh = new Uint8Array(nF), inFace = new Uint8Array(nC);
  for (let f = 0, at = 0; f < nF; f++) {
    const end = Math.max(at, Math.min(nC, ce[f] | 0));
    if (end > at) { fc[f] = at; fh[f] = 1; }
    for (let c = at; c < end; c++) { cf[c] = f; cn[c] = c + 1 < end ? c + 1 : at; ch[c] = 1; if (g.alive("face", f)) inFace[c] = 1; }
    at = end;
  }
  const made: Record<string, { data: Int32Array | Uint8Array; has: Uint8Array; of: string }> = { "corner.face": { data: cf, has: ch, of: "face" }, "corner.next": { data: cn, has: ch, of: "corner" }, "face.corner": { data: fc, has: fh, of: "corner" } };
  const index = (k: string, n: string): boolean => (k === "corner" || k === "edge") && n === "point";
  return {
    note: g.note, domains: () => g.kinds(), rows: (k) => g.rows(k),
    alive: (k, r) => g.alive(k, r) && (k !== "corner" || inFace[r] === 1),
    column: (k, n) => made[`${k}.${n}`]?.data ?? g.column(k, n),
    has: (k, n) => made[`${k}.${n}`]?.has ?? g.has(k, n),
    columns: (k) => [
      ...g.columns(k).filter((c) => !(k === "face" && c.name === "corner_end")).map((c) => (index(k, c.name) ? { name: c.name, width: c.width, type: "index", of: "point" } : { name: c.name, width: c.width, type: k === "point" && c.name === "position" ? "f64" : (c.type as string) })),   // 老样本的位置是整数微米 i32，放进双精度一个不丢
      ...Object.entries(made).filter(([key]) => key.startsWith(k + ".")).map(([key, v]) => ({ name: key.slice(k.length + 1), width: 1, type: "index", of: v.of })),
    ],
  };
};
const displayGeometry = (g: Geometry, sd: Json | undefined): DisplayResult => display(asDisplay(g), sd);
const f32 = Math.fround;
const drawn = (r: DisplayResult): PoolGeometry => { if (r.kind !== "drawn") throw new Error(`unreadable: ${r.detail}`); return r.geometry; };
const attr = (g: PoolGeometry["tris"] | PoolGeometry["lines"], name: string): ArrayLike<number> => g.attributes[name].array;

/** 新的和老的那条线比：三角形按槽分、当一袋比（位置单精度逐位、法线 1e-6）；线当一袋比（两端单精度逐位、flag / seam 相等、方向 1e-6）。交回不一样的地方。 */
function diffOld(geo: Geometry, sd: Json | undefined, tag: string, count?: { tris: number; lines: number; flipped: number }): string[] {
  const n = drawn(displayGeometry(geo, sd)), o = oldLine(geo, sd), bad: string[] = [];
  if (!o) return [`${tag}: old line could not read it`];
  const oldTris = new Map<string, number[][]>();
  for (const t of o.tris) { const k = `${t.slot}|${t.pos.map(f32).join(",")}`; let l = oldTris.get(k); if (!l) oldTris.set(k, (l = [])); l.push(t.nor as number[]); }
  const P = attr(n.tris, "position"), N = attr(n.tris, "normal");
  let nt = 0;
  for (const g of n.groups) for (let v = g.start; v < g.start + g.count; v += 3) {
    nt++;
    const k = `${g.slot}|${Array.from({ length: 9 }, (_, i) => f32(P[3 * v + i])).join(",")}`, l = oldTris.get(k);
    if (!l || !l.length) { bad.push(`${tag}: new tri not in old ${k}`); continue; }
    const nor = Array.from({ length: 9 }, (_, i) => N[3 * v + i]);
    const at = l.findIndex((x) => x.every((y, i) => Math.abs(y - nor[i]) <= 1e-6));
    if (at < 0) { bad.push(`${tag}: normal ${nor.map((x) => x.toFixed(6))} vs ${l[0].map((x) => x.toFixed(6))}`); l.shift(); } else l.splice(at, 1);
  }
  if (nt !== o.tris.length) bad.push(`${tag}: ${nt} tris vs old ${o.tris.length}`);
  const pt = (a: ArrayLike<number>, i: number): string => `${f32(a[3 * i])},${f32(a[3 * i + 1])},${f32(a[3 * i + 2])}`;
  const p3 = (p: { x: number; y: number; z: number }): string => `${f32(p.x)},${f32(p.y)},${f32(p.z)}`;
  const oldLines = new Map<string, { w1: number[]; w2: number[]; ab: string }[]>();
  for (const e of o.lines) {
    const a = p3(e.a), b = p3(e.b), k = `${[a, b].sort().join("|")}|${e.flag}|${e.seam ? 1 : 0}`;
    let l = oldLines.get(k); if (!l) oldLines.set(k, (l = [])); l.push({ w1: [e.w1.x, e.w1.y, e.w1.z], w2: [e.w2.x, e.w2.y, e.w2.z], ab: `${a}|${b}` });
  }
  const A = attr(n.lines, "a"), B = attr(n.lines, "b"), W1 = attr(n.lines, "w1"), W2 = attr(n.lines, "w2"), F = attr(n.lines, "flag"), S = attr(n.lines, "seam");
  for (let i = 0; i < n.lines.count; i++) {
    const a = pt(A, i), b = pt(B, i), k = `${[a, b].sort().join("|")}|${F[i]}|${S[i]}`, l = oldLines.get(k);
    if (!l || !l.length) { bad.push(`${tag}: new line not in old ${k}`); continue; }
    const w1 = [W1[3 * i], W1[3 * i + 1], W1[3 * i + 2]], w2 = [W2[3 * i], W2[3 * i + 1], W2[3 * i + 2]];
    const close = (x: number[], y: number[]): boolean => x.every((v, j) => Math.abs(v - y[j]) <= 1e-6);
    const at = l.findIndex((x) => close(x.w1, w1) && close(x.w2, w2));
    if (at < 0) { bad.push(`${tag}: line ${k} w ${w1}/${w2} vs ${l[0].w1}/${l[0].w2}`); l.shift(); continue; }
    if (count && l[at].ab !== `${a}|${b}`) count.flipped++;
    l.splice(at, 1);
  }
  if (n.lines.count !== o.lines.length) bad.push(`${tag}: ${n.lines.count} lines vs old ${o.lines.length}`);
  if (count) { count.tris += nt; count.lines += n.lines.count; }
  return bad;
}

// ───── 手搭的工件

const MANIFEST = new TextEncoder().encode(`{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`);
let etags = 0;
const blank = (): Workpiece => open(new Map([["manifest.json", MANIFEST]]), [], { sources: { mintEtag: () => `e${++etags}`, now: () => "2026-11-21T00:00:00Z" }, devChecks: true });
type Dt = "bool" | "u8" | "f64" | "i32";
interface Col { kind: string; name: string; type: Dt; width?: number; data: number[]; has?: number[] }
interface Shape { pts: number[][]; faces: number[][]; edges?: number[][]; cols?: Col[]; unit?: string | null; posType?: Dt; posRaw?: number[] }
/** 一份自由建模的几何：点（米）→ 整数微米；边表默认 = 面上的边按出现先后（去重）。 */
function build(s: Shape, wp = blank(), D: Guid = "00000000-0000-4000-c000-0000000000d1"): { wp: Workpiece; D: Guid; geo: () => Geometry } {
  const pos = s.posRaw ?? s.pts.flatMap((p) => p.map((x) => Math.round(x * 1e6)));
  const corners = s.faces.flat(), ends: number[] = [];
  let at = 0; for (const f of s.faces) ends.push((at += f.length));
  let edges = s.edges;
  if (!edges) {
    const seen = new Set<string>(); edges = [];
    for (const f of s.faces) for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length], k = a < b ? `${a},${b}` : `${b},${a}`; if (!seen.has(k)) { seen.add(k); edges.push([a, b]); } }
  }
  const st = wp.begin({ name: "t" });
  st.addAsset("definitions", D, { name: "t" });
  const extra = (kind: string) => (s.cols ?? []).filter((c) => c.kind === kind).map((c) => ({ info: { name: c.name, type: c.type, ...(c.width ? { width: c.width } : {}), ...(c.has ? { optional: true } : {}) }, data: c.type === "u8" || c.type === "bool" ? Uint8Array.from(c.data) : Int32Array.from(c.data), ...(c.has ? { has: Uint8Array.from(c.has) } : {}) }));
  st.addGeometryKind(D, "point", s.pts.length || pos.length / 3, [{ info: { name: "position", type: s.posType ?? "i32", width: 3 }, data: s.posType === "f64" ? Float64Array.from(pos) : Int32Array.from(pos) }, ...extra("point")]);
  st.addGeometryKind(D, "corner", corners.length, [{ info: { name: "point", type: "i32" }, data: Int32Array.from(corners) }, ...extra("corner")]);
  st.addGeometryKind(D, "face", s.faces.length, [{ info: { name: "corner_end", type: "i32" }, data: Int32Array.from(ends) }, ...extra("face")]);
  st.addGeometryKind(D, "edge", edges.length, [{ info: { name: "point", type: "i32", width: 2 }, data: Int32Array.from(edges.flat()) }, ...extra("edge")]);
  if (s.unit !== null) st.setNote(D, "geometry", { "unit.point.position": s.unit ?? "1e-6 m" });
  st.commit();
  return { wp, D, geo: () => wp.asset(D)!.geometry! };
}
/** 边表里第几行是这两个点。 */
const edgeRow = (edges: number[][], a: number, b: number): number => edges.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));

/** 第 2 条那一份：一圈六张三角的扇（中心抬高 0.1 m，相邻夹角远小于 30°）+ 往下折 60° 的四边形 + 藏着的三角 + 一条三张面共用的边 + 一条不在面上的线。 */
function handCase(): { shape: Shape; edges: number[][] } {
  const ring = [0, 1, 2, 3, 4, 5].map((k) => [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3), 0]);
  const pts = [[0, 0, 0.1], ...ring];   // 0 = 中心，1..6 = 一圈
  const fold = [-0.433, 0.25, -0.866];
  pts.push([0.25, 0.433, 1]);                                                        // 7：竖着的鳍
  pts.push([pts[4][0] + fold[0], pts[4][1] + fold[1], fold[2]], [pts[3][0] + fold[0], pts[3][1] + fold[1], fold[2]]);   // 8、9：折下去的四边形
  pts.push([0, -1.5, 0]);                                                            // 10：藏着的三角
  pts.push([2, 2, 0], [2, 3, 0]);                                                    // 11、12：一条线
  const faces = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 6], [0, 6, 1], [0, 7, 2], [4, 3, 9, 8], [6, 5, 10]];
  const edges: number[][] = [];
  const seen = new Set<string>();
  for (const f of faces) for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length], k = a < b ? `${a},${b}` : `${b},${a}`; if (!seen.has(k)) { seen.add(k); edges.push([a, b]); } }
  edges.splice(edgeRow(edges, 2, 3), 1);   // 一条面上的边不进边表：补在后面
  edges.push([11, 12]);
  const mark = (pairs: number[][]): number[] => edges.map(([a, b]) => (pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a)) ? 1 : 0));
  const cols: Col[] = [
    { kind: "edge", name: "sharp_edge", type: "u8", data: mark([[0, 1], [0, 4]]) },        // 两条手标的棱把扇切成两半
    { kind: "edge", name: "smooth", type: "bool", data: mark([[0, 5]]) },                 // 手标平滑：hard 时也平滑
    { kind: "edge", name: "soft", type: "u8", data: mark([[1, 2]]) },
    { kind: "edge", name: "hide_edge", type: "u8", data: mark([[6, 1]]) },
    { kind: "edge", name: "uv_seam", type: "u8", data: mark([[0, 3], [3, 4]]) },
    { kind: "face", name: "material_slot", type: "i32", data: [0, 0, 0, 0, 0, 0, 0, 1, 0], has: [1, 1, 1, 1, 1, 1, 0, 1, 0] },
    { kind: "face", name: "hide_poly", type: "u8", data: [0, 0, 0, 0, 0, 0, 0, 0, 1] },
  ];
  return { shape: { pts, faces, edges, cols }, edges };
}

const SAMPLES = await samples();

describe("第六刀第二段：显示几何（第七节第 1–5、19 条）", () => {
  it("第 1 条：每个自由建模的定义和老的那条线一样（三角形按槽一袋、位置单精度逐位、法线 1e-6；线一袋、两端逐位、flag / seam、方向 1e-6）", () => {
    let defs = 0;
    const c = { tris: 0, lines: 0, flipped: 0 }, bad: string[] = [];
    for (const s of SAMPLES) for (const def of s.doc.definitions) {
      if (def.kind !== "mesh") continue;
      const a = s.wp.asset(def.guid);
      if (!a?.geometry || a.property("definition_type") !== "mesh") { bad.push(`${s.name} ${def.name}: not a mesh asset`); continue; }
      defs++;
      bad.push(...diffOld(a.geometry, a.property("smooth_default"), `${s.name} ${def.name}`, c));
    }
    eq(bad.slice(0, 8).join("\n"), "");
    assert(defs >= 3 && c.tris > 0 && c.lines > 0, `定义 ${defs} 三角 ${c.tris} 线 ${c.lines}`);
    console.log(`    [第 1 条] 自由建模的定义 ${defs} 个、三角 ${c.tris}、线 ${c.lines}、两端先后和老的反着的 ${c.flipped}`);
  });

  it("第 2 条：手搭的一份，四种 smooth_default 都和老的那条线一样；扇被两条棱切开、hard 下手标平滑照样平滑", () => {
    const { shape, edges } = handCase();
    const { geo } = build(shape);
    for (const sd of [undefined, { mode: "angle", angle: 30 }, { mode: "hard", angle: 30 }, { mode: "smooth", angle: 30 }] as (Json | undefined)[]) eq(diffOld(geo(), sd, JSON.stringify(sd) ?? "absent").join("\n"), "");
    const g = drawn(displayGeometry(geo(), { mode: "angle", angle: 30 }));
    eq(g.groups.map((x) => x.slot).join(","), "-1,0,1");   // 鳍没有槽；藏着的那张不出
    eq(g.tris.count, 3 * (6 + 1 + 2));
    const F = attr(g.lines, "flag"), S = attr(g.lines, "seam");
    eq(g.lines.count, edges.length - 1 + 1);   // 藏着的边不出；补在后面的一条
    const flags = Array.from(F), seams = Array.from(S).reduce((x, y) => x + y, 0);
    assert(flags.includes(3) && flags.includes(0) && flags.some((x) => x >= 10), `flag ${flags}`);
    eq(seams, 2);
    // 中心点在第一张扇（0,1,2）和第四张（0,4,5）上的法线不一样：被两条棱切成两个扇
    const N = attr(g.tris, "normal"), P = attr(g.tris, "position");
    const centerNormals = new Set<string>();
    for (let v = 0; v < g.tris.count; v++) if (P[3 * v] === 0 && P[3 * v + 1] === 0 && Math.abs(P[3 * v + 2] - 0.1) < 1e-12) centerNormals.add(`${N[3 * v].toFixed(5)},${N[3 * v + 1].toFixed(5)}`);
    assert(centerNormals.size >= 3, `中心点的法线只有 ${centerNormals.size} 种`);
  });

  it("第 3 条：死行——死的面不出三角、死的边不出线；活的面用死角 / 死点、活的边用死点 = 读不懂", () => {
    const sq = { pts: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [2, 0, 0], [2, 1, 0]], faces: [[0, 1, 2, 3], [1, 4, 5, 2]] };
    const kill = (kind: string, rows: number[]) => { const b = build(sq); const st = b.wp.begin({ name: "k" }); st.removeRows(b.D, kind, rows); st.commit(); return displayGeometry(b.geo(), undefined); };
    const full = drawn(displayGeometry(build(sq).geo(), undefined));
    const noFace = drawn(kill("face", [1]));
    eq(noFace.tris.count, full.tris.count / 2);
    const noEdge = drawn(kill("edge", [0]));
    eq(noEdge.lines.count, full.lines.count);   // 表里死了的那条，面还用着它 = 补在后面（没标）
    const deadCorner = kill("corner", [5]);
    eq(deadCorner.kind === "unreadable" ? deadCorner.detail : "drawn", "face 1 uses dead corner 5");
    const deadPoint = kill("point", [4]);
    eq(deadPoint.kind === "unreadable" ? deadPoint.detail : "drawn", "face 1 uses dead point 4");
    const line = build({ pts: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [5, 5, 5], [6, 6, 6]], faces: [[0, 1, 2]], edges: [[0, 1], [1, 2], [2, 0], [2, 3]] });   // 点 4 垫在后面：删最后一行会让行数变短
    const st = line.wp.begin({ name: "k" }); st.removeRows(line.D, "point", [3]); st.commit();
    const r = displayGeometry(line.geo(), undefined);
    eq(r.kind === "unreadable" ? r.detail : "drawn", "edge 3 uses dead point 3");
    const st2 = line.wp.begin({ name: "k2" }); st2.removeRows(line.D, "edge", [3]); st2.commit();
    eq(drawn(displayGeometry(line.geo(), undefined)).lines.count, 3);   // 死的边不出线
  });

  it("第 4 条：认不出的和坏的输入——不抛、不卡、说是哪一样", () => {
    const tri = { pts: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, 2]] };
    const why = (r: DisplayResult): string => (r.kind === "unreadable" ? r.detail : "drawn");
    eq(why(displayGeometry(build({ ...tri, unit: "1e-3 m" }).geo(), undefined)), "point.position unit is not 1e-6 m");
    eq(why(displayGeometry(build({ ...tri, unit: null }).geo(), undefined)), "point.position unit is not 1e-6 m");
    for (const sd of [{ mode: "fuzzy", angle: 30 }, { mode: "angle" }, "smooth", { mode: "angle", angle: "30" }] as Json[]) eq(why(displayGeometry(build(tri).geo(), sd)).startsWith("smooth_default is not"), true);
    // 缺必须的列：拿一个只少一样的假 Geometry（接口就这几个问法）
    const real = build(tri).geo();
    const without = (kind: string, name: string): Geometry => ({ note: real.note, kinds: () => real.kinds(), rows: (k) => real.rows(k), alive: (k, r) => real.alive(k, r), columns: (k) => real.columns(k).filter((c) => !(k === kind && c.name === name)), column: (k, n) => real.column(k, n), has: (k, n) => real.has(k, n) });
    const lacking = (kind: string, name: string): MeshTables => { const t = asDisplay(real); return { ...t, columns: (k) => t.columns(k).filter((c) => !(k === kind && c.name === name)) }; };
    for (const [k, c] of [["point", "position"], ["corner", "point"], ["corner", "face"], ["corner", "next"], ["face", "corner"], ["edge", "point"]]) eq(why(display(lacking(k, c), undefined)), `no ${k}.${c}`);   // 第二十七刀甲：六列
    // 第二十四刀：corner.point / edge.point 不是指着 point 的行号列 = 读不懂（不经上面那层标注）
    const unmarked: MeshTables = { ...asDisplay(real), columns: (k) => real.columns(k).map((c) => ({ name: c.name, width: c.width, type: k === "point" && c.name === "position" ? "f64" : (c.type as string) })) };   // 第二十七刀甲：只有位置是双精度，行号一列都没标
    eq(why(display(unmarked, undefined)), "corner.point is not a row-number column of point");
    const markOnly = (kind: string, of: string): MeshTables => ({ ...asDisplay(real), columns: (k) => asDisplay(real).columns(k).map((c) => (c.name === "point" && (k === "corner" || k === "edge") ? (k === kind ? { ...c, of } : c) : c)) });
    eq(why(display(markOnly("edge", "corner"), undefined)), "edge.point is not a row-number column of point");
    eq(why(display(markOnly("corner", "face"), undefined)), "corner.point is not a row-number column of point");
    // 编号越界（第二十七刀甲：face.corner_end 退役，「往回走、负的、超出角数」那三条跟着拿掉；面和角之间的坏法原在 test/mesh-read.test.ts，第三十刀删了，现在由 mesh.* 的公共随机走每一下用 lib/mesh 认）
    eq(why(displayGeometry(build({ ...tri, faces: [[0, 1, 9]] }).geo(), undefined)), "corner 2 points at point 9, which does not exist");
    eq(why(displayGeometry(build({ ...tri, edges: [[0, 1], [1, 2], [2, 7]] }).geo(), undefined)), "edge 2 has endpoint 7, which does not exist");
    // 不是有限的坐标（双精度的位置列才放得下）
    // 不是有限的坐标：工件自己的进门检查就拒 NaN，这里拿假 Geometry 换掉位置那一列（显示几何不信上游一定查过）
    for (const bad of [NaN, Infinity, -Infinity]) {
      const pos = Float64Array.from([0, 0, 0, 1e6, bad, 0, 0, 1e6, 0]);
      eq(why(displayGeometry({ ...without("", ""), column: (k, n) => (k === "point" && n === "position" ? pos : real.column(k, n)) }, undefined)), "point 1 has a coordinate that is not a finite number");
    }
    // 少于三个角 / 面积是零：只跳过那一张
    const skip = drawn(displayGeometry(build({ pts: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [2, 0, 0], [3, 0, 0]], faces: [[0, 1, 2], [3, 4], [1, 3, 4]] }).geo(), undefined));
    eq(skip.tris.count, 3);
    // 太大：说个数的那一问就够大（不真开内存）
    const huge: Geometry = { ...without("", ""), rows: (k) => (k === "point" ? 2 ** 30 : real.rows(k)) };
    eq(why(displayGeometry(huge, undefined)), "too large");
  });

  it("第 5 条：不留东西——两次交回的数组不是同一个；改了交回去的，下一次照旧", () => {
    const { geo } = build(handCase().shape);
    const a = drawn(displayGeometry(geo(), { mode: "angle", angle: 30 })), b = drawn(displayGeometry(geo(), { mode: "angle", angle: 30 }));
    for (const n of ["position", "normal"]) assert(a.tris.attributes[n].array !== b.tris.attributes[n].array, n);
    for (const n of ["a", "b", "w1", "w2", "flag", "seam"]) assert(a.lines.attributes[n].array !== b.lines.attributes[n].array, n);
    const snap = (g: PoolGeometry): string => JSON.stringify([Array.from(g.tris.attributes.position.array), Array.from(g.tris.attributes.normal.array), ...["a", "b", "w1", "w2", "flag", "seam"].map((n) => Array.from(g.lines.attributes[n].array)), g.groups]);
    const before = snap(b);
    a.tris.attributes.position.array.fill(7); a.tris.attributes.normal.array.fill(7); a.lines.attributes.a.array.fill(7); a.lines.attributes.flag.array.fill(7);
    eq(snap(drawn(displayGeometry(geo(), { mode: "angle", angle: 30 }))), before);
    eq(a.tris.attributes.position.array instanceof Float64Array && a.lines.attributes.a.array instanceof Float64Array && a.tris.attributes.normal.array instanceof Float32Array && a.lines.attributes.w1.array instanceof Float32Array, true);
  });

  it("第 19 条：1000 米外一个点和离它 1 微米的点：交回的差是 1 微米（±1e-3 微米）；单精度里两者分不出", () => {
    const { geo } = build({ pts: [], posRaw: [1e9, 0, 0, 1e9 + 1, 0, 0, 1e9, 1e6, 0], faces: [[0, 1, 2]] });
    const g = drawn(displayGeometry(geo(), undefined)), P = g.tris.attributes.position.array;
    const xs = [P[0], P[3], P[6]].sort((x, y) => x - y);
    const d = xs[2] - xs[0];
    assert(Math.abs(d - 1e-6) <= 1e-9, `差 ${d}`);
    eq(f32(xs[0]) === f32(xs[2]), true);
  });
});
