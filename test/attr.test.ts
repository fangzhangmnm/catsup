// 共用的属性模块 src/attr/（筑基第一步刀 1；created 2026-11-14 by Claude Opus 5.5；施工单 ai-docs/20261113-foundation-1-brep-attributes-workorder.md 3.1）。
// 守卫：src/attr/ 只 import 它自己和几何的点类型（kernel/geom.ts）；按位置取值的那几个函数全仓只在 attr/sample.ts。
// 规矩：混法（连续按权重从第一项起头加、保住 −0；离散取权重最大、一样大取角号小的；取整到格子）、取样的两种边界（夹 / 顺延，退化三角形退回夹）、
//   并成（逐位比）、保留名表（自由网格那几个声明 = 表里生成的那一份，名单对得上）、内核做不了的组合照旧抛。
import { describe, it, eq, assert } from "./runner.mjs";
import { checkColumnDefBasics, sameColumnDef, type ColumnDef } from "../src/attr/column-def.ts";
import { mergeScalar, pickMerged } from "../src/attr/merge.ts";
import { mixCorners, quantize, samplePolygon, type Tri } from "../src/attr/sample.ts";
import { RESERVED, isReservedName, mustReserved, reservedColumn } from "../src/attr/reserved.ts";
import { HIDE_EDGE, HIDE_POLY, MATERIAL_INDEX, RESERVED_EDGE, RESERVED_FACE, SHARP_EDGE, SMOOTH, SOFT, UV_SEAM } from "../src/mesh/reserved-columns.ts";
import { checkColumnDef } from "../src/mesh/columns.ts";
import { checkBrepColumnDef } from "../src/kernel/columns.ts";
import type { Pt3 } from "../src/kernel/geom.ts";
const fs = (await import("node:fs" as string)) as { readdirSync(p: string): string[]; readFileSync(p: string, enc: string): string; statSync(p: string): { isDirectory(): boolean } };

const P = (x: number, y: number, z = 0): Pt3 => ({ x, y, z });
const pts = (...ps: Pt3[]): Float64Array => Float64Array.from(ps.flatMap((p) => [p.x, p.y, p.z]));
const CONT: Pick<ColumnDef, "continuous" | "quantum"> = { continuous: true };
const DISC: Pick<ColumnDef, "continuous" | "quantum"> = { continuous: false };

function walk(d: string, out: string[] = []): string[] {
  for (const n of fs.readdirSync(d)) { const p = `${d}/${n}`; if (fs.statSync(p).isDirectory()) { if (p !== "src/paint/kernel") walk(p, out); } else if (/\.ts$/.test(n)) out.push(p); }
  return out;
}
/** 只看代码（注释里提到不算）。 */
const code = (f: string): string => fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

