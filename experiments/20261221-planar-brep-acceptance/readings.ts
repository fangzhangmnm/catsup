// experiments/20261221-planar-brep-acceptance/readings.ts —— BRep 工单第 12 刀（读法接线）的验收测试：经文档走到三角形、最终硬边、拾取。
// created 2026-12-21 by Claude Fable 5.2。开发用，不常驻。样本经文档的命令搭（./acceptance.ts 的那一面墙、一扇窗、一块玻璃；一格 = 1 µm，墙 4 mm 见方）。
// 没有独立验的（照施工的会话自己的测试采信）：显示的线、框选和套索的两档、对齐的近擦和面面交线、每一格归谁、无头浏览器里的画面。
import { assert, describe, eq, it } from "../../test/runner.mjs";
import type { Document } from "../../src/document-model/document/index.ts";
import { builtinColumnOf, PLANAR_BREP_GEOMETRY_TYPE } from "../../src/document-model/geometry-type/index.ts";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { finalTriMeshOf } from "../../src/derived-data/of-document.ts";
import type { DerivedTriMesh } from "../../src/derived-data/tri-mesh/index.ts";
import { evaluatedEdgeMark } from "../../src/derived-data/evaluated-edge-mark/index.ts";
import { openSnapCache } from "../../src/systems/snap/cache.ts";
import { pickAt } from "../../src/systems/pick/index.ts";
import { OrbitCamera } from "../../src/view/camera.ts";
import { DEF, newDocument, ops, wallWithWindow } from "./acceptance.ts";

const MM = 1e-3, viewport = { w: 800, h: 800 };
function sample(): Document { const d = withGeometryReadings(newDocument()); wallWithWindow(d); return d; }
function mesh(d: Document): DerivedTriMesh { const m = finalTriMeshOf(d, DEF); if (!m || typeof m === "string") throw new Error(`没有三角形：${String(m)}`); return m; }
/** 一张面的三角形（每个 = 三个点的米制坐标）。 */
function trianglesOf(m: DerivedTriMesh, face: number): number[][][] {
  const out: number[][][] = [], base = m.ringStart[face];
  for (let t = 0; t < m.triCount[face]; t++) {
    out.push([0, 1, 2].map((k) => { const p = m.ringPoint[base + m.tri[3 * (m.triStart[face] + t) + k]]; return [m.position[3 * p], m.position[3 * p + 1], m.position[3 * p + 2]]; }));
  }
  return out;
}
const area = (tris: number[][][]): number => tris.reduce((s, [a, b, c]) => s + ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2, 0);
function frontCamera(): OrbitCamera {   // 正对着墙看（正交），墙占画面的三分之二
  const c = new OrbitCamera();
  c.target = { x: 2 * MM, y: 2 * MM, z: 0 }; c.halfH = 3 * MM; c.pitch = Math.PI / 2; c.yaw = -Math.PI / 2;
  return c;
}
function picker(d: Document) {
  const camera = frontCamera(), snap = openSnapCache(d, "acceptance");
  return (x: number, y: number, kinds: { points?: boolean; edges?: boolean; faces?: boolean }, softEdgesVisible?: (p: readonly string[]) => boolean) => {
    const world = snap.world(DEF, []), q = camera.project({ x: x * MM, y: y * MM, z: 0 }, viewport)!;
    const hit = pickAt(world, snap.index(world, camera, viewport), camera, viewport, q.x, q.y, { tolerance: 4, kinds: { points: false, edges: false, faces: false, ...kinds }, ...(softEdgesVisible ? { softEdgesVisible } : {}) });
    return hit ? `${hit.domain} ${hit.row}` : "空";
  };
}
const addSmooth = (d: Document): void => { d.runGesture([{ name: "document.asset.add_attribute", args: { asset: DEF, domain: "edge", spec: builtinColumnOf(PLANAR_BREP_GEOMETRY_TYPE, "edge", "smooth")! } }]); };
const setSmooth = (d: Document, edge: number, on: boolean): void => { d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset: DEF, domain: "edge", attribute: "smooth", indices: [edge], values: [on ? 1 : 0] } }]); };

