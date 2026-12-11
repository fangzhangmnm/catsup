// test/modifier-subdivision.test.ts —— 细分的修改器（subdivision）和换先后（modifier.move），从 API 这一层走（照产品的登记）。
// created 2026-12-08 by Claude Fable 5.2（修改器工单第 6 刀）。开发时用的。
// 核的：细分的数对课本（方块分一级）；两份表分开（回得到存着的那一份 = 粗的，最后那一份 = 细的）；显示的三角形是细的、线和点是粗的、行号都是存着的；
//   吸附对象是粗的；应用前看到的 = 应用后存着的；折纸的情况（开口、三张面共一条边、没有面的线）分得出、存得回；加的时候排在哪、换先后。
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry } from "../src/systems/api/index.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { derivedAttributesOf, displayGeometriesOf, snapTargetsOf } from "../src/derived-data/of-document.ts";
import { attributeTablesOf, type AttributeTables } from "../src/utilities/attribute-tables/index.ts";
import { addModifierCalls } from "../src/controller/modifier-options.ts";
import { MODIFIERS, MODIFIER_ITEMS } from "../src/systems/modifiers/index.ts";
import { catmullClark, type PolyMesh } from "../src/utilities/subdivision/index.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";
import type { Call } from "../src/document-model/undo/index.ts";

const G = "00000000-0000-4000-8000-0000000000a1", MX = "00000000-0000-4000-8000-0000000000b1", SD = "00000000-0000-4000-8000-0000000000b2", S2 = "00000000-0000-4000-8000-0000000000b3";

function photo(t: AttributeTables): string {
  const out: Record<string, unknown> = {};
  for (const d of [...t.domains()].sort()) {
    const rows: unknown[] = [];
    for (let r = 0; r < t.rows(d); r++) {
      if (!t.alive(d, r)) continue;
      const row: Record<string, number[]> = {};
      for (const c of [...t.columns(d)].sort((a, b) => (a.name < b.name ? -1 : 1))) { const v = t.column(d, c.name), a: number[] = []; for (let k = 0; k < c.tuple_size; k++) a.push(v[r * c.tuple_size + k]); row[c.name] = a; }
      rows.push([r, row]);
    }
    out[d] = rows;
  }
  return JSON.stringify(out);
}
const count = (t: AttributeTables, d: string): number => { let n = 0; for (let r = 0; r < t.rows(d); r++) if (t.alive(d, r)) n++; return n; };

function fresh(box = true) {
  const doc = withGeometryReadings(productDocument()), api = new APIRegistry(doc, PRODUCT_API_MODULES);
  api.runGesture([...emptyMeshCalls(G), ...(box ? [{ name: "mesh.add_primitive", args: { asset: G, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 2, 2] } }] : [])] as Call[]);
  const attrs = () => { const a = derivedAttributesOf(doc).get(G); if (typeof a === "string") throw new Error(a); return a; };
  const stored = () => attributeTablesOf(doc.reader, G);
  const items = () => (((doc.reader.find(G, []) as Record<string, { [k: string]: { guid: string }[] }>)[MODIFIERS]?.[MODIFIER_ITEMS]) ?? []).map((x) => x.guid);
  const add = (type: string, guid: string, params?: Record<string, string | number>) => api.runGesture(addModifierCalls(G, type, guid, params) as unknown as Call[]);
  return { doc, api, attrs, stored, items, add };
}

