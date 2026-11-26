// test/kernel-bridge.test.ts —— 大刀第二十九刀：老的自由建模内核接到新的表上（施工单 ai-docs/20261121-big-knife-workorder.md「第二十九刀」第 3 节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十九刀）。三类：会让文档不对的、行号不白换、公共的随机走。守卫在 workpiece-view-imports-guard.test.ts。
// 只经公开的面：文件库造工件、src/freeform/kernel-bridge.ts 的两个出口、老内核和它的操作（src/mesh/）、lib/mesh 的 readMesh。
import { describe, it, eq, assert } from "./runner.mjs";
import { create } from "../lib/catsup-file/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, type Document, type Registration } from "../lib/document/index.ts";
import type { AssetWriter } from "../lib/asset-workpiece/index.ts";
import type { Call, ColumnInit } from "../lib/undo/index.ts";
import { readMesh, meshTablesOf } from "../lib/mesh/index.ts";
import { loadKernel, writeBack, type KernelWork } from "../src/freeform/kernel-bridge.ts";
import type { MeshKernel } from "../src/mesh/mesh-kernel.ts";
import { extrudeAndOffset } from "../src/mesh/ops/extrude.ts";
import { loopCut } from "../src/mesh/ops/loopcut.ts";
import { splitFaceAlong } from "../src/mesh/ops/split.ts";
import { bevelEdges } from "../src/mesh/ops/bevel.ts";
import { deleteFaces } from "../src/mesh/ops/delete.ts";
import { mergeVerts } from "../src/mesh/ops/merge.ts";
import { moveVerts, setFaceMaterial } from "../src/mesh/ops/geometry.ts";
import { HIDE_EDGE, SHARP_EDGE, SMOOTH, SOFT, UV_SEAM, edgeMark, faceHidden, faceMaterial } from "../src/mesh/reserved-columns.ts";
import { walkDocument } from "./document-walk-kit.ts";
import { gid, opts } from "./catsup-file-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const G = gid(1);
const ix = (name: string, of: string, data: number[], width = 1): ColumnInit => ({ spec: { name, type: "index", of, width, optional: true }, data, has: new Array(data.length / width).fill(1) });

// ---- 样本：一个 1 m 的方块（八个点、六张面、十二条边）+ 一条裸线（两个点）+ 标记、材质槽、点上一列不认识的 label
const PTS = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], [2, 2, 2], [3, 2, 2]];
const RINGS = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
function edgesOf(rings: number[][]): number[][] {
  const seen = new Set<string>(), out: number[][] = [];
  for (const r of rings) r.forEach((a, i) => { const b = r[(i + 1) % r.length], k = a < b ? `${a},${b}` : `${b},${a}`; if (!seen.has(k)) { seen.add(k); out.push([a, b]); } });
  return out;
}
interface Extra { readonly pointCols?: readonly ColumnInit[]; readonly edgeCols?: (n: number) => readonly ColumnInit[]; readonly cornerCols?: (n: number) => readonly ColumnInit[]; readonly onlyWire?: boolean }
function cube(extra: Extra = {}) {
  const f = create(opts(), { conventions: { unit: "m" }, writtenBy: "kernel-bridge.test" }), aw = f.workpiece;
  const cp: number[] = [], cf: number[] = [], cn: number[] = [], fc: number[] = [];
  RINGS.forEach((r, k) => { const s = cp.length; fc.push(s); r.forEach((p, i) => { cp.push(p); cf.push(k); cn.push(s + ((i + 1) % r.length)); }); });
  const E = extra.onlyWire ? [[8, 9]] : [...edgesOf(RINGS), [8, 9]];
  const x = aw.gestures.begin({ label: "造", direct: true });
  aw.writer.add(x.pass, G, "definitions", { name: "m" });
  aw.writer.addTable(x.pass, G, "point", PTS.length, [{ spec: { name: "position", type: "f64", width: 3 }, data: PTS.flat().map((v) => v * 1e6) },
    { spec: { name: "label", type: "i32", optional: true }, data: PTS.map((_, i) => 100 + i), has: PTS.map(() => 1) }, ...(extra.pointCols ?? [])]);
  aw.writer.addTable(x.pass, G, "corner", cp.length, [ix("point", "point", cp), ix("face", "face", cf), ix("next", "corner", cn), ...(extra.cornerCols?.(cp.length) ?? [])]);
  aw.writer.addTable(x.pass, G, "face", RINGS.length, [ix("corner", "corner", fc),
    { spec: { name: "material_slot", type: "i32", optional: true }, data: [0, 2, 0, 0, 0, 0], has: [0, 1, 0, 0, 0, 0] },
    { spec: { name: "hide_poly", type: "bool", optional: true }, data: new Array(6).fill(0), has: new Array(6).fill(0) }]);
  const sharp = E.map((e) => (J(e) === "[4,5]" ? 1 : 0));
  aw.writer.addTable(x.pass, G, "edge", E.length, [ix("point", "point", E.flat(), 2), { spec: { name: "sharp_edge", type: "bool", optional: true }, data: sharp, has: sharp }, ...(extra.edgeCols?.(E.length) ?? [])]);
  aw.writer.setTableNote(x.pass, G, "unit.point.position", "1e-6 m");
  x.commit();
  return { f, aw };
}
type AW = ReturnType<typeof cube>["aw"];
const load = (aw: AW): KernelWork => { const r = loadKernel(aw.reader, G); if (r.kind !== "loaded") throw new Error(`loadKernel: ${r.detail}`); return r.work; };

