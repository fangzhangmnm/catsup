// test/workpiece-view.test.ts —— 第四刀第四段：显示用的网格（src/workpiece-view/display-mesh.ts）。施工单 ai-docs/20261120-knife4-run-through-workorder.md 第七节第 4、12 条。
// created 2026-11-20 by Claude Opus 5.5（Catsup小弟，第四刀第四段）
// 老的线 = 老文档里那个定义的网格体载荷 → kernelFromMeshDoc → MeshView（老的场景给网格体的显示契约就是它）→ buildFaceRec / buildEdgeRec；
// 新的线 = 转成工件 → displayMesh。老样本 = 冻样本里 v1 和最新那一格（第七节第 2 条那两个文件夹）；转换时跳过的不算。
import { describe, it, eq, assert } from "./runner.mjs";
import { open, type Geometry, type Guid, type Workpiece } from "../lib/workpiece/index.ts";
import { F_SOFT, F_WIRE } from "../src/mesh/edge-bits.ts";
import { CONTOUR_ONLY } from "../src/editor/profile-edges.ts";
import { displayMesh, materialOf } from "../src/workpiece-view/display-mesh.ts";
import { kernelFromMeshDoc } from "../src/mesh/mesh-doc.ts";
import { MeshView } from "../src/mesh/mesh-view.ts";
import { buildEdgeRec, buildFaceRec, type EdgeRec, type FaceRec } from "../src/editor/pool-mesh.ts";
import type { CatsupDocument, DefinitionDoc } from "../src/format/document.ts";
import type { Material } from "../src/scene/scene.ts";
import type { ProjectFile } from "../lib/file-format/index.ts";
import type { Sources } from "../lib/workpiece/index.ts";
// tools/ 里这几份经 node:crypto，类型检查不认：按字符串 import，类型写在这里（同 expansion.test.ts）。
type Legacy = { convertSources(): Sources; legacyToProject(b: Uint8Array): Promise<{ doc: CatsupDocument; f: ProjectFile }> };
type Shape = { points: number[]; faces: number[][][] };
const { convertSources, legacyToProject } = (await import("../tools/convert-legacy/run-workpiece.ts" as string)) as Legacy;
const { toWorkpiece } = (await import("../tools/convert-legacy/to-workpiece.ts" as string)) as { toWorkpiece(f: ProjectFile, o: { sources: Sources; writtenBy: string }): Promise<{ wp: Workpiece }> };
const { expandOld } = (await import("../tools/convert-legacy/expand.ts" as string)) as { expandOld(d: CatsupDocument): { shapes: Map<string, Shape | null> } };
const { isRealMaterial } = (await import("../tools/convert-legacy/builtins.ts" as string)) as { isRealMaterial(g: string | null | undefined): boolean };
const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string): Uint8Array };

const DIRS = ["v1", "v3.5.0-4.2.0-8.0.0-2.0.0-1.3.0-1.6.0-1.0.0-3.0.0-1.0.0-1.3.0-1.0.0"];
/** 两边都转得过来的老样本：老文档 + 工件。 */
async function samples(): Promise<{ name: string; doc: CatsupDocument; wp: Workpiece }[]> {
  const out: { name: string; doc: CatsupDocument; wp: Workpiece }[] = [];
  for (const dir of DIRS) for (const name of fs.readdirSync(`test/fixtures/format/${dir}`).filter((x) => /\.glb$/.test(x)).sort()) {
    try { const x = await legacyToProject(fs.readFileSync(`test/fixtures/format/${dir}/${name}`)); out.push({ name: `${dir}/${name}`, doc: x.doc, wp: (await toWorkpiece(x.f, { sources: convertSources(), writtenBy: "t" })).wp }); } catch { /* 转换时跳过的：第七节第 2 条点过名 */ }
  }
  return out;
}
const SAMPLES = await samples();

/** 工件里一份几何的点和每张面的圈（自由建模：面 → 角；硬表面：面 → 圈 → 角）。点 = 文件里的整数 × 1e-6（几何说明里写着 1e-6 m）。 */
function shapeOf(g: Geometry): Shape {
  const q = g.column("point", "position"), points = Array.from({ length: 3 * g.rows("point") }, (_, i) => q[i] * 1e-6);
  const cp = g.column("corner", "point"), faces: number[][][] = [];
  if (!g.kinds().includes("loop")) {
    const ce = g.column("face", "corner_end");
    for (let f = 0, at = 0; f < g.rows("face"); f++) { faces.push([Array.from({ length: ce[f] - at }, (_, i) => cp[at + i])]); at = ce[f]; }
  } else {
    const fe = g.column("face", "loop_end"), le = g.column("loop", "corner_end");
    for (let f = 0, li = 0, ci = 0; f < g.rows("face"); f++) { const loops: number[][] = []; for (; li < fe[f]; li++) { loops.push(Array.from({ length: le[li] - ci }, (_, i) => cp[ci + i])); ci = le[li]; } faces.push(loops); }
  }
  return { points, faces };
}