describe("planar_brep 验收 · 第 12 刀：经文档的读法（独立写的）", () => {
  it("三角形：墙 8 个、玻璃 2 个；面积 = 12 mm² 和 4 mm²；墙的三角形没有一个盖着窗", () => {
    const m = mesh(sample()), wall = trianglesOf(m, 0), glass = trianglesOf(m, 1);
    eq(wall.length, 8, "墙"); eq(glass.length, 2, "玻璃");
    assert(Math.abs(area(wall) - 12 * MM * MM) < 1e-18, `墙的面积 ${area(wall)}`);
    assert(Math.abs(area(glass) - 4 * MM * MM) < 1e-18, `玻璃的面积 ${area(glass)}`);
    for (const [a, b, c] of wall) {
      const cx = (a[0] + b[0] + c[0]) / 3 / MM, cy = (a[1] + b[1] + c[1]) / 3 / MM;
      assert(!(cx > 1 && cx < 3 && cy > 1 && cy < 3), `墙的一个三角形的重心 (${cx}, ${cy}) 在窗里`);
    }
    eq([...m.normal.slice(0, 3)].map((x) => Math.round(x)).join(), "0,0,1", "墙的法向随外圈（逆时针 = 朝 +z）");
  });

  it("最终硬边：没有 smooth 列 = 八条都硬；标一条平滑 = 少一条；只改软硬不重切三角形；撤销回来", () => {
    const d = sample(), hard = () => [...evaluatedEdgeMark(d, DEF, "sharp_edge")].sort((a, b) => a - b).join();
    eq(hard(), "0,1,2,3,4,5,6,7", "没有 smooth 这一列");
    addSmooth(d);
    eq(hard(), "0,1,2,3,4,5,6,7", "有这一列、都是 0");
    const before = mesh(d), tri = before.tri, position = before.position;
    setSmooth(d, 6, true);
    eq(hard(), "0,1,2,3,4,5,7", "标了第 6 条");
    const after = mesh(d);
    assert(after.tri === tri && after.position === position, "只改软硬：三角形和位置的数组还是原来那两块");
    assert(d.undo(), "撤得动");
    eq(hard(), "0,1,2,3,4,5,6,7", "撤销之后");
  });

  it("拾取：窗心点中玻璃、窗外点中墙；拆掉玻璃之后窗心穿过去、墙照样点得中", () => {
    const d = sample(), at = picker(d);
    eq(at(2, 2, { faces: true }), "face 1", "窗心 = 玻璃");
    eq(at(0.5, 2, { faces: true }), "face 0", "窗左边的墙");
    eq(at(2, 3.5, { faces: true }), "face 0", "窗上边的墙");
    eq(at(5, 5, { faces: true }), "空", "墙外面");
    ops(d, [{ domain: "face", remove: [1] }, { domain: "corner", remove: [8, 9, 10, 11] }]);
    eq(d.checkRules().length, 0);
    const again = at;   // 同一份文档只开一次吸附的缓存，它自己跟着文档变
    eq(again(2, 2, { faces: true }), "空", "窗心：洞里没有东西");
    eq(again(1.5, 1.5, { faces: true }), "空", "窗里靠角的地方");
    eq(again(0.5, 2, { faces: true }), "face 0", "墙");
    eq(again(3.5, 0.5, { faces: true }), "face 0", "墙的右下");
  });

  it("拾取：窗框的边点得中；标成平滑之后点不中，显示着软边才点得中", () => {
    const d = sample(), at = picker(d);
    const frame = at(1, 2, { edges: true });
    assert(/^edge [4-7]$/.test(frame), `窗的左框应该是窗框的四条边之一，点中的是 ${frame}`);
    const row = Number(frame.split(" ")[1]);
    addSmooth(d); setSmooth(d, row, true);
    eq(at(1, 2, { edges: true }), "空", "平滑的边不显示时点不中");
    eq(at(1, 2, { edges: true }, () => true), frame, "显示着软边时点得中");
    eq(at(0.5, 2, { faces: true }), "face 0", "面照样点得中");
    eq(at(4, 2, { edges: true }), "edge 1", "别的边不受影响（墙的右边）");
  });
});