/** 一份内核照「看得见的样子」写成字（和号无关）：每张面那一圈点的位置（从最小的那个点起）+ 面上的两列；每条边两头的位置 + 五个标记 + 是不是裸线。 */
function describeKernel(k: MeshKernel): string {
  const p = (v: number) => [k.pos[3 * v], k.pos[3 * v + 1], k.pos[3 * v + 2]].map((x) => x.toFixed(8)).join(" ");
  const faces = k.faces().map((f) => {
    const r = k.faceVerts(f).map(p), i = r.indexOf([...r].sort()[0]);
    return `${[...r.slice(i), ...r.slice(0, i)].join(" | ")} :: ${faceHidden(k, f)} ${faceMaterial(k, f)}`;
  }).sort();
  const edges = k.edges().map((e) => `${[p(k.edgeA[e]), p(k.edgeB[e])].sort().join(" — ")} :: ${[SHARP_EDGE, SMOOTH, SOFT, HIDE_EDGE, UV_SEAM].map((d) => (edgeMark(k, e, d) ? 1 : 0)).join("")} ${k.eFaces(e).length ? "" : "wire"}`).sort();
  const points = k.verts().map(p).sort();
  return J({ points, faces, edges });
}
/** 表的整个样子（end、活行、每一列的数和「有没有」）：撤销之后比。 */
function look(aw: AW): string {
  return J(["point", "corner", "face", "edge"].map((d) => { const t = aw.reader.table(G, d)!; return [t.end, Array.from({ length: t.end }, (_, r) => t.alive(r)), t.columns().map((c) => [c.name, Array.from(t.column(c.name)), t.has(c.name) ? Array.from(t.has(c.name)!) : null])]; }));
}
/** 写的面套一层：数写的调用（加行、删行、写格、清格、加列）。 */
function counting(w: AssetWriter): { writer: AssetWriter; calls: string[] } {
  const calls: string[] = [];
  const writer = new Proxy(w, { get(target, key) {
    const v = Reflect.get(target, key, target);
    if (key !== "table") return typeof v === "function" ? v.bind(target) : v;
    return (g: string, d: string) => {
      const t = target.table(g, d);
      return t && new Proxy(t, { get(tt, kk) {
        const f = Reflect.get(tt, kk, tt);
        if (typeof f !== "function") return f;
        return (...a: unknown[]) => { if (["addRows", "removeRows", "set", "setHas", "addColumn"].includes(String(kk))) calls.push(`${d}.${String(kk)}${kk === "set" || kk === "setHas" ? `(${String(a[1])}×${(a[2] as ArrayLike<number>).length})` : ""}`); return f.apply(tt, a); };
      } });
    };
  } }) as AssetWriter;
  return { writer, calls };
}
/** 内核的号：读进来时表里第 row 行的那个。 */
const kid = (w: KernelWork, d: "point" | "face" | "edge", row: number): number => {
  const n = d === "point" ? w.kernel.pos.length / 3 : 1e6;
  for (let i = 0; i < n; i++) if (w.rowAtLoad(d, i) === row) return i;
  throw new Error(`no kernel ${d} for row ${row}`);
};
/** 每张活着的面（按行号）：它的角的行号照先后。 */
function ringsByRow(aw: AW): Map<number, string> {
  const t = meshTablesOf(aw.reader, G), m = readMesh(t), out = new Map<number, string>();
  if (m.kind !== "mesh") throw new Error(m.detail);
  for (let f = 0; f < t.rows("face"); f++) if (t.alive("face", f)) out.set(f, Array.from(m.rings.corners.subarray(m.rings.start[f], m.rings.start[f + 1])).join(","));
  return out;
}