/** 一份表是不是一份合规矩的多边形网格的拓扑：每张面的圈合得上；角起头的边连着这个角的点和下一个角的点。 */
function checkTopology(t: AttributeTables): void {
  const cp = t.column("corner", "point"), cn = t.column("corner", "next"), ce = t.column("corner", "edge"), fc = t.column("face", "corner"), ep = t.column("edge", "point");
  const seen = new Set<number>();
  for (let f = 0; f < t.rows("face"); f++) {
    if (!t.alive("face", f)) continue;
    let c = fc[f], n = 0;
    do {
      assert(t.alive("corner", c), `面 ${f} 的角 ${c} 活着`); assert(!seen.has(c), `角 ${c} 只在一张面的圈上`); seen.add(c);
      const p = cp[c], q = cp[cn[c]], e = ce[c];
      assert(t.alive("edge", e) && t.alive("point", p), `角 ${c} 的边和点活着`);
      assert((ep[2 * e] === p && ep[2 * e + 1] === q) || (ep[2 * e] === q && ep[2 * e + 1] === p), `角 ${c} 起头的边连着它和下一个角的点`);
      c = cn[c]; assert(++n < 1000, "圈合得上");
    } while (c !== fc[f]);
  }
  eq(seen.size, count(t, "corner"), "每个活着的角都在一张面的圈上");
}