describe("src/attr/：守卫", () => {
  it("只 import 它自己和几何的点类型 kernel/geom.ts（不认识 mesh / kernel / scene / editor）", () => {
    const bad: string[] = [], files = walk("src/attr");
    assert(files.length >= 6 && files.includes("src/attr/sample.ts"), `src/attr/ 应有 6 份以上，扫到 ${files.length}`);
    for (const f of files) for (const m of code(f).matchAll(/(?:from\s*|import\s*\(?\s*)["']([^"']+)["']/g)) {
      const spec = m[1];
      if (spec === "../kernel/geom.ts") continue;
      if (/^\.\/[^/]+\.ts$/.test(spec)) continue;
      bad.push(`${f} -> ${spec}`);
    }
    eq(bad.join(" | "), "", "src/attr/ import 了外面的东西");
  });
  it("按位置取值（最近点、平面上的重心坐标）全仓只在 attr/sample.ts；调 samplePolygon 的只有它自己和登记过的内核", () => {
    const CALLERS = ["src/attr/sample.ts", "src/mesh/columns.ts"];   // 刀 3 硬表面的角上的列接进来时加一行
    const hits: string[] = [];
    for (const f of walk("src")) {
      const src = code(f);
      if (f !== "src/attr/sample.ts" && /\bclosestOnTriangle\b|\bplaneBarycentric\b|function\s+mixCorners\b|function\s+samplePolygon\b/.test(src)) hits.push(`${f}: 另写了一份取值`);
      if (!CALLERS.includes(f) && /\bsamplePolygon\s*\(|\bmixCorners\s*\(/.test(src)) hits.push(`${f}: 调了取值（没登记）`);
    }
    eq(hits.join(" | "), "", "取值只此一份");
    assert(/\bsamplePolygon\s*\(/.test(code("src/mesh/columns.ts")), "自由网格的内核应经 samplePolygon 取值（守卫没空跑）");
  });
});

describe("src/attr/：混法和取样", () => {
  it("连续：按权重相加，从第一项起头（三个 −0 混出来还是 −0）；取整到格子", () => {
    const out = new Float32Array(1);
    mixCorners(CONT, [1, 0, 0], [0, 1, 2], [-0, -0, -0], 1, out, 0);
    assert(Object.is(out[0], -0), `应是 −0，得 ${out[0]}`);
    mixCorners(CONT, [0.5, 0.25, 0.25], [0, 1, 2], [1, 2, 3], 1, out, 0);
    eq(out[0], 1.75);
    mixCorners({ continuous: true, quantum: 4 }, [0.5, 0.5], [0, 1], [0, 0.6], 1, out, 0);
    eq(out[0], 0.25, "0.3 取整到 1/4 格");
    eq(quantize(0.3, undefined), 0.3);
  });
  it("离散：权重最大的那个角逐位照抄；一样大取角号小的", () => {
    const out = new Float32Array(2);
    mixCorners(DISC, [0.2, 0.5, 0.3], [0, 1, 2], [1, 10, 2, 20, 3, 30], 2, out, 0);
    eq([...out].join(","), "2,20");
    mixCorners(DISC, [0.5, 0.5, 0], [2, 1, 0], [1, 10, 2, 20, 3, 30], 2, out, 0);
    eq([...out].join(","), "2,20", "一样大取角号小的（角 1）");
  });
  // 一个直角三角形，角上的值 = 角的 x（仿射函数）：多边形里面两种边界一样；外面 clamp 夹到最近的点、extend 顺延 = 仿射函数本身。
  const tri: Tri[] = [[0, 1, 2]], T = pts(P(0, 0), P(1, 0), P(0, 1)), X = [0, 1, 0];
  const at = (p: Pt3, outside: "clamp" | "extend"): number => { const o = new Float32Array(1); assert(samplePolygon(tri, T, X, 1, p, CONT, outside, o, 0)); return o[0]; };
  it("里面：夹和顺延一样（点不在平面上 = 投到平面上）", () => {
    eq(at(P(0.25, 0.5), "clamp"), 0.25); eq(at(P(0.25, 0.5), "extend"), 0.25);
    eq(at(P(0.25, 0.25, 3), "clamp"), 0.25); eq(at(P(0.25, 0.25, 3), "extend"), 0.25);
  });
  it("外面：夹 = 最近的点上的值；顺延 = 按那个三角形的平面延出去", () => {
    eq(at(P(2, 0.25), "clamp"), 1, "最近的点是角 (1, 0)");
    eq(at(P(2, 0.25), "extend"), 2, "仿射函数顺延");
    eq(at(P(-1, 0.5, 1), "extend"), -1);
  });
  it("顺延碰到退化三角形（三点共线）退回夹；没有三角形 = 取不到", () => {
    const L = pts(P(0, 0), P(1, 0), P(2, 0)), o = new Float32Array(1);
    assert(samplePolygon(tri, L, [0, 1, 2], 1, P(3, 1), CONT, "extend", o, 0));
    eq(o[0], 2, "夹到 (2, 0)");
    assert(!samplePolygon([], T, X, 1, P(0, 0), CONT, "extend", o, 0));
  });
});

describe("src/attr/：并成", () => {
  it("逐位比（−0 和 0 算不一样）；三种规则", () => {
    eq(JSON.stringify(pickMerged("first", [[-0], [0]], 0)), JSON.stringify({ at: 0, mixed: true }));
    eq(mergeScalar("defaultIfMixed", [1, 2], 0), 0); eq(mergeScalar("defaultIfMixed", [2, 2], 0), 2);
    eq(mergeScalar("firstNonDefault", [0, 0, 3], 0), 3); eq(mergeScalar("firstNonDefault", [0, 0], 0), 0);
    eq(mergeScalar("first", [5, 6], 0), 5);
  });
});

describe("src/attr/：保留名和声明", () => {
  it("表里每个名字只出现一次、每个种类那一份都合规矩；自由网格的七个声明 = 表里生成的那一份（同一个对象）", () => {
    eq(new Set(RESERVED.map((r) => r.id)).size, RESERVED.length, "名字不重复");
    for (const r of RESERVED) for (const k of ["mesh", "brep"] as const) { const d = reservedColumn(k, r.id); if (d) { checkColumnDefBasics(d); if (k === "mesh") checkColumnDef(d); else checkBrepColumnDef(d); } }   // 每个种类用自己内核的那一道（刀 2a 起硬表面那一份有面的一侧）
    for (const d of [HIDE_POLY, MATERIAL_INDEX, SHARP_EDGE, SMOOTH, SOFT, UV_SEAM, HIDE_EDGE]) assert(d === reservedColumn("mesh", d.id) && d === mustReserved("mesh", d.id), `${d.id} 不是表里那一份`);
    const meshNames = RESERVED.filter((r) => r.per.mesh).map((r) => r.id).sort();
    eq([...RESERVED_FACE, ...RESERVED_EDGE].map((d) => d.id).sort().join(","), meshNames.join(","), "自由网格的名单和表对得上");
    assert(isReservedName("uv_seam") && !isReservedName("uv"));
    eq(reservedColumn("mesh", "uv"), null);
  });
  it("声明的值和搬家前逐项一样（material_index 跟旁边、缺省 −1；uv_seam 有一个就留）", () => {
    assert(sameColumnDef(MATERIAL_INDEX, { id: "material_index", on: "face", type: "int", continuous: false, fill: -1, merge: "first", followNeighbor: true }));
    assert(sameColumnDef(HIDE_POLY, { id: "hide_poly", on: "face", type: "bool", continuous: false, fill: 0, merge: "defaultIfMixed" }));
    assert(sameColumnDef(UV_SEAM, { id: "uv_seam", on: "edge", type: "bool", continuous: false, fill: 0, merge: "firstNonDefault" }));
    assert(!("followNeighbor" in HIDE_POLY), "不跟旁边的不带这个键");
  });
  it("挂在面的一侧能声明，自由网格的内核照旧抛「还没做」；通用的检查照旧抛", () => {
    const side: ColumnDef = { id: "x", on: "faceSide", type: "int", continuous: false, fill: -1, merge: "first" };
    checkColumnDefBasics(side);
    let msg = ""; try { checkColumnDef(side); } catch (e) { msg = (e as Error).message; }
    assert(/not implemented yet/.test(msg), msg);
    msg = ""; try { checkColumnDefBasics({ ...side, fill: NaN }); } catch (e) { msg = (e as Error).message; }
    assert(/fill must be a finite number/.test(msg), msg);
  });
});
