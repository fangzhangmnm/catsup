// test/paint-3-interpolation.test.ts —— 绘制工单第 3 刀：列属性继承规则的「夹在几个之间」（interpolation）和 NaN = 「没有」的列，从 API 这一层走（照产品的登记）。
// created 2026-12-09 by Claude Fable 5.2。
// 核的（都是算出来的对照，不抄期望值）：
//   · 方块的角上一列连续的量（UVMap，linear），值 = 这个角的点的位置的一个仿射函数。刀（落在边上、落在面里）、环切、倒角之后，
//     每个有值的角还等于它的点现在的位置的那个函数（按比例混、按位置取都保持仿射的函数；倒角带这种凭空的面的角 = NaN）。
//   · 同一批角上一列离散的量（tag，nearest）：值永远是原来就有的某一个，不会混出新的数。
//   · 细分（修改器）：写了 linear 的小数列混，写了 nearest 的小数列不混（照声明，不照存成什么数）。
//   · NaN：凭空长出来的角是 NaN；存了再开一格不差、声明四栏都在；带着 NaN 应用修改器过得去。
import { describe, it, eq, assert } from "./runner.mjs";
import { APIRegistry, defineCommand, type ApiModule } from "../src/systems/api/index.ts";
import { version } from "../src/backward-compatibility/index.ts";
import { PRODUCT_API_MODULES } from "../scripts/gen-commands.mts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { derivedAttributesOf } from "../src/derived-data/of-document.ts";
import { attributeTablesOf, type AttributeTables } from "../src/utilities/attribute-tables/index.ts";
import { addModifierCalls } from "../src/controller/modifier-options.ts";
import { emptyMeshCalls } from "./mesh-def-kit.ts";
import { savedFiles, inspectDocument } from "./document-file-kit.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED } from "../src/document-model/document/index.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { MODIFIERS_REGISTRATION, modifierClipPlanes } from "../src/systems/modifiers/index.ts";
import type { ApiCall } from "../src/systems/api/registry.ts";
import type { Registration } from "../src/document-model/document/index.ts";
import type { Guid } from "../src/document-model/asset-workpiece/index.ts";
import { openEditMesh } from "../src/freeform/kernel/edit-mesh-on-asset.ts";

/** 测试用的一条命令：直接叫中层的焊点（带权重 = 「之间」；产品里只有桥接的合并这么叫）。
 *  元婴返工工单第 6 刀：写的底座只在开着的命令里开得出来，所以是测试的一个系统层模块，经 APIRegistry 叫。 */
const WELD: ApiModule = Object.freeze({
  prefix: "testkit", version: version(1, 0, 0), layer: "system",
  commands: [defineCommand({
    name: "testkit.weld_between", doc: "Test only: welds two points to a weighted place between them.",
    params: { guid: { schema: { kind: "guid" }, doc: "the mesh" }, points: { schema: { kind: "numbers" }, doc: "two points" }, weights: { schema: { kind: "numbers" }, doc: "their weights" } },
    run(ctx, a) {
      const g = a.guid as Guid;
      return ctx.openCommand([g], (tables) => {
        const o = openEditMesh({ reader: ctx.reader, tables }, g);
        if (o.kind !== "ok") throw new Error(o.detail);
        o.mesh.weldPoints([{ points: Array.from(a.points), to: { weights: Array.from(a.weights) } }]);
        return null;
      });
    },
  })],
});
/** 测试的那一条不进产品的 ApiCommandMap：这个文件照名字叫它的口（照 test/open-command-document.test.ts 的做法）。 */
interface WeldRegistry { runGesture(commands: readonly { readonly name: string; readonly args?: unknown }[]): unknown[] }