const bitsEq = (a: Float32Array, b: Float32Array): boolean => a.length === b.length && new Uint32Array(a.buffer, a.byteOffset, a.length).every((x, i) => x === new Uint32Array(b.buffer, b.byteOffset, b.length)[i]);
const near = (a: Float32Array, b: Float32Array, tol: number): boolean => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= tol);
const gid = (m: Material | null): string | null => (m ? m.guid : null);

/** 老的线：老定义的网格体载荷 → 网格体内核 → 显示契约 → 记录。材质：老槽号 → 老槽表 → 真材质的 GUID（内置的 = 没有材质，转换工具同样写成空槽）。 */
function oldRecords(def: DefinitionDoc): { faces: FaceRec[]; edges: EdgeRec[] } {
  const v = new MeshView(kernelFromMeshDoc(def.mesh!));
  const matOf = (s: number | undefined): Material | null => { if (s === undefined) return null; const g = def.materialSlots[s]; return isRealMaterial(g) ? { guid: g!, name: "", color: [0, 0, 0] } : null; };
  const faces: FaceRec[] = [], edges: EdgeRec[] = [];
  for (const f of v.faces()) { const r = buildFaceRec(v, f.id, matOf); if (r) faces.push(r); }
  for (const e of v.edges()) { const r = buildEdgeRec(v, e.id); if (r) edges.push(r); }
  return { faces, edges };
}
function newRecords(wp: Workpiece, g: Guid): ReturnType<typeof displayMesh> {
  const a = wp.asset(g)!;
  return displayMesh(a.geometry, a.property("smooth_default"), a.property("material_slots"), (m) => materialOf(wp, m));
}
/** 一张面不一样在哪（空 = 一样）。 */
function faceDiff(o: FaceRec, n: FaceRec): string {
  if (!bitsEq(o.pos, n.pos)) return "position";
  if (!near(o.nor, n.nor, 1e-6)) return "normal";
  if (gid(o.mF) !== gid(n.mF) || gid(o.mB) !== gid(n.mB)) return `material ${gid(o.mF)}/${gid(o.mB)} vs ${gid(n.mF)}/${gid(n.mB)}`;
  return "";
}
const ptEq = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean => a.x === b.x && a.y === b.y && a.z === b.z;
const edgeDiff = (o: EdgeRec, n: EdgeRec): string => (!ptEq(o.a, n.a) || !ptEq(o.b, n.b) ? "ends" : o.flag !== n.flag ? `flag ${o.flag} vs ${n.flag}` : o.loose !== n.loose ? "loose" : "");