describe("细分的修改器", () => {
  it("方块分一级：26 个点、48 条边、24 张面；老点、边点、面点落在课本上的位置", () => {
    const { attrs, stored, add } = fresh();
    add("subdivision", SD);
    const a = attrs();
    assert(a.final !== a.traceable, "两份表分开了"); eq(photo(a.traceable), photo(stored()), "回得到存着的那一份 = 存着的");
    eq(count(a.final, "point"), 26); eq(count(a.final, "edge"), 48); eq(count(a.final, "face"), 24); eq(count(a.final, "corner"), 96);
    checkTopology(a.final);
    // 方块 ±1：面点 (±1,0,0)；边点 = (两头 + 两个面点) / 4 = (±0.75, ±0.75, 0)；老点 = (Q + ΣA/3 + P) / 3，Q = (2/3,2/3,2/3)，ΣA/3 = (1/3,1/3,1/3) → 2/3·(1,1,1)·… = (5/9)
    //   存着的方块：x、y 从 −U 到 U，z 从 0 到 2U（U = 一米在这一列的单位里是多少）；下面换成以方块中心为原点、U 为 1
    const pos = a.final.column("point", "position"), o = a.origin("final", "point")!, kinds = { old: 0, edge: 0, face: 0 }, U = Math.abs(stored().column("point", "position")[0]);
    for (let p = 0; p < a.final.rows("point"); p++) {
      const v = [pos[3 * p] / U, pos[3 * p + 1] / U, pos[3 * p + 2] / U - 1].map(Math.abs).sort((x, y) => x - y);
      const near = (w: number[]) => v.every((x, i) => Math.abs(x - w[i]) < 1e-12);
      if (near([5 / 9, 5 / 9, 5 / 9])) { kinds.old++; eq(o[p], p, "老点留在原来的行"); }
      else if (near([0, 0.75, 0.75])) { kinds.edge++; eq(o[p], -1); }
      else if (near([0, 0, 1])) { kinds.face++; eq(o[p], -1); }
      else assert(false, `点 ${p} 在 ${v.join(",")}`);
    }
    eq(JSON.stringify(kinds), JSON.stringify({ old: 8, edge: 12, face: 6 }));
    const fo = a.origin("final", "face")!, per = new Map<number, number>();
    for (let f = 0; f < a.final.rows("face"); f++) per.set(fo[f], (per.get(fo[f]) ?? 0) + 1);
    eq([...per.values()].join(), "4,4,4,4,4,4", "每张老面四个四边形，都照着它"); eq(a.origin("final", "edge")!.filter((x) => x < 0).length, 24, "面里面新长的边不照着哪条边");
  });
  it("显示：三角形是细的（每个都指着存着的面），线和点是粗笼子的；吸附对象是粗的", () => {
    const { doc, add } = fresh();
    add("subdivision", SD, { levels: 2 });
    const g = displayGeometriesOf(doc).geometry(G)!, s = snapTargetsOf(doc).get(G)!;
    eq(g.tris.count / 3, 6 * 16 * 2, "三角形 = 96 个四边形各两个"); assert(g.tris.face.every((f) => f >= 0 && f < 6), "三角形的面 = 存着的六张");
    eq(g.lines.count, 12, "线 = 存着的 12 条边"); eq(g.points.count, 8, "点 = 存着的 8 个");
    eq(s.points.count, 8); eq(s.segments.count, 12); eq(s.faces.count, 6);
    eq(Math.abs((g.points.attributes.position.array as Float64Array)[0]), 1, "笼子的点在存着的位置上（米）");
  });
  it("对称在前、细分在后：加对称自己排到细分前面；另一半点得中（回得到存着的那一份 = 镜过的整个）", () => {
    const { doc, attrs, items, add } = fresh();
    add("subdivision", SD);
    add("mirror", MX, { axis: "x" });
    eq(items().join(), [MX, SD].join(), "对称排在细分前面");
    const a = attrs();
    eq(count(a.traceable, "face"), 10, "回得到存着的那一份 = 镜过的整个（十张面）"); eq(count(a.final, "face"), 40); checkTopology(a.final);
    eq(snapTargetsOf(doc).get(G)!.faces.count, 10);
    assert(displayGeometriesOf(doc).geometry(G)!.tris.face.every((f) => f >= 0), "细的三角形都回得到存着的面");
    // 中线上不裂：细分之后没有只被一张面走过的边（整个是闭合的）
    const ce = a.final.column("corner", "edge"), uses = new Map<number, number>();
    for (let c = 0; c < a.final.rows("corner"); c++) if (a.final.alive("corner", c)) uses.set(ce[c], (uses.get(ce[c]) ?? 0) + 1);
    assert([...uses.values()].every((n) => n === 2), "两半接成一个闭合的形状");
  });
  it("换先后：挪到最后、挪到谁前面；已经在那里 = 没做；一步能撤销", () => {
    const { api, items, add, attrs } = fresh();
    add("mirror", MX, { axis: "x" }); add("subdivision", SD);
    api.runGesture([{ name: "modifier.move", args: { asset: G, modifier: MX } }] as Call[]);
    eq(items().join(), [SD, MX].join(), "对称挪到了最后");
    eq(count(attrs().traceable, "face"), 5, "细分在前：回得到存着的那一份只剩存着的半个"); eq(count(attrs().final, "face"), 40);
    api.undo(); eq(items().join(), [MX, SD].join(), "撤销");
    api.runGesture([{ name: "modifier.move", args: { asset: G, modifier: SD, before: MX } }] as Call[]); eq(items().join(), [SD, MX].join());
    api.runGesture([{ name: "modifier.move", args: { asset: G, modifier: SD, before: MX } }] as Call[]);
    eq(api.lastComments()[0]?.code, "modifierAlreadyThere"); eq(items().join(), [SD, MX].join());
  });
  it("应用：应用前看到的 = 应用后存着的；两个细分各一级 = 一个细分两级的面数", () => {
    const { api, attrs, stored, items, add } = fresh();
    add("mirror", MX, { axis: "x" }); add("subdivision", SD); add("subdivision", S2);
    const seen = photo(attrs().final);
    eq(count(attrs().final, "face"), 160);
    api.runGesture([{ name: "modifier.apply", args: { asset: G, modifier: SD } }] as Call[]);
    eq(items().join(), S2, "只剩第二个细分"); eq(count(stored(), "face"), 40); eq(photo(attrs().final), seen, "看到的没变");
    api.runGesture([{ name: "modifier.apply", args: { asset: G, modifier: S2 } }] as Call[]);
    eq(photo(stored()), seen, "存着的 = 应用前看到的"); checkTopology(stored());
    api.undo(); api.undo(); eq(count(stored(), "face"), 5, "撤销两次回到半个");
  });
  it("级数不对：没做", () => {
    const { api, items, add } = fresh();
    add("subdivision", SD, { levels: 0 }); eq(items().length, 0); eq(api.lastComments()[0]?.code, "modifierParamsNotRight");
    add("subdivision", SD, { levels: 1.5 }); eq(items().length, 0);
  });
});