const G = "00000000-0000-4000-8000-0000000000a1", SD = "00000000-0000-4000-8000-0000000000b2";
const UV = { name: "UVMap", type: "float_with_unit", unit: "px", tuple_size: 2, inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] };
const TAG = { name: "tag", type: "generic_int", inheritance: { merge: "first", grown: "neighbour", differ: "quiet", interpolation: "nearest" } };
const UVN = { name: "uvn", type: "generic_float", tuple_size: 2, inheritance: { merge: "first", grown: "neighbour", differ: "quiet", interpolation: "nearest" } };
/** 位置（表里存的数）→ UV：一个仿射的函数。 */
const uvAt = (x: number, y: number, z: number): [number, number] => [10 * x + 3 * y - 2 * z + 5e6, -4 * x + 7 * y + 6 * z + 1e6];

function fresh(weld = false) {
  // 带测试命令的那一份不挂 API 的登记（登记只收产品的模块），命令直接经文档的口叫
  // 照产品的登记建，开着开发时的对账（每一步之后每样派生数据和从头算的比：NaN 进了表，照片也要比得出一样）
  let stamp = 0;
  const doc = withGeometryReadings(createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++stamp}`, now: () => `t${stamp}` }, unstamped: STANDARD_UNSTAMPED, devChecks: true,
    registrations: [...STANDARD_REGISTRATIONS, MODIFIERS_REGISTRATION] }));
  const api = new APIRegistry(doc, weld ? [...PRODUCT_API_MODULES, WELD] : PRODUCT_API_MODULES);
  const run = (calls: readonly ApiCall[]) => { api.runGesture(calls); };
  run([...emptyMeshCalls(G), { name: "mesh.add_primitive", args: { asset: G, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [2, 2, 2] } }]);
  const t = () => attributeTablesOf(doc.reader, G);
  const s = t(), n = s.rows("corner"), cp = s.column("corner", "point"), pos = s.column("point", "position"), uv: number[] = [], tag: number[] = [];
  for (let c = 0; c < n; c++) { const p = cp[c]; uv.push(...uvAt(pos[3 * p], pos[3 * p + 1], pos[3 * p + 2])); tag.push(100 + c); }
  run([{ name: "document.asset.add_attribute", args: { asset: G, domain: "corner", spec: UV, values: uv } },
    { name: "document.asset.add_attribute", args: { asset: G, domain: "corner", spec: TAG, values: tag } },
    { name: "document.asset.add_attribute", args: { asset: G, domain: "corner", spec: UVN, values: uv } }]);
  return { doc, api, run, t, tags: new Set(tag) };
}
/** 每个活着的角：UV 要么两格都是 NaN，要么等于它的点现在的位置的那个函数。交回 [有值的角数, NaN 的角数]。 */
function checkAffine(t: AttributeTables, label: string): [number, number] {
  const cp = t.column("corner", "point"), pos = t.column("point", "position"), uv = t.column("corner", "UVMap");
  let have = 0, none = 0;
  for (let c = 0; c < t.rows("corner"); c++) {
    if (!t.alive("corner", c)) continue;
    const u = uv[2 * c], v = uv[2 * c + 1];
    if (u !== u || v !== v) { assert(u !== u && v !== v, `${label}：角 ${c} 两格一起是 NaN`); none++; continue; }
    const p = cp[c], [eu, ev] = uvAt(pos[3 * p], pos[3 * p + 1], pos[3 * p + 2]);
    assert(Math.abs(u - eu) < 1e-3 && Math.abs(v - ev) < 1e-3, `${label}：角 ${c} 的 UV (${u}, ${v}) 该是它的点的位置算出来的 (${eu}, ${ev})`);
    have++;
  }
  return [have, none];
}
const checkTags = (t: AttributeTables, tags: Set<number>, label: string): void => {
  const tag = t.column("corner", "tag");
  for (let c = 0; c < t.rows("corner"); c++) if (t.alive("corner", c)) assert(tags.has(tag[c]) || tag[c] === 0, `${label}：角 ${c} 的 tag ${tag[c]} 是原来就有的某一个（凭空的 = 0）`);
};
/** 一张面一圈的角、点、边。 */
function ringOf(t: AttributeTables, f: number): { corners: number[]; points: number[]; edges: number[] } {
  const fc = t.column("face", "corner"), cn = t.column("corner", "next"), cp = t.column("corner", "point"), ce = t.column("corner", "edge"), corners: number[] = [];
  for (let c = fc[f]; ; ) { corners.push(c); c = cn[c]; if (c === fc[f]) break; }
  return { corners, points: corners.map((c) => cp[c]), edges: corners.map((c) => ce[c]) };
}
const count = (t: AttributeTables, d: string): number => { let n = 0; for (let r = 0; r < t.rows(d); r++) if (t.alive(d, r)) n++; return n; };

describe("绘制工单第 3 刀：夹在几个之间", () => {
  it("刀：落在边上的点按比例混，落在面里的点到老面上按位置取；离散的列取占得最多的", () => {
    const { run, t, tags } = fresh();
    const r0 = ringOf(t(), 0), before = count(t(), "corner");
    run([{ name: "mesh.knife", args: { asset: G, points: [{ edge: r0.edges[0], t: 0.3 }, { edge: r0.edges[2], t: 0.6 }], edges: [{ a: 0, b: 1, face: 0 }] } }]);
    const [have, none] = checkAffine(t(), "切在两条边上");
    eq(none, 0, "没有凭空的角");
    assert(have > before, "角多了");
    checkTags(t(), tags, "切在两条边上");
    // 面里的一个点：从圈上的一个点切到面里，再切到圈上的另一个点
    const r1 = ringOf(t(), 1), pos = t().column("point", "position"), mid = [0, 1, 2].map((k) => r1.points.reduce((s, p) => s + pos[3 * p + k], 0) / r1.points.length / 1e6 + (k === 0 ? 0.013 : 0.007));
    // 压回这张面的平面上：方块的面和坐标面平行，三个坐标里不变的那一个照抄
    for (let k = 0; k < 3; k++) if (r1.points.every((p) => pos[3 * p + k] === pos[3 * r1.points[0] + k])) mid[k] = pos[3 * r1.points[0] + k] / 1e6;
    run([{ name: "mesh.knife", args: { asset: G, points: [{ point: r1.points[0] }, { face: 1, at: mid }, { point: r1.points[2] }], edges: [{ a: 0, b: 1, face: 1 }, { a: 1, b: 2, face: 1 }] } }]);
    eq(checkAffine(t(), "切到面里")[1], 0, "没有凭空的角");
    checkTags(t(), tags, "切到面里");
  });
  it("环切：切出来的一圈点上的角按比例混", () => {
    const { run, t, tags } = fresh();
    const before = count(t(), "corner");
    run([{ name: "mesh.loop_cut", args: { asset: G, edge: 0, cuts: 2 } }]);
    const [have, none] = checkAffine(t(), "环切");
    eq(none, 0, "没有凭空的角");
    assert(have > before, "角多了");
    checkTags(t(), tags, "环切");
  });
  it("倒角：缩小的面的新角按位置取；倒角带是凭空的面，角 = NaN", () => {
    const { run, t, tags } = fresh();
    run([{ name: "mesh.bevel_edges", args: { asset: G, edges: [0], width: 0.3 } }]);
    const [have, none] = checkAffine(t(), "倒角");
    assert(have >= 24, `有值的角不少于原来的（${have}）`);
    assert(none > 0, "倒角带的角是 NaN");
    checkTags(t(), tags, "倒角");
  });
  it("焊点带权重（之间）：留下的点落在加权的位置，挤成一个的角照同样的权重混", () => {
    const { api, t, tags } = fresh(true);
    const r0 = ringOf(t(), 0), [pa, pb] = r0.points, before = count(t(), "corner");
    // 同时走这两个点的面：焊完各少一个角，那两个角挤成一个
    const both: number[] = [];
    for (let f = 0; f < t().rows("face"); f++) { const ps = ringOf(t(), f).points; if (ps.includes(pa) && ps.includes(pb)) both.push(f); }
    (api as unknown as WeldRegistry).runGesture([{ name: "testkit.weld_between", args: { guid: G, points: [pa, pb], weights: [1, 3] } }]);
    eq(count(t(), "corner"), before - both.length, "走这两个点的面各少一个角");
    const now = t(), pos = now.column("point", "position"), uv = now.column("corner", "UVMap");
    for (const f of both) {
      const r = ringOf(now, f), c = r.corners[r.points.indexOf(pa)], [eu, ev] = uvAt(pos[3 * pa], pos[3 * pa + 1], pos[3 * pa + 2]);
      assert(Math.abs(uv[2 * c] - eu) < 1e-3 && Math.abs(uv[2 * c + 1] - ev) < 1e-3, `面 ${f} 上挤成一个的角的 UV (${uv[2 * c]}, ${uv[2 * c + 1]}) = 两个角照 1 : 3 混 (${eu}, ${ev})`);
    }
    checkTags(now, tags, "焊点");
  });
  it("细分（修改器）：写了 linear 的小数列混，写了 nearest 的小数列不混", () => {
    const { doc, run, t } = fresh();
    run(addModifierCalls(G, "subdivision", SD, { levels: 1 }));
    const a = derivedAttributesOf(doc).get(G);
    if (typeof a === "string") throw new Error(a);
    const last = a.final, stored = t(), had = new Set<string>();
    const suv = stored.column("corner", "UVMap");
    for (let c = 0; c < stored.rows("corner"); c++) had.add(`${suv[2 * c]},${suv[2 * c + 1]}`);
    const uv = last.column("corner", "UVMap"), uvn = last.column("corner", "uvn");
    let mixed = 0;
    assert(last.rows("corner") > stored.rows("corner"), "细分出来的角多了");
    for (let c = 0; c < last.rows("corner"); c++) {
      if (!last.alive("corner", c)) continue;
      assert(Number.isFinite(uv[2 * c]) && Number.isFinite(uv[2 * c + 1]), `角 ${c} 的 UV 是数`);
      if (!had.has(`${uv[2 * c]},${uv[2 * c + 1]}`)) mixed++;
      assert(had.has(`${uvn[2 * c]},${uvn[2 * c + 1]}`), `角 ${c} 的 uvn（nearest）是存着的某一个角的值，没有混`);
    }
    assert(mixed > 0, "写了 linear 的那一列混出了新的值");
  });
  it("NaN：凭空长出来的角是 NaN；存了再开一格不差、声明四栏都在；带着 NaN 应用修改器过得去", async () => {
    const { doc, run, t } = fresh();
    run([{ name: "mesh.bevel_edges", args: { asset: G, edges: [0], width: 0.3 } }]);
    const [, none] = checkAffine(t(), "倒角");
    assert(none > 0, "倒角带的角是 NaN");
    const photo = (x: AttributeTables) => Array.from({ length: 2 * x.rows("corner") }, (_, i) => { const v = x.column("corner", "UVMap")[i]; return v !== v ? "NaN" : String(v); }).join(" ");
    const was = photo(t());
    let minted = 0;
    const door = await inspectDocument(memoryFiles(await savedFiles(doc)), { sources: { mintEtag: () => `r${++minted}`, now: () => "t" }, registrations: [...STANDARD_REGISTRATIONS, MODIFIERS_REGISTRATION] });
    eq(JSON.stringify([door.blocking, door.droppable]), "[[],[]]", "不挡、不问丢不丢");
    const d2 = door.open(), t2 = attributeTablesOf(d2.reader, G);
    eq(photo(t2), was, "存了再开 UV 一格不差（NaN 还是 NaN）");
    eq(JSON.stringify(t2.columns("corner").find((c) => c.name === "UVMap")!.inheritance), JSON.stringify(UV.inheritance), "声明四栏都在");
    eq(d2.checkRules().length, 0, "规矩都过");
    // 应用：整份表过一遍 JSON（NaN 写成 null）再写回
    run(addModifierCalls(G, "subdivision", SD, { levels: 1 }));
    run([{ name: "modifier.apply", args: { asset: G, modifier: SD } }]);
    const after = t().column("corner", "UVMap");
    let nan = 0;
    for (let c = 0; c < t().rows("corner"); c++) if (t().alive("corner", c) && after[2 * c] !== after[2 * c]) nan++;
    assert(nan > 0, "应用之后没有位置的角还是 NaN");
    eq(doc.checkRules().length, 0, "规矩都过");
  });
});