// ---- 第 3 节第一类：会让文档不对的
describe("第二十九刀：读进来、写回去", () => {
  it("读进来不做任何事就写回 = 一格都没写；读进来的样子对（十个点、六张面、十三条边、一条裸线、标记、材质槽）", () => {
    const { aw } = cube(), w = load(aw), k = w.kernel;
    eq(J([k.verts().length, k.faces().length, k.edges().length, k.elementCounts().wires]), "[10,6,13,1]");
    eq(faceMaterial(k, kid(w, "face", 1)), 2, "材质槽 2"); eq(faceMaterial(k, kid(w, "face", 0)), -1, "空着 = −1");
    eq(edgeMark(k, k.edgeOf(kid(w, "point", 4), kid(w, "point", 5)), SHARP_EDGE), true, "棱");
    eq(k.pos[3 * kid(w, "point", 9)], 3, "微米 → 米");
    eq(J(k.check()), "[]", "老内核自己查：没毛病");
    eq(k.isWire(k.edgeOf(kid(w, "point", 8), kid(w, "point", 9))), true, "8—9 是裸线");
    const before = look(aw), x = aw.gestures.begin({ label: "写回", direct: true }), c = counting(aw.writer);
    writeBack(c.writer, x.pass, G, w);
    eq(J(c.calls), "[]", "一格都没写"); x.commit();
    eq(look(aw), before);
  });
  it("边表里只有裸线那一行（面的边都是环推出来的）：不动就写回 = 一格没写；挤出之后只给新边加行，再读进来和副本一样", () => {
    const { aw } = cube({ onlyWire: true });
    let w = load(aw);
    eq(J([w.kernel.edges().length, w.kernel.elementCounts().wires]), "[13,1]");
    let x = aw.gestures.begin({ label: "写回", direct: true }), c = counting(aw.writer);
    writeBack(c.writer, x.pass, G, w); x.commit();
    eq(J(c.calls), "[]", "一格没写");
    w = load(aw);
    extrudeAndOffset(w.kernel, { faces: [kid(w, "face", 1)] }, { x: 0, y: 0, z: 0.5 });
    const want = describeKernel(w.kernel);
    x = aw.gestures.begin({ label: "挤出", direct: true }); writeBack(aw.writer, x.pass, G, w); x.commit();
    eq(aw.reader.table(G, "edge")!.end, 1 + 8, "新边 8 条（四条竖的 + 新顶面四条）各一行，原来顶面那四条还是环推出来的");
    eq(describeKernel(load(aw).kernel), want);
  });
  it("挪一个点 = 只写那一个点的位置（米 × 1e6）", () => {
    const { aw } = cube(), w = load(aw);
    moveVerts(w.kernel, [{ v: kid(w, "point", 6), to: { x: 1.25, y: 1, z: 1 } }]);
    const x = aw.gestures.begin({ label: "挪", direct: true }), c = counting(aw.writer);
    writeBack(c.writer, x.pass, G, w); x.commit();
    eq(J(c.calls), J(["point.set(position×1)"]));
    eq(aw.reader.table(G, "point")!.column("position")[18], 1250000);
  });

  const OPS: readonly [string, (w: KernelWork) => void][] = [
    ["挤出（顶面往上 0.5 m）", (w) => { extrudeAndOffset(w.kernel, { faces: [kid(w, "face", 1)] }, { x: 0, y: 0, z: 0.5 }); }],
    ["环切（过 0—1 那条边的一圈）", (w) => { loopCut(w.kernel, w.kernel.edgeOf(kid(w, "point", 0), kid(w, "point", 1))); }],
    ["刀（顶面沿 4—6 切开）", (w) => { splitFaceAlong(w.kernel, kid(w, "face", 1), kid(w, "point", 4), kid(w, "point", 6)); }],
    ["倒角（4—5 那条边）", (w) => { bevelEdges(w.kernel, [w.kernel.edgeOf(kid(w, "point", 4), kid(w, "point", 5))], 0.1, 2); }],
    ["删面（顶面）", (w) => { deleteFaces(w.kernel, [kid(w, "face", 1)]); }],
    ["合并点（4、5）", (w) => { mergeVerts(w.kernel, [kid(w, "point", 4), kid(w, "point", 5)]); }],
    ["造面（删掉顶面再造回来，换个材质）", (w) => { deleteFaces(w.kernel, [kid(w, "face", 1)]); const f = w.kernel.addFace([4, 5, 6, 7].map((p) => kid(w, "point", p)), { kind: "grown" }); setFaceMaterial(w.kernel, [f], 3); }],
  ];
  for (const [name, op] of OPS) it(`${name}：写回、落定过（index 规矩）、再读进来和副本一样；没碰到的点、边、面、角行号不变；撤销 = 表回到原样`, () => {
    const { aw } = cube(), w = load(aw), k = w.kernel, before = look(aw), ringsBefore = ringsByRow(aw);
    const vAt = new Map(k.verts().map((v) => [v, J([k.pos[3 * v], k.pos[3 * v + 1], k.pos[3 * v + 2]])]));
    const fAt = new Map(k.faces().map((f) => [f, J(k.faceVerts(f))]));
    const eAt = new Map(k.edges().map((e) => [e, J([k.edgeA[e], k.edgeB[e]])]));
    op(w);
    const want = describeKernel(k);
    const x = aw.gestures.begin({ label: name, direct: true });
    writeBack(aw.writer, x.pass, G, w);
    x.commit();   // 规矩 index 在这里查
    const again = load(aw);
    eq(describeKernel(again.kernel), want, "再读进来和副本一样");
    // 行号不白换
    const pos = aw.reader.table(G, "point")!.column("position"), ep = aw.reader.table(G, "edge")!.column("point"), ringsAfter = ringsByRow(aw);
    let pts = 0, fs = 0, es = 0;
    for (const [v, p] of vAt) if (k.hasV(v) && J([k.pos[3 * v], k.pos[3 * v + 1], k.pos[3 * v + 2]]) === p) {
      const r = w.rowAtLoad("point", v); pts++;
      eq(J([aw.reader.table(G, "point")!.alive(r), pos[3 * r] / 1e6, pos[3 * r + 1] / 1e6, pos[3 * r + 2] / 1e6]), J([true, ...JSON.parse(p)]), `点 ${v}（第 ${r} 行）`);
    }
    for (const [f, ring] of fAt) if (k.hasF(f) && J(k.faceVerts(f)) === ring) {
      const r = w.rowAtLoad("face", f); fs++;
      eq(ringsAfter.get(r), ringsBefore.get(r), `面 ${f}（第 ${r} 行）的角`);
    }
    for (const [e, ends] of eAt) if (k.hasE(e) && J([k.edgeA[e], k.edgeB[e]]) === ends) {
      const r = w.rowAtLoad("edge", e), [a, b] = JSON.parse(ends) as number[]; es++;
      eq(J([ep[2 * r], ep[2 * r + 1]].sort()), J([w.rowAtLoad("point", a), w.rowAtLoad("point", b)].sort()), `边 ${e}（第 ${r} 行）`);
    }
    assert(pts > 0 && fs > 0 && es > 0, `没碰到的都查到了一些：点 ${pts}、面 ${fs}、边 ${es}`);
    aw.history.undo();
    eq(look(aw), before, "撤销 = 表回到原样");
  });

  for (const [d, extra] of [["point", { pointCols: [{ spec: { name: "weight", type: "f64" }, data: PTS.map(() => 1) }] }], ["edge", { edgeCols: (n: number) => [{ spec: { name: "weight", type: "f64" }, data: new Array(n).fill(1) }] }]] as const)
  it(`不认识、又不可以空着的列（${d}.weight）：这一次要加行 = 抛，表一格没动；不加行 = 照写`, () => {
    const { aw } = cube(extra as Extra);
    let w = load(aw);
    extrudeAndOffset(w.kernel, { faces: [kid(w, "face", 1)] }, { x: 0, y: 0, z: 0.5 });
    let x = aw.gestures.begin({ label: "挤出", direct: true }), c = counting(aw.writer);
    let e: unknown = null; try { writeBack(c.writer, x.pass, G, w); } catch (err) { e = err; }
    assert(e !== null && new RegExp(`${d}\\.weight cannot be empty`).test(String(e)), String(e));
    eq(J(c.calls), "[]", "抛了：一格没写"); x.cancel();
    w = load(aw); moveVerts(w.kernel, [{ v: kid(w, "point", 6), to: { x: 2, y: 2, z: 2 } }]);
    x = aw.gestures.begin({ label: "挪", direct: true }); writeBack(aw.writer, x.pass, G, w); x.commit();
    eq(aw.reader.table(G, d)!.column("weight")[6], 1, "不认识的列原样留着");
  });
  it("角上有别的列（贴图坐标那一类）：环变了 = 抛、一格没写；环没变（挪点、改材质）= 照写，那一列原样留着", () => {
    const uv = (n: number): ColumnInit[] => [{ spec: { name: "uv", type: "f64", width: 2, optional: true }, data: Array.from({ length: 2 * n }, (_, i) => i / 10), has: new Array(n).fill(1) }];
    const { aw } = cube({ cornerCols: uv });
    let w = load(aw);
    loopCut(w.kernel, w.kernel.edgeOf(kid(w, "point", 0), kid(w, "point", 1)));
    let x = aw.gestures.begin({ label: "环切", direct: true }), c = counting(aw.writer);
    let e: unknown = null; try { writeBack(c.writer, x.pass, G, w); } catch (err) { e = err; }
    assert(e !== null && /corners changed, but corners also carry uv/.test(String(e)), String(e));
    eq(J(c.calls), "[]", "抛了：一格没写"); x.cancel();
    w = load(aw); moveVerts(w.kernel, [{ v: kid(w, "point", 6), to: { x: 2, y: 2, z: 2 } }]); setFaceMaterial(w.kernel, [kid(w, "face", 2)], 1);
    const uvBefore = J(Array.from(aw.reader.table(G, "corner")!.column("uv")));
    x = aw.gestures.begin({ label: "挪", direct: true }); writeBack(aw.writer, x.pass, G, w); x.commit();
    eq(J(Array.from(aw.reader.table(G, "corner")!.column("uv"))), uvBefore);
    eq(aw.reader.table(G, "face")!.column("material_slot")[2], 1);
  });
  it("变回缺省值的格写成空着；读不了的（面不到三个不同的点）交回原因、不抛", () => {
    const { aw } = cube(), w = load(aw);
    setFaceMaterial(w.kernel, [kid(w, "face", 1)], -1);
    const x = aw.gestures.begin({ label: "清", direct: true }), c = counting(aw.writer);
    writeBack(c.writer, x.pass, G, w); x.commit();
    eq(J(c.calls), J(["face.setHas(material_slot×1)"]));
    eq(aw.reader.table(G, "face")!.has("material_slot")![1], 0);
    const y = aw.gestures.begin({ label: "坏", direct: true });
    aw.writer.table(G, "corner")!.set(y.pass, "point", [1], [0]); y.commit();   // 底面两个角都在点 0
    const r = loadKernel(aw.reader, G);
    assert(r.kind === "unreadable" && /face 0: the old kernel needs at least 3 corners on different points/.test(r.detail), J(r));
  });
});