describe("细分的算法（小库）：折纸的情况", () => {
  /** 点、面（一圈点）、另外的线 → 拓扑。 */
  function meshOf(points: number[][], faces: number[][], wires: number[][] = []): PolyMesh {
    const edges: number[][] = [], key = new Map<string, number>();
    const edgeOf = (a: number, b: number) => { const k = a < b ? `${a},${b}` : `${b},${a}`; let e = key.get(k); if (e === undefined) { e = edges.length; edges.push([a, b]); key.set(k, e); } return e; };
    const cp: number[] = [], cn: number[] = [], ce: number[] = [], fc: number[] = [];
    for (const f of faces) { const s = cp.length; fc.push(s); f.forEach((p, i) => { cp.push(p); cn.push(s + ((i + 1) % f.length)); ce.push(edgeOf(p, f[(i + 1) % f.length])); }); }
    for (const [a, b] of wires) edgeOf(a, b);
    const ones = (n: number) => new Uint8Array(n).fill(1);
    return { pointRows: points.length, pointAlive: ones(points.length), position: points.flat(), edgeRows: edges.length, edgeAlive: ones(edges.length), edgePoint: edges.flat(),
      cornerRows: cp.length, cornerAlive: ones(cp.length), cornerPoint: cp, cornerNext: cn, cornerEdge: ce, faceRows: fc.length, faceAlive: ones(fc.length), faceCorner: fc };
  }
  const at = (m: PolyMesh, p: number) => [m.position[3 * p], m.position[3 * p + 1], m.position[3 * p + 2]];
  it("开口的一张四边形：角上的点不动（破边两条，沿边走）、边点在中点、面点在中间；夹出来的权重加起来是 1", () => {
    const r = catmullClark(meshOf([[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]], [[0, 1, 2, 3]]), 1), m = r.mesh;
    eq(m.pointRows, 9); eq(m.faceRows, 4); eq(m.edgeRows, 12);
    eq(at(m, 0).join(), [0.25, 0.25, 0].join(), "开口上的角：(A + 6P + B) / 8");
    eq(at(m, 4).join(), "1,0,0", "边点 = 中点"); eq(at(m, 8).join(), "1,1,0", "面点");
    for (const b of [r.blend.point, r.blend.corner]) for (let i = 0; i + 1 < b.start.length; i++) { let w = 0; for (let j = b.start[i]; j < b.start[i + 1]; j++) w += b.weight[j]; assert(b.start[i] === b.start[i + 1] || Math.abs(w - 1) < 1e-12, "权重加起来是 1"); }
  });
  it("三张面共一条边、一条没有面的线、一个单独的点：分得出；共用的那条边上的点沿边走；没有面的点不动", () => {
    const pts = [[0, 0, 0], [0, 2, 0], [2, 0, 0], [2, 2, 0], [-2, 0, 0], [-2, 2, 0], [0, 0, 2], [0, 2, 2], [5, 5, 5], [6, 5, 5], [9, 9, 9]];
    const r = catmullClark(meshOf(pts, [[0, 2, 3, 1], [0, 1, 5, 4], [0, 1, 7, 6]], [[8, 9]]), 2), m = r.mesh;
    eq(at(m, 10).join(), "9,9,9", "单独的点不动"); eq(at(m, 8).join(), "5,5,5", "线的头不动");
    eq(at(m, 0)[0], 0, "三张面共用的边上的点留在这条边的方向上"); eq(at(m, 0)[2], 0);
    let faces = 0; for (let f = 0; f < m.faceRows; f++) if (m.faceAlive[f]) faces++;
    eq(faces, 48);
    for (let l = 0; l < 2; l++) assert(r.origin.face.every((f) => f >= 0 && f < 3), "每张小面都回得到老面");
  });
  it("三角形、五边形混着：每个 k 边形分成 k 个四边形", () => {
    const r = catmullClark(meshOf([[0, 0, 0], [1, 0, 0], [0, 1, 0], [-1, 1, 0], [-1, 0, 0], [-0.5, -1, 0]], [[0, 1, 2], [0, 2, 3, 4, 5]]), 1);
    eq(r.mesh.faceRows, 8); eq(r.mesh.cornerRows, 32);
  });
});