describe("第四段：显示用的网格（第七节第 4、12 条）", () => {
  it("第 4 条：每个定义，工件里读出来的点和每张面的圈和 expandOld 交回的形状一样", () => {
    let defs = 0;
    const bad: string[] = [];
    for (const s of SAMPLES) {
      const { shapes } = expandOld(s.doc);
      for (const [g, old] of shapes) {
        const a = s.wp.asset(g);
        if (!a) { bad.push(`${s.name} ${g}: not in workpiece`); continue; }
        const geo = a.geometry, now = geo && geo.kinds().length ? shapeOf(geo) : null;
        if (!old || !old.faces.length) { if (now && now.faces.length) bad.push(`${s.name} ${g}: old has no geometry`); continue; }
        defs++;
        if (!now) { bad.push(`${s.name} ${g}: no geometry`); continue; }
        if (now.points.length !== old.points.length || now.points.some((x, i) => x !== old.points[i])) bad.push(`${s.name} ${g}: points`);
        else if (JSON.stringify(now.faces) !== JSON.stringify(old.faces)) bad.push(`${s.name} ${g}: faces`);
      }
    }
    eq(bad.join("\n"), "");
    assert(defs >= 10, `只比了 ${defs} 个定义`);
  });

  it("第 12 条：每个自由建模的定义，逐面位置逐位、法线 1e-6、两侧材质的 GUID；逐边两端、flag、loose（先后一样）", () => {
    let defs = 0, faces = 0, edges = 0, withMat = 0;
    const bad: string[] = [];
    for (const s of SAMPLES) for (const def of s.doc.definitions) {
      if (def.kind !== "mesh" || !def.mesh) continue;
      const o = oldRecords(def), n = newRecords(s.wp, def.guid);
      if (n.kind !== "freeform") { bad.push(`${s.name} ${def.name}: ${n.why} ${n.detail ?? ""}`); continue; }
      defs++;
      if (o.faces.length !== n.faces.length) bad.push(`${s.name} ${def.name}: ${o.faces.length} faces vs ${n.faces.length}`);
      else o.faces.forEach((f, i) => { const d = faceDiff(f, n.faces[i]); if (d) bad.push(`${s.name} ${def.name} face ${i}: ${d}`); faces++; if (f.mF) withMat++; });
      if (o.edges.length !== n.edges.length) bad.push(`${s.name} ${def.name}: ${o.edges.length} edges vs ${n.edges.length}`);
      else o.edges.forEach((e, i) => { const d = edgeDiff(e, n.edges[i]); if (d) bad.push(`${s.name} ${def.name} edge ${i}: ${d}`); edges++; });
    }
    eq(bad.slice(0, 10).join("\n"), "");
    assert(defs >= 3 && faces > 0 && edges > 0 && withMat > 0, `定义 ${defs} 面 ${faces} 边 ${edges} 有材质的面 ${withMat}`);
  });

  it("硬表面的：不出记录，交回「这一种这一刀不画」；没有几何的：no-geometry", () => {
    let hard = 0, empty = 0;
    for (const s of SAMPLES) for (const def of s.doc.definitions) {
      const r = newRecords(s.wp, def.guid);
      if ((def.kind ?? "brep") === "brep" && def.brep.faces.length) { eq(r.kind === "not-drawn" && r.why, "hardsurface"); hard++; }
      if (def.kind === "empty") { eq(r.kind === "not-drawn" && r.why, "no-geometry"); empty++; }
    }
    assert(hard > 0, "没有硬表面的定义可比");
    void empty;
  });
  it("手搭的一份：按角度平滑、没上材质的面、不在任何面上的线、软边（冻样本里都没有）；和老的那条线逐位一样", () => {
    const D = "00000000-0000-4000-c000-000000000001", M = "00000000-0000-4000-c000-000000000002";
    let n = 0;
    const wp = open(new Map([["manifest.json", new TextEncoder().encode(`{"contract":7,"written_by":"hand","conventions":{"up":"+Z","length":"m","angle":"deg","color":"sRGB"}}`)]]), [], { sources: { mintEtag: () => `e${++n}`, now: () => "2026-11-20T00:00:00Z" }, devChecks: true });
    const z = 176327;   // tan 10° × 1e6：第二张面往上折 10 度
    const P = [0, 0, 0, 1e6, 0, 0, 1e6, 1e6, 0, 0, 1e6, 0, 2e6, 0, z, 2e6, 1e6, z, 0, 0, 2e6, 1e6, 0, 2e6];
    const C = [0, 1, 2, 3, 1, 4, 5, 2], E = [0, 1, 1, 2, 2, 3, 3, 0, 1, 4, 4, 5, 5, 2, 6, 7];
    const s = wp.begin({ name: "t" });
    s.addAsset("materials", M, { name: "红", color: [1, 0, 0] });
    s.addAsset("definitions", D, { name: "折纸", smooth_default: { mode: "angle", angle: 30 }, material_slots: [{ code: 0, material: { ref: M } }] });
    s.addGeometryKind(D, "point", 8, [{ info: { name: "position", type: "i32", width: 3 }, data: Int32Array.from(P) }]);
    s.addGeometryKind(D, "corner", 8, [{ info: { name: "point", type: "i32" }, data: Int32Array.from(C) }]);
    s.addGeometryKind(D, "face", 2, [{ info: { name: "corner_end", type: "i32" }, data: Int32Array.from([4, 8]) }, { info: { name: "material_slot", type: "i32", optional: true }, data: Int32Array.from([0, 0]), has: Uint8Array.from([1, 0]) }]);
    s.addGeometryKind(D, "edge", 8, [{ info: { name: "point", type: "i32", width: 2 }, data: Int32Array.from(E) }, { info: { name: "soft", type: "u8" }, data: Uint8Array.from([1, 0, 0, 0, 0, 0, 0, 0]) }]);
    s.setNote(D, "geometry", { "unit.point.position": "1e-6 m" });
    s.commit();
    const r = newRecords(wp, D);
    if (r.kind !== "freeform") throw new Error(`${r.why} ${r.detail ?? ""}`);
    eq(r.faces.length, 2); eq(r.edges.length, 8);
    eq(gid(r.faces[0].mF), M); eq(gid(r.faces[1].mF), null);
    eq(r.edges.filter((e) => e.loose).length, 1);
    eq(r.edges.filter((e) => e.flag >= CONTOUR_ONLY).length > 0, true);
    // 折痕上的角：两张面的法线被平均了（不等于第一张面自己的 +Z）
    const k = Array.from(r.faces[0].corner).indexOf(1);
    assert(Math.abs(r.faces[0].nor[3 * k + 2] - 1) > 1e-4, "按角度平滑没生效");
    const old = new MeshView(kernelFromMeshDoc({ positions: Float64Array.from(P, (x) => x * 1e-6), faceStart: Int32Array.from([0, 4]), faceLen: Int32Array.from([4, 4]), loopVert: Int32Array.from(C), faceMat: Int32Array.from([0, -1]), faceFlags: new Uint8Array(2), edgePairs: Int32Array.from([0, 1, 6, 7]), edgeFlags: Uint8Array.from([F_SOFT, F_WIRE]), smoothDefault: { mode: "angle", deg: 30 } }));
    const of = old.faces().map((f) => buildFaceRec(old, f.id, (sl) => (sl === 0 ? { guid: M, name: "", color: [1, 0, 0] } : null))!);
    const oe = old.edges().map((e) => buildEdgeRec(old, e.id)!);
    eq(of.map((f, i) => faceDiff(f, r.faces[i])).join(","), ",");
    eq(oe.map((e, i) => edgeDiff(e, r.edges[i])).join(""), "");
  });
});