// ---- 第 3 节第三类：公共的随机走里加一条「随机挑一种老内核的操作跑一下再写回」
const RAN = { written: 0, refused: 0 };
const OP_NAMES = ["extrude", "loopcut", "knife", "bevel", "delete", "merge", "move", "material"] as const;
const BRIDGE_REG: Registration = {
  name: "test-bridge",
  commands: (reg) => {
    reg.define({ name: "testBridge.setUp", tier: "low", doc: "Test only: gives an asset a cube mesh.", params: { guid: { shape: { kind: "guid" }, doc: "Asset." } },
      run(w, p, a) {
        const g = a.guid as string, cp: number[] = [], cf: number[] = [], cn: number[] = [], fc: number[] = [];
        RINGS.forEach((r, k) => { const s = cp.length; fc.push(s); r.forEach((q, i) => { cp.push(q); cf.push(k); cn.push(s + ((i + 1) % r.length)); }); });
        const E = edgesOf(RINGS);
        w.addTable(p, g, "point", 8, [{ spec: { name: "position", type: "f64", width: 3 }, data: PTS.slice(0, 8).flat().map((v) => v * 1e6) }]);
        w.addTable(p, g, "corner", cp.length, [ix("point", "point", cp), ix("face", "face", cf), ix("next", "corner", cn)]);
        w.addTable(p, g, "face", 6, [ix("corner", "corner", fc)]);
        w.addTable(p, g, "edge", E.length, [ix("point", "point", E.flat(), 2)]);
        w.setTableNote(p, g, "unit.point.position", "1e-6 m");
      } });
    reg.define({ name: "testBridge.op", tier: "low", doc: "Test only: runs one old-kernel op on a working copy and writes it back.",
      params: { guid: { shape: { kind: "guid" }, doc: "Asset." }, op: { shape: { kind: "json" }, doc: "Which op." }, pick: { shape: { kind: "json" }, doc: "Random picks." } },
      run(w, p, a) {
        const r = loadKernel(w, a.guid as string);
        if (r.kind !== "loaded") throw new Error(`testBridge.op: ${r.detail}`);
        const k = r.work.kernel, pick = a.pick as number[], at = (xs: number[], i: number) => xs[Math.floor(pick[i] * xs.length) % xs.length];
        const fs = k.faces(), es = k.edges(), vs = k.verts();
        if (!fs.length || !es.length) return;
        try {
          switch (a.op) {
            case "extrude": extrudeAndOffset(k, { faces: [at(fs, 0)] }, { x: 0, y: 0, z: 0.1 + pick[1] }); break;
            case "loopcut": loopCut(k, at(es, 0)); break;
            case "knife": { const f = at(fs, 0), ring = k.faceVerts(f); if (ring.length >= 4) splitFaceAlong(k, f, ring[0], ring[2]); break; }
            case "bevel": bevelEdges(k, [at(es, 0)], 0.05, 1); break;
            case "delete": deleteFaces(k, [at(fs, 0)]); break;
            case "merge": { const e = at(es, 0); mergeVerts(k, [k.edgeA[e], k.edgeB[e]]); break; }
            case "move": moveVerts(k, [{ v: at(vs, 0), to: { x: pick[1], y: pick[2], z: pick[3] } }]); break;
            default: setFaceMaterial(k, [at(fs, 0)], Math.floor(pick[1] * 4) - 1);
          }
        } catch { RAN.refused++; return; }   // 老内核拒了（非流形上环切之类）：副本不要了，表不动
        if (k.check().length) { RAN.refused++; return; }   // 老内核自己说副本坏了：同上
        writeBack(w, p, a.guid as string, r.work); RAN.written++;
      } });
  },
};
function maker(extra: readonly Registration[]): Document {
  let n = 0;
  return createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, ...extra, BRIDGE_REG] }, { conventions: {}, writtenBy: "kernel-bridge.test" });
}
describe("第二十九刀：公共的随机走", () => {
  it("加「随机挑一种老内核的操作跑一下再写回」：每一下 readMesh 认得出、再读进来读得进", () => {
    const seen = { mesh: 0, unreadable: 0, loaded: 0 };
    const calls = (d: Document, r: () => number): Call => {
      if (!d.reader.domains(G).includes("face")) return { name: "testBridge.setUp", args: { guid: G } };
      return { name: "testBridge.op", args: { guid: G, op: OP_NAMES[Math.floor(r() * OP_NAMES.length)], pick: [r(), r(), r(), r()] } };
    };
    const check = { name: "testBridgeRead", run: (d: Document) => {
      if (!d.reader.domains(G).includes("face")) return;
      const m = readMesh(meshTablesOf(d.reader, G)); seen[m.kind]++;
      if (m.kind === "mesh" && loadKernel(d.reader, G).kind === "loaded") seen.loaded++;
    } };
    const r = walkDocument({ make: maker, seeds: [1, 2, 3, 4, 5, 6], steps: 200, calls, actions: [check, check, check] });
    eq(r.steps, 1200);
    eq(seen.unreadable, 0, `每一下都认得出：${J(seen)}`);
    eq(seen.loaded, seen.mesh, `再读进来都读得进：${J(seen)}`);
    console.log(`      随机走：${J({ ...RAN, ...seen })}`);
    assert(RAN.written > 50 && seen.mesh > 10, `写回过的够多：${J({ ...RAN, ...seen })}`);
  });
});
