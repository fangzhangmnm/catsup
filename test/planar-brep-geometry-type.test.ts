// 第九刀的手写窗洞样本，走产品的存开入口和逐条命令的元婴校验。
// GPT-6.2 Sol（Codex，型号由用户在本次会话确认）· 2026-12-21
// edited 2026-12-24 by Claude Code（BRep 第 27 刀）：样本补上正背、归属、组的轴；加两组同位的样本、不同圈不共点、只查碰过的行和整份查对拍。
import { assert, describe, eq, it } from "./runner.mjs";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { DerivedAttributes } from "../src/derived-data/derived-attributes/index.ts";
import { forEachFaceRing, openDerivedTriMeshes, type DerivedTriMesh } from "../src/derived-data/tri-mesh/index.ts";
import { MESH_TRI_MESH } from "../src/derived-data/tri-mesh/from-mesh.ts";
import { PLANAR_BREP_TRI_MESH } from "../src/derived-data/tri-mesh/from-planar-brep.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, type Document } from "../src/document-model/document/index.ts";
import { activeSelectionOf, builtinColumnOf, EMPTY_GEOMETRY_TYPE, GeometryTypes, geometryTypeRegistration, MESH_GEOMETRY_TYPE, PLANAR_BREP_GEOMETRY_TYPE, type GeometryTypeEntry } from "../src/document-model/geometry-type/index.ts";
import type { AssetWriter } from "../src/document-model/asset-workpiece/index.ts";
import type { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import { APIRegistry, DOCUMENT_MODEL_API } from "../src/systems/api/index.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { pickAt, pickArea, type PickHit, type ScreenArea } from "../src/systems/pick/index.ts";
import { GEOMETRY_READINGS, withGeometryReadings } from "../src/app/geometry-readings.ts";
import { derivedAttributesOf, displayGeometriesOf, finalTriMeshOf, snapTargetsOf, texelOwnersOf } from "../src/derived-data/of-document.ts";
import { LINE_FLAG_SMOOTH } from "../src/derived-data/display-geometry/index.ts";
import { evaluatedEdgeMark } from "../src/derived-data/evaluated-edge-mark/index.ts";
import { liveOf } from "../src/derived-data/snap-world/live.ts";
import type { SnapWorld } from "../src/derived-data/snap-world/index.ts";
import { openSnapCache } from "../src/systems/snap/cache.ts";
import { faceDistance, faceUnderCursor } from "../src/systems/snap/align/faces.ts";
import { buildTargets } from "../src/systems/snap/align/targets.ts";
import { handView } from "../src/systems/snap/align/occlusion.ts";
import { NO_HAND } from "../src/systems/snap/align/solve.ts";
import { freeformSnap } from "../src/systems/snap/freeform.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import { highlightAux } from "../src/view/highlight-aux.ts";
import { activeCalls, areaCalls, clickCalls, selectionView, wholeLayerCalls } from "../src/systems/select/index.ts";
import { lineTriangleIntervals, planarFaceTriangles } from "../src/utilities/geometry/index.ts";
import { attributeTablesOf } from "../src/utilities/attribute-tables/index.ts";
import type { Json } from "../src/document-model/undo/index.ts";
import { readSafetensors, writeSafetensors, type Tensor } from "../src/utilities/binary-layout/index.ts";
import { seededRandom } from "../src/utilities/exact-math/random.ts";
import { savedFiles } from "./document-file-kit.ts";

const asset = "00000000-0000-4000-8000-000000000001";
const folder = `workpiece/definitions/${asset}/`;
const geometry = folder + "geometry.safetensors", properties = folder + "properties.json";
const opts = () => {
  let n = 0;
  return { types: STANDARD_TYPES, registrations: STANDARD_REGISTRATIONS, sources: { mintEtag: () => `e${++n}`, now: () => "now" } };
};
const inspect = (files: Map<string, Uint8Array>) => inspectPackage(memoryFiles(files), { build: documentBuild(opts()) });
function sameGeometry(a: Map<string, Uint8Array>, b: Map<string, Uint8Array>): void {
  const x = a.get(geometry)!, y = b.get(geometry)!;
  assert(x.length === y.length && x.every((v, i) => v === y[i]), "geometry.safetensors 的字节应相同");
}

function blank(): Document {
  const d = createDocument(opts());
  d.runGesture([{ name: "document.asset.add", args: { asset, type: "definitions", properties: { geometry_type: { value: "planar_brep" } } } }]);
  return d;
}

type Declaration = { domain: string; name: string; array: string };
function rewrite(files: Map<string, Uint8Array>, edit: (put: (name: string, data: Tensor) => void, drop: (name: string) => void) => void): Map<string, Uint8Array> {
  const { header, tensors } = readSafetensors(files.get(geometry)!);
  const list = JSON.parse(header.meta.attributes) as Declaration[];
  const changed = new Map(tensors);
  const index = (name: string) => list.findIndex((d) => `${d.domain}.${d.name}` === name);
  edit(
    (name, data) => { changed.set(list[index(name)].array, data); },
    (name) => { changed.delete(list.splice(index(name), 1)[0].array); },
  );
  return new Map(files).set(geometry, writeSafetensors(changed, { ...header.meta, attributes: JSON.stringify(list) }));
}

const indexes = (values: number[], width = 1): Tensor => ({
  dtype: "I32", shape: width === 1 ? [values.length] : [values.length / width, width], data: Int32Array.from(values),
});
const coordinates = (values: number[], width: number): Tensor => ({
  dtype: "F64", shape: [values.length / width, width], data: Float64Array.from(values),
});
const flags = (values: number[]): Tensor => ({ dtype: "BOOL", shape: [values.length], data: Uint8Array.from(values) });
const plane = [0, 0, 0, 4000, 0, 0, 0, 4000, 0];
const LOOSE = -1;

async function windowFiles(): Promise<Map<string, Uint8Array>> {
  const d = blank();
  for (const [domain, name] of [["face", "selected"], ["edge", "smooth"]] as const) {
    const spec = builtinColumnOf(PLANAR_BREP_GEOMETRY_TYPE, domain, name)!;
    assert(spec.inheritance);
    const declaration = { name, type: spec.type, inheritance: { ...spec.inheritance }, default_value: spec.default_value ?? [0] };
    d.runGesture([{ name: "document.asset.add_attribute", args: { asset, domain, spec: declaration } }]);
  }
  // sharp_edge 是未登记的列，照未知属性留着。
  d.runGesture([{ name: "document.asset.add_attribute", args: { asset, domain: "edge", spec: { name: "sharp_edge", type: "bool" } } }]);
  return rewrite(await savedFiles(d), (put) => {
    put("point.position", coordinates([
      0, 0, 0, 4000, 0, 0, 4000, 4000, 0, 0, 4000, 0,
      1000, 1000, 0, 3000, 1000, 0, 3000, 3000, 0, 1000, 3000, 0,
    ], 3));
    put("edge.point", indexes([0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4], 2));
    put("corner.point", indexes([0, 1, 2, 3, 4, 7, 6, 5, 4, 5, 6, 7]));
    put("corner.next", indexes([1, 2, 3, 0, 5, 6, 7, 4, 9, 10, 11, 8]));
    put("corner.edge", indexes([0, 1, 2, 3, 7, 6, 5, 4, 4, 5, 6, 7]));
    put("face.corner", indexes([0, 8]));
    put("face.plane", coordinates([...plane, ...plane], 9));
    put("face.front_clockwise", flags([0, 1]));
    put("point.group", indexes(Array(8).fill(LOOSE)));
    put("face.selected", flags([1, 0]));
    put("edge.smooth", flags([0, 0, 0, 1, 0, 0, 0, 0]));
    put("edge.sharp_edge", flags([0, 0, 0, 0, 1, 0, 0, 0]));
    put("hole.face", indexes([0]));
    put("hole.corner", indexes([4]));
    put("active.face", indexes([0]));
  });
}

const patch = (d: Document, domain: string, attribute: string, indices: number[], values: number[] | Float64Array) =>
  d.runGesture([{ name: "document.asset.set_attribute_values", args: { asset, domain, attribute, indices, values } }]);
function refuses(action: () => unknown, reason: RegExp): void {
  let error: unknown;
  try { action(); } catch (e) { error = e; }
  assert(error instanceof Error && reason.test(error.message), `expected ${reason}, got ${String(error)}`);
}

describe("planar_brep 2.0.0", () => {
  it("登记复用内置列和 active，边只登记 smooth 这一种软硬标记", () => {
    const entry = PLANAR_BREP_GEOMETRY_TYPE;
    eq(builtinColumnOf(entry, "point", "selected"), builtinColumnOf(MESH_GEOMETRY_TYPE, "point", "selected"));
    eq(builtinColumnOf(entry, "edge", "smooth"), builtinColumnOf(MESH_GEOMETRY_TYPE, "edge", "smooth"));
    eq(builtinColumnOf(entry, "edge", "sharp_edge"), null);
    eq(builtinColumnOf(entry, "edge", "uv_seam"), null);
    eq(builtinColumnOf(entry, "face", "material_slot"), null);
    eq(entry.builtinTables?.[0], MESH_GEOMETRY_TYPE.builtinTables?.[0]);
  });

  it("手写窗洞和玻璃经实际文件入口打开，重存两份几何字节一致", async () => {
    const files = await windowFiles(), door = await inspect(files);
    eq(door.droppable.length + door.blocking.length + door.columnNotes.length, 0);
    const d = door.open().document;
    eq(activeSelectionOf(d.reader, asset)?.row, 0);
    eq(d.reader.table(asset, "hole")!.column("corner")[0], 4);
    const again = await savedFiles(d);
    const stamp = JSON.parse(new TextDecoder().decode(again.get(properties))).geometry_type;
    eq(stamp.value, "planar_brep");
    eq(stamp._geometry_version, "2.0.0");
    sameGeometry(again, files);
    eq((await inspect(again)).open().document.checkRules().length, 0);
  });

  it("只缺 corner.edge 时从端点恢复，洞里的边也能找回", async () => {
    const files = await windowFiles(), missing = rewrite(files, (_, drop) => drop("corner.edge"));
    const door = await inspect(missing);
    assert(door.columnNotes.some((n) => n.code === "truthColumnRestored" && n.domain === "corner" && n.column === "edge"));
    const restored = door.open().document.reader.table(asset, "corner")!;
    eq(Array.from(restored.column("edge")).slice(0, restored.count).join(), "0,1,2,3,7,6,5,4,4,5,6,7");
  });

  it("带版本的旧 brep 占位几何经未知客户路径保留", async () => {
    const files = await savedFiles(blank());
    const raw = JSON.parse(new TextDecoder().decode(files.get(properties)));
    raw.geometry_type = { ...raw.geometry_type, value: "brep", _geometry_version: "1.0.0" };
    files.set(properties, new TextEncoder().encode(JSON.stringify(raw)));
    const door = await inspect(files);
    eq(door.droppable.length + door.blocking.length, 0);
    const opened = door.open();
    assert(door.carried.some((entry) => entry.who === "brep"));
    const again = new Map(await opened.freeze().files());
    sameGeometry(again, files);
    const stamp = JSON.parse(new TextDecoder().decode(again.get(properties))).geometry_type;
    eq(stamp.value, "brep");
    eq(stamp._geometry_version, "1.0.0");
  });

  it("进门时拒绝同圈两主人、没有外圈、没有宿主和指向未选中的活动项", async () => {
    const files = await windowFiles();
    for (const [column, data, reason] of [
      ["hole.corner", indexes([1]), /ring from corner 0 has 2 owners/],
      ["face.corner", indexes([-1, 8]), /face 0: its first corner/],
      ["hole.face", indexes([-1]), /hole 0: its face/],
      ["active.face", indexes([1]), /active points at face 1, which is not selected/],
      ["face.plane", coordinates([...plane, ...plane.slice(0, -1), 0.5], 9), /face 1: plane\[8\].*not an integer/],
    ] as const) {
      const door = await inspect(rewrite(files, (put) => put(column, data)));
      assert(door.droppable.some((p) => p.at === folder && reason.test(p.reason)), JSON.stringify(door.droppable));
      refuses(() => door.open(), reason);
    }
  });

  it("增量校验拒绝重占、丢掉旧主人、重边、错误 next 和无选中的活动项", async () => {
    const d = (await inspect(await windowFiles())).open().document;
    refuses(() => patch(d, "hole", "corner", [0], [1]), /has 2 owners/);
    refuses(() => d.runGesture([{ name: "document.asset.delete_elements", args: { asset, domain: "hole", indices: [0] } }]), /has 0 owners/);
    refuses(() => patch(d, "edge", "point", [7], [1, 0]), /two edge rows/);
    refuses(() => patch(d, "corner", "next", [0], [2]), /next of 2 corners/);
    refuses(() => patch(d, "face", "selected", [0], [0]), /not selected/);
    eq(d.checkRules().length, 0, "被拒后数据仍完整");
    patch(d, "hole", "corner", [0], [5]);
    eq(d.reader.table(asset, "hole")!.column("corner")[0], 5, "同圈可换首角");
    eq(d.checkRules().length, 0);
  });

  it("点和平面都限整格，且接受正负 2^52 的边界", async () => {
    const d = (await inspect(await windowFiles())).open().document, limit = 2 ** 52;
    refuses(() => patch(d, "point", "position", [0], [0.5, 0, 0]), /position\[0\].*not an integer/);
    refuses(() => patch(d, "face", "plane", [0], [...plane.slice(0, -1), -limit - 1]), /plane\[8\].*exceeds the grid limit by 1/);
    patch(d, "point", "position", [0], [-limit, limit, 0]);
    eq(d.checkRules().length, 0);
  });

  it("墙的真桥可以往返走同一边，两次各有自己的角行", async () => {
    const files = rewrite(await windowFiles(), (put) => {
      put("edge.point", indexes([0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4], 2));
      // 走完外圈后，从点 0 经桥进入窗框，绕一周，沿桥返回点 0。
      put("corner.point", indexes([0, 1, 2, 3, 4, 7, 6, 5, 4, 5, 6, 7, 0, 4]));
      put("corner.next", indexes([1, 2, 3, 12, 5, 6, 7, 13, 9, 10, 11, 8, 4, 0]));
      put("corner.edge", indexes([0, 1, 2, 3, 7, 6, 5, 4, 4, 5, 6, 7, 8, 8]));
      put("edge.smooth", flags(Array(9).fill(0)));
      put("edge.sharp_edge", flags(Array(9).fill(0)));
      put("hole.face", indexes([]));
      put("hole.corner", indexes([]));
    });
    eq((await inspect(files)).open().document.checkRules().length, 0);
  });
});

// 第 27 刀：面的正背、点的归属、组的绘图轴（数据契约第二节末尾），和「同一张面的不同圈不共点」。
const slanted = [1500, 1500, 0, 1500 + Math.SQRT1_2, 1500 + Math.SQRT1_2, 0, 1500 - Math.SQRT1_2, 1500 + Math.SQRT1_2, 0];
const cells = (d: Document, domain: string, column: string): string => {
  const t = d.reader.table(asset, domain)!, width = t.columns().find((c) => c.name === column)!.tuple_size ?? 1;
  return Array.from(t.column(column)).slice(0, t.end * width).join();
};

/** 两面一模一样的方墙叠在同一个位置，各在一个组里；第二组的轴是斜的。 */
async function twoGroupsFiles(): Promise<Map<string, Uint8Array>> {
  const square = [0, 0, 0, 4000, 0, 0, 4000, 4000, 0, 0, 4000, 0];
  const twice = (values: number[], step: number) => [...values, ...values.map((v) => v + step)];
  return rewrite(await savedFiles(blank()), (put) => {
    put("point.position", coordinates([...square, ...square], 3));
    put("point.group", indexes([0, 0, 0, 0, 1, 1, 1, 1]));
    put("edge.point", indexes(twice([0, 1, 1, 2, 2, 3, 3, 0], 4), 2));
    put("corner.point", indexes(twice([0, 1, 2, 3], 4)));
    put("corner.next", indexes(twice([1, 2, 3, 0], 4)));
    put("corner.edge", indexes(twice([0, 1, 2, 3], 4)));
    put("face.corner", indexes([0, 4]));
    put("face.plane", coordinates([...plane, ...plane], 9));
    put("face.front_clockwise", flags([0, 1]));
    put("group.axes", coordinates([0, 0, 0, 1, 0, 0, 0, 1, 0, ...slanted], 9));
  });
}

type Op =
  | { readonly domain: string; readonly add: Readonly<Record<string, readonly number[]>> }
  | { readonly domain: string; readonly set: string; readonly rows: readonly number[]; readonly values: readonly number[] }
  | { readonly domain: string; readonly remove: readonly number[] };

/** 产品的登记，planar_brep 的规矩每次把「只查碰过的行」和「整份查」各跑一遍、比结论；另带一条一次写几张表的命令。 */
function comparingDocument() {
  const seen = { compared: 0, disagreed: [] as string[], last: null as string | null };
  const run = (check: () => string | null): string | null => { try { return check(); } catch (e) { return `threw ${String(e)}`; } };
  const comparing: GeometryTypeEntry = {
    ...PLANAR_BREP_GEOMETRY_TYPE,
    check(r, g, a, before) {
      const touched = run(() => PLANAR_BREP_GEOMETRY_TYPE.check!(r, g, a, before));
      if (a === null) return touched;
      const all = run(() => PLANAR_BREP_GEOMETRY_TYPE.check!(r, g, null));
      seen.compared++;
      seen.last = all;
      if ((touched === null) !== (all === null)) seen.disagreed.push(`touched: ${touched} | all: ${all}`);
      return touched ?? all;
    },
  };
  const types = new GeometryTypes().register(MESH_GEOMETRY_TYPE).register(comparing).register(EMPTY_GEOMETRY_TYPE);
  const registrations = [
    ...STANDARD_REGISTRATIONS.map((r) => r.name === "geometry-type" ? geometryTypeRegistration(types) : r),
    { name: "test-table-ops", commands(reg: CommandRegistry<AssetWriter>): void {
      reg.define({ name: "test.table_ops", run(w, p, a) {
        for (const op of (a as { ops: Op[] }).ops) {
          const t = w.table(asset, op.domain)!;
          if ("add" in op) t.addRows(p, 1, op.add);
          else if ("set" in op) t.set(p, op.set, op.rows, op.values);
          else t.removeRows(p, op.remove);
        }
        return null;
      } });
    } },
  ];
  const d = createDocument({ ...opts(), registrations });
  d.runGesture([{ name: "document.asset.add", args: { asset, type: "definitions", properties: { geometry_type: { value: "planar_brep" } } } }]);
  const write = (ops: readonly Op[]): boolean => {
    try { d.runGesture([{ name: "test.table_ops", args: { ops } }]); return true; } catch { return false; }
  };
  return { d, seen, write };
}

describe("planar_brep 的正背、归属和组的轴（第 27 刀）", () => {
  it("新建的定义带着三列和零行的组，默认是正面逆时针、散几何、定义坐标轴；mesh 没有这三列", () => {
    const d = blank();
    const spec = (domain: string, name: string) => d.reader.table(asset, domain)!.columns().find((c) => c.name === name)!;
    eq(d.reader.table(asset, "group")!.count, 0);
    eq(spec("group", "axes").unit, spec("point", "position").unit);
    eq(spec("point", "group").of, "group");
    eq(spec("face", "front_clockwise").type, "bool");
    d.runGesture([
      { name: "document.asset.add_elements", args: { asset, domain: "group", count: 1 } },
      { name: "document.asset.add_elements", args: { asset, domain: "point", count: 1 } },
    ]);
    eq(cells(d, "group", "axes"), "0,0,0,1,0,0,0,1,0");
    eq(cells(d, "point", "group"), "-1");
    for (const c of MESH_GEOMETRY_TYPE.truthColumns) assert(!["front_clockwise", "group", "axes"].includes(c.column) && c.domain !== "group");
  });

  it("经命令新建的定义（不是手写的文件）存得下也打得开，零行、有行都一样，再存字节一致", async () => {
    for (const add of [[], [{ name: "document.asset.add_elements", args: { asset, domain: "group", count: 2 } }, { name: "document.asset.add_elements", args: { asset, domain: "point", count: 3 } }]]) {
      const d = blank();
      if (add.length) d.runGesture(add);
      const files = await savedFiles(d), door = await inspect(files);
      eq(JSON.stringify([...door.blocking, ...door.droppable, ...door.columnNotes]), "[]");
      const again = door.open().document;
      eq(cells(again, "group", "axes"), cells(d, "group", "axes"));
      sameGeometry(await savedFiles(again), files);
    }
  });

  it("两组同位的两面墙过规矩，存了再开字节一致；斜的轴原样回来，不落格", async () => {
    const files = await twoGroupsFiles(), door = await inspect(files);
    eq(door.droppable.length + door.blocking.length + door.columnNotes.length, 0, JSON.stringify(door.droppable));
    const d = door.open().document;
    eq(cells(d, "point", "group"), "0,0,0,0,1,1,1,1");
    eq(cells(d, "face", "front_clockwise"), "0,1");
    eq(cells(d, "group", "axes"), ["0,0,0,1,0,0,0,1,0", ...slanted].join());
    const again = await savedFiles(d);
    sameGeometry(again, files);
    eq((await inspect(again)).open().document.checkRules().length, 0);
    eq(requireMesh(triCache(d).get(asset)).triCount.join(), "2,2");
  });

  it("少一列就读不懂；指着不在的组、不是有限数的轴进不了门", async () => {
    const files = await twoGroupsFiles();
    const refused = async (broken: Map<string, Uint8Array>, reason: RegExp) => {
      const door = await inspect(broken), said = JSON.stringify([...door.droppable, ...door.blocking]);
      assert(reason.test(said), `expected ${reason}, got ${said}`);
    };
    for (const name of ["face.front_clockwise", "point.group"]) await refused(rewrite(files, (_, drop) => drop(name)), new RegExp(`no ${name}`));
    // 组只有 axes 这一列，少了它整张表就不在文件里，先读不懂的是指着组的那一列
    await refused(rewrite(files, (_, drop) => drop("group.axes")), /point\.group: of .{0,4}group.{0,4} is not a domain/);
    await refused(rewrite(files, (put) => put("point.group", indexes([0, 0, 0, 0, 1, 1, 1, 2]))), /point\.group row 7: 2 is not a live row of group/);
    await refused(rewrite(files, (put) => put("group.axes", coordinates([...slanted, ...slanted.slice(1), NaN], 9))), /group\.axes: .*NaN is not a finite number/);
    const d = (await inspect(files)).open().document;
    refuses(() => patch(d, "point", "group", [0], [2]), /group/);
    refuses(() => d.runGesture([{ name: "document.asset.delete_elements", args: { asset, domain: "group", indices: [0] } }]), /group/);
    eq(d.checkRules().length, 0);
  });

  it("翻面、换组、加组、设轴都不重切三角形，撤销也不重切", async () => {
    const d = (await inspect(await twoGroupsFiles())).open().document, cache = triCache(d), m = requireMesh(cache.get(asset));
    const same = (at: string) => { assert(cache.get(asset) === m, at); };
    patch(d, "face", "front_clockwise", [0], [1]); same("翻面");
    patch(d, "point", "group", [0, 1, 2, 3], [1, 1, 1, 1]); same("换组");
    d.runGesture([{ name: "document.asset.add_elements", args: { asset, domain: "group", count: 1 } }]); same("加组");
    patch(d, "group", "axes", [0], slanted); same("设轴");
    for (let i = 0; i < 4; i++) { assert(d.undo()); same("撤销"); }
    patch(d, "face", "corner", [1], [5]);
    assert(cache.get(asset) !== m, "换首角照旧重切");
  });

  it("同一张面的两圈共点：进门拒绝，并成一圈的写法照收", async () => {
    const outer = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const twoHoles = [...outer, [5, 5], [2, 5], [2, 2], [8, 5], [8, 8]], cornerHole = [...outer, [2, 5], [5, 2]];
    for (const [points, rings, point] of [
      [twoHoles, [[0, 1, 2, 3], [4, 6, 5], [4, 8, 7]], 4],
      [cornerHole, [[0, 1, 2, 3], [0, 4, 5]], 0],
    ] as const) {
      const door = await inspect(await wallFiles(points as unknown as number[][], rings as unknown as number[][]));
      assert(door.droppable.some((p) => new RegExp(`face 0: point ${point} is on two of its rings`).test(p.reason)), JSON.stringify(door.droppable));
    }
    for (const [points, rings] of [[twoHoles, [[0, 1, 2, 3], [4, 6, 5, 4, 8, 7]]], [cornerHole, [[0, 4, 5, 0, 1, 2, 3]]]]) {
      eq((await inspect(await wallFiles(points as number[][], rings as number[][]))).open().document.checkRules().length, 0);
    }
  });

  it("洞改挂到边界和它共点的面上被拒，两张面共用边和点不拒", async () => {
    const d = (await inspect(await windowFiles())).open().document;
    refuses(() => patch(d, "hole", "face", [0], [1]), /face 1: point \d is on two of its rings/);
    eq(d.checkRules().length, 0);
    patch(d, "face", "corner", [1], [10]);
    eq(d.checkRules().length, 0);
  });

  it("随机改圈、改主人、并点：只查碰过的行和整份查结论一样", () => {
    let accepted = 0, shared = 0, refused = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { d, seen, write } = comparingDocument(), rnd = seededRandom(seed);
      const int = (n: number) => Math.floor(rnd() * n), some = (xs: readonly number[]) => xs[int(xs.length)];
      const table = (domain: string) => d.reader.table(asset, domain)!;
      const rows = (domain: string) => { const t = table(domain); return Array.from({ length: t.end }, (_, i) => i).filter((i) => t.alive(i)); };
      const at = (domain: string, column: string, i: number) => table(domain).column(column)[i];
      const ringOf = (start: number) => { const ring = [start]; for (let c = at("corner", "next", start); c !== start; c = at("corner", "next", c)) ring.push(c); return ring; };
      // 墙开两扇窗，一扇装了玻璃，旁边另有一张不相干的面
      const rings = [[0, 1, 2, 3], [4, 7, 6, 5], [8, 11, 10, 9], [4, 5, 6, 7], [12, 13, 14, 15]];
      const edge = (p: number, q: number) => { const s = 4 * Math.floor(p / 4); return (q === p + 1 || (p % 4 === 3 && q === s)) ? p : q; };
      const cp = rings.flat(), start = (r: number) => 4 * r;
      assert(write([
        ...Array.from({ length: 16 }, (_, p): Op => ({ domain: "point", add: { position: [p, p * p, 0], group: [-1] } })),
        ...Array.from({ length: 16 }, (_, e): Op => ({ domain: "edge", add: { point: [e, e % 4 === 3 ? e - 3 : e + 1] } })),
        ...cp.map((p, c): Op => { const n = c % 4 === 3 ? c - 3 : c + 1; return { domain: "corner", add: { point: [p], next: [n], edge: [edge(p, cp[n])] } }; }),
        ...[0, 3, 4].map((r): Op => ({ domain: "face", add: { corner: [start(r)], plane, front_clockwise: [r % 2] } })),
        ...[1, 2].map((r): Op => ({ domain: "hole", add: { face: [0], corner: [start(r)] } })),
      ]), "样本过规矩");
      /** 一个点的边和角全改指另一个点。 */
      const weld = (p: number, q: number): Op[] => {
        const ends = rows("edge").flatMap((e) => [2 * e, 2 * e + 1]).filter((i) => at("edge", "point", i) === p).map((i) => i >> 1), corners = rows("corner").filter((c) => at("corner", "point", c) === p);
        return [
          ...ends.map((e): Op => ({ domain: "edge", set: "point", rows: [e], values: [0, 1].map((k) => { const x = at("edge", "point", 2 * e + k); return x === p ? q : x; }) })),
          ...(corners.length ? [{ domain: "corner", set: "point", rows: corners, values: corners.map(() => q) } as Op] : []),
        ];
      };
      /** 同一个点上的两个角对换后一半的路：两圈并成一圈，或者一圈断成两圈。圈的主人跟着改。 */
      const cross = (): Op[] => {
        const pairs = rows("corner").flatMap((a) => rows("corner").filter((b) => b > a && at("corner", "point", a) === at("corner", "point", b)).map((b) => [a, b]));
        if (!pairs.length) return [];
        const [a, b] = pairs[int(pairs.length)], ring = ringOf(a), holes = rows("hole");
        const swap: Op[] = (["next", "edge"] as const).map((column) => ({ domain: "corner", set: column, rows: [a, b], values: [at("corner", column, b), at("corner", column, a)] }));
        if (!ring.includes(b)) {   // 并：拿掉其中一个洞
          const gone = holes.find((h) => ring.includes(at("hole", "corner", h))) ?? holes.find((h) => ringOf(b).includes(at("hole", "corner", h)));
          return gone === undefined ? swap : [...swap, { domain: "hole", remove: [gone] }];
        }
        const ab = ring.slice(1, ring.indexOf(b) + 1), owned = (c: number) => rows("face").some((f) => at("face", "corner", f) === c) || holes.some((h) => at("hole", "corner", h) === c);
        return [...swap, { domain: "hole", add: { face: [some(rows("face"))], corner: [ab.some(owned) ? a : b] } }];   // 断：没有主人的那一圈挂成洞，挂给谁随机
      };
      for (let step = 0; step < 60; step++) {
        const holes = rows("hole"), faces = rows("face"), corners = rows("corner"), points = rows("point"), kind = int(10);
        const ops: Op[] = kind < 3 ? cross()
          : kind < 5 ? weld(some(points), some(points))
          : kind < 7 && holes.length ? [{ domain: "hole", set: "face", rows: [some(holes)], values: [some(faces)] }]
          : kind === 7 && holes.length ? [{ domain: "hole", set: "corner", rows: [some(holes)], values: [some(corners)] }]
          : kind === 8 ? (() => { const f = some(faces); return [{ domain: "face", set: "corner", rows: [f], values: [some(ringOf(at("face", "corner", f)))] } as Op]; })()
          : [{ domain: "corner", set: "next", rows: [some(corners)], values: [some(corners)] }];
        if (!ops.length) continue;
        if (write(ops)) accepted++;
        else { refused++; if (/on two of its rings/.test(String(seen.last))) shared++; }
        eq(seen.disagreed.join("\n"), "", `seed ${seed} step ${step} ${JSON.stringify(ops)}`);
      }
      eq(d.checkRules().length, 0);
    }
    assert(accepted > 200 && refused > 200 && shared > 50, `收 ${accepted}，拒 ${refused}，其中共点 ${shared}`);
  });
});

// 第十刀沿用第九刀写的窗洞样本。拾取结果直接交给「选」，调用照产品经 APIRegistry 落成一步。
const scene = "00000000-0000-4000-8000-000000000002";
const hit = (domain: PickHit["domain"], row: number): PickHit =>
  ({ path: [], asset, domain, row, at: { x: 0, y: 0, z: 0 }, locked: false, selectLocked: false });

async function selectionDocument(files: Map<string, Uint8Array>) {
  const d = (await inspect(files)).open().document;
  const api = new APIRegistry(d, DOCUMENT_MODEL_API);
  api.runGesture([{
    name: "document.asset.add", args: { asset: scene, type: "editor_scenes", properties: { root: { value: { ref: asset } }, view_layer: { selected: [], active: null } } },
  }]);
  return { d, api, selection: () => selectionView(d.reader, scene, [])! };
}

describe("planar_brep 的选择和活动项", () => {
  it("从缺 selected 和 active 的窗洞文件开始，选点、窗框边、墙和玻璃，然后撤销和重开", async () => {
    const files = rewrite(await windowFiles(), (_, drop) => {
      for (const name of ["face.selected", "active.point", "active.edge", "active.face"]) drop(name);
    });
    const { d, api, selection } = await selectionDocument(files);
    eq(d.reader.table(asset, "active"), undefined);
    eq(selection().active, null);

    for (const [domain, row] of [["point", 4], ["edge", 4], ["face", 0]] as const) {
      api.runGesture(clickCalls(d.reader, scene, [], hit(domain, row), "replace"));
      eq(api.lastComments().length, 0, "直接传完整声明，不依赖默认值补齐");
      eq(selection()[domain].join(), String(row));
      eq(selection().point.length + selection().edge.length + selection().face.length, 1);
      eq(selection().active?.domain, domain);
      eq(selection().active?.row, row);
    }
    api.runGesture(clickCalls(d.reader, scene, [], hit("face", 1), "toggle"));
    eq(selection().face.join(), "0,1");
    eq(selection().active?.row, 1);
    api.runGesture(clickCalls(d.reader, scene, [], hit("face", 1), "toggle"));
    eq(selection().face.join(), "0");
    eq(selection().active, null);
    assert(d.undo(), "一步撤销恢复玻璃的选中和活动项");
    eq(selection().face.join(), "0,1");
    eq(selection().active?.row, 1);

    const reopened = await inspect(await savedFiles(d));
    eq(reopened.droppable.length + reopened.blocking.length + reopened.columnNotes.length, 0);
    const after = reopened.open().document;
    eq(JSON.stringify(selectionView(after.reader, scene, [])), JSON.stringify(selection()));
    eq(after.checkRules().length, 0);
  });

  it("补齐已有 active 行上的缺列，换活动项和框减不破坏选区，洞没有选区", async () => {
    const files = rewrite(await windowFiles(), (_, drop) => {
      drop("active.point");
      drop("active.edge");
    });
    const { d, api, selection } = await selectionDocument(files);
    eq(selection().active?.domain, "face");
    const windowEdge = hit("edge", 4);
    eq(activeCalls(d.reader, scene, [], windowEdge).length, 0, "未选中的边不能成为活动项");
    const rows = { point: [], edge: [4], face: [] };
    api.runGesture(areaCalls(d.reader, scene, [], rows, "add"));
    eq(selection().edge.join(), "4");
    eq(selection().active?.domain, "face");
    api.runGesture(activeCalls(d.reader, scene, [], windowEdge));
    eq(api.lastComments().length, 0);
    eq(d.reader.table(asset, "active")!.count, 1);
    eq(selection().active?.domain, "edge");
    eq(selection().active?.row, 4);
    eq(selection().face.join(), "0");

    api.runGesture(areaCalls(d.reader, scene, [], rows, "subtract"));
    eq(selection().edge.length, 0);
    eq(selection().active, null);
    eq(selection().face.join(), "0");
    api.runGesture(wholeLayerCalls(d.reader, scene, [], "all", () => true));
    eq(selection().point.length, 8);
    eq(selection().edge.length, 8);
    eq(selection().face.length, 2);
    assert(!d.reader.table(asset, "hole")!.columns().some((c) => c.name === "selected"));
    eq(d.checkRules().length, 0);
  });
});


// 第 11 刀：经过真实的存开、表账和缓存入口验切面。产品读法表的接线在第 12 刀。
function triCache(d: Document) {
  return openDerivedTriMeshes(d, new DerivedAttributes(d, []), "planar_brep", PLANAR_BREP_TRI_MESH);
}

function requireMesh(v: DerivedTriMesh | string | null): DerivedTriMesh {
  if (v === null || typeof v === "string") throw new Error(String(v));
  return v;
}

/** 手写一张墙，真桥的正反两次经过共用边行，缝上的角只共用点行。 */
async function wallFiles(points: number[][], rings: number[][]): Promise<Map<string, Uint8Array>> {
  const edgeByPoint = new Map<string, number>();
  const edgePoint: number[] = [], cornerPoint: number[] = [], cornerNext: number[] = [], cornerEdge: number[] = [];
  const starts: number[] = [];
  for (const ring of rings) {
    const start = cornerPoint.length;
    starts.push(start);
    for (let i = 0; i < ring.length; i++) {
      const next = (i + 1) % ring.length;
      const p = ring[i], q = ring[next];
      const pair = p < q ? `${p}:${q}` : `${q}:${p}`;
      let edge = edgeByPoint.get(pair);
      if (edge === undefined) {
        edge = edgeByPoint.size;
        edgePoint.push(p, q);
        edgeByPoint.set(pair, edge);
      }
      cornerPoint.push(p);
      cornerNext.push(start + next);
      cornerEdge.push(edge);
    }
  }
  return rewrite(await savedFiles(blank()), (put) => {
    put("point.position", coordinates(points.flatMap(([x, y, z = 0]) => [x * 1000, y * 1000, z]), 3));
    put("edge.point", indexes(edgePoint, 2));
    put("corner.point", indexes(cornerPoint));
    put("corner.next", indexes(cornerNext));
    put("corner.edge", indexes(cornerEdge));
    put("face.corner", indexes([starts[0]]));
    put("face.plane", coordinates(plane.slice(), 9));
    put("face.front_clockwise", flags([0]));
    put("point.group", indexes(points.map(() => LOOSE)));
    put("hole.face", indexes(starts.slice(1).map(() => 0)));
    put("hole.corner", indexes(starts.slice(1)));
  });
}

function checkWall(m: DerivedTriMesh, area: number, voids: number[][], filled: number[][]): void {
  const edges = new Set<string>();
  const from = m.ringStart[0];
  let total = 0;
  for (let t = 0; t < m.triCount[0]; t++) {
    const offsets = m.tri.slice(3 * t, 3 * t + 3);
    const points = Array.from(offsets, (i) => {
      const p = m.ringPoint[from + i];
      return [m.position[3 * p] * 1000, m.position[3 * p + 1] * 1000];
    });
    const [a, b, c] = points;
    const cross = ([px, py]: number[], [qx, qy]: number[], [rx, ry]: number[]) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
    const signed = cross(a, b, c);
    assert(signed * m.normal[2] > 0, "每个三角形非退化且同向");
    total += Math.abs(signed) / 2;
    const covers = (p: number[]) => [cross(a, b, p), cross(b, c, p), cross(c, a, p)].every((n) => n * m.normal[2] >= 0);
    assert(voids.every((p) => !covers(p)), "洞中取样点没有覆盖");
    for (let i = filled.length - 1; i >= 0; i--) if (covers(filled[i])) filled.splice(i, 1);
    for (let i = 0; i < 3; i++) edges.add(`${offsets[i]}:${offsets[(i + 1) % 3]}`);
  }
  assert(Math.abs(total - area) < 1e-10, `面积 ${total}，应是 ${area}`);
  eq(filled.length, 0, "留下的面内取样点都有覆盖");
  forEachFaceRing(m, 0, (start, end) => {
    for (let i = start; i < end; i++) {
      const j = i + 1 === end ? start : i + 1;
      assert(edges.has(`${i - from}:${j - from}`), `边界必须使用本圈的角 ${m.ringCorner[i]} → ${m.ringCorner[j]}`);
    }
  });
}

describe("planar_brep 三角形缓存", () => {
  it("经存开读空窗墙和独立玻璃，保留圈界、面积和角来历", async () => {
    const door = await inspect(await windowFiles());
    const d = door.open().document;
    const m = requireMesh(triCache(d).get(asset));
    eq(m.ringStart.join(), "0,8,12");
    eq(m.ringCorner.join(), "0,1,2,3,4,5,6,7,8,9,10,11");
    eq(m.ringPoint.join(), "0,1,2,3,4,7,6,5,4,5,6,7");
    eq(m.firstHole?.join(), "0,1,1");
    eq(m.holeAt?.join(), "4");
    eq(m.triStart.join(), "0,8,10");
    eq(m.triCount.join(), "8,2");
    checkWall(m, 12, [[1.5, 2], [2, 2], [2.9, 2.9]], [[0.5, 2], [3.5, 2], [2, 3.5]]);
    // mesh 选读法时只走外圈，即使表中出现同名的 hole。
    const meshRead = MESH_TRI_MESH.build(attributeTablesOf(d.reader, asset));
    if (typeof meshRead === "string") throw new Error(meshRead);
    eq(meshRead.mesh.ringStart.join(), "0,4,8");
    eq(meshRead.mesh.firstHole, undefined);
  });

  it("两洞的共线边和外圈中间角都保留，反向的外圈决定输出绕向", async () => {
    const points = [
      [0, 0], [10, 0], [10, 10], [0, 10], [0, 5],
      [2, 2], [4, 2], [4, 4], [2, 4], [2, 6], [4, 6], [4, 8], [2, 8],
    ];
    const files = await wallFiles(points, [[4, 3, 2, 1, 0], [5, 6, 7, 8], [9, 10, 11, 12]]);
    const d = (await inspect(files)).open().document;
    const m = requireMesh(triCache(d).get(asset));
    eq(m.holeAt?.join(), "5,9");
    eq(m.normal[2], -1);
    eq(m.triCount[0], 15);
    checkWall(m, 92, [[3, 3], [3, 7]], [[3, 5], [1, 5], [9, 5]]);
  });

  it("桥正反经过和缝上两次经过各自保留角，桥上共线中间点也保留", async () => {
    const outer = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const bridge = await wallFiles(
      [...outer, [2, 2], [2, 6], [6, 6], [6, 2], [1, 1]],
      [[0, 8, 4, 5, 6, 7, 4, 8, 0, 1, 2, 3]],
    );
    const seam = await wallFiles([...outer, [2, 3], [4, 2]], [[0, 4, 5, 0, 1, 2, 3]]);
    for (const [files, area, count] of [[bridge, 84, 10], [seam, 96, 5]] as const) {
      const d = (await inspect(files)).open().document;
      const m = requireMesh(triCache(d).get(asset));
      eq(m.firstHole, undefined);
      eq(m.triCount[0], count);
      checkWall(m, area, [[2.5, 2.5]], [[1, 3], [8, 4]]);
    }
  });

  it("位置变化补算并与从头算一致，选择不重切，平面、洞和拓扑变化重建", async () => {
    const d = (await inspect(await windowFiles())).open().document;
    const cache = triCache(d);
    const m = requireMesh(cache.get(asset));
    const photo = () => JSON.stringify(cache.snapshot());
    const before = photo();
    patch(d, "face", "selected", [1], [1]);
    eq(cache.get(asset), m);
    eq(photo(), before);
    patch(d, "point", "position", [4], [1100, 1000, 9]);
    eq(cache.get(asset), m);
    eq(m.position[3 * 4 + 2], 0.000009, "保留点在存着的平面外的起伏");
    eq(m.normal.join(), "0,0,1,0,0,1");
    eq(JSON.stringify(m), JSON.stringify(requireMesh(cache.fromScratch(asset))));
    assert(d.undo());
    eq(cache.get(asset), m);
    eq(photo(), before);

    patch(d, "face", "plane", [0], [0, 0, 0, 4000, 0, 0, 0, 4000, 4]);
    const afterPlane = requireMesh(cache.get(asset));
    assert(afterPlane !== m && afterPlane.normal[1] < 0);
    patch(d, "hole", "corner", [0], [6]);
    const afterHole = requireMesh(cache.get(asset));
    assert(afterHole !== afterPlane);
    eq(afterHole.ringCorner.slice(4, 8).join(), "6,7,4,5");
    patch(d, "face", "corner", [1], [10]);
    const afterTopology = requireMesh(cache.get(asset));
    assert(afterTopology !== afterHole);
    eq(afterTopology.ringCorner.slice(8).join(), "10,11,8,9");
  });

  it("斜面上多道共线边仍留着，覆盖等同于投影的外框减洞", () => {
    const outer = [[0, 0], [10, 0], [30, 0], [30, 30], [0, 30]];
    const holes = Array.from({ length: 36 }, (_, i) => {
      const x = 2 + 4 * (i % 6), y = 2 + 4 * Math.floor(i / 6);
      return [[x, y], [x, y + 2], [x + 2, y + 2], [x + 2, y]];
    });
    const starts = holes.map((_, i) => outer.length + i * 4);
    const expected = outer.length + holes.length * 6 - 2;
    for (const [u, v] of [[1, 0], [5, 3]]) {
      const tilt = ([x, y]: number[]) => [1000 * (u * x - v * y), 1000 * (v * x + u * y), 1000 * (x + 2 * y)];
      const boundary = v === 0 ? outer : [...outer.slice(2), ...outer.slice(0, 2)];
      const xy = [...boundary, ...holes.flat()], tri = new Int32Array(3 * expected);
      const facePlane = [outer[0], outer[2], outer[3]].flatMap(tilt);
      eq(planarFaceTriangles(xy.flatMap(tilt), xy.length, starts, facePlane, 0, tri, new Float64Array(3)), expected);
      let twiceArea = 0;
      for (let t = 0; t < tri.length; t += 3) {
        const [ax, ay] = xy[tri[t]], [bx, by] = xy[tri[t + 1]], [cx, cy] = xy[tri[t + 2]];
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        assert(area > 0);
        twiceArea += area;
      }
      eq(twiceArea, 2 * (900 - 36 * 4));
    }
  });

  it("接近坐标上限的窗仍按格数之差切，坏平面不给半张墙", async () => {
    const files = await windowFiles();
    const far = 2 ** 52 - 4000;
    const { header, tensors } = readSafetensors(files.get(geometry)!);
    const declarations = JSON.parse(header.meta.attributes) as Declaration[];
    const source = (domain: string, name: string) =>
      Array.from(tensors.get(declarations.find((d) => d.domain === domain && d.name === name)!.array)!.data, Number);
    const shift = (data: number[]) => data.map((v, i) => i % 3 !== 2 ? v + far : v - far);
    const translated = rewrite(files, (put) => {
      put("point.position", coordinates(shift(source("point", "position")), 3));
      put("face.plane", coordinates(shift(source("face", "plane")), 9));
    });
    const d = (await inspect(translated)).open().document;
    const cache = triCache(d);
    const m = requireMesh(cache.get(asset));
    const near = requireMesh(triCache((await inspect(files)).open().document).get(asset));
    eq(m.tri.join(), near.tri.join());
    eq(m.normal.join(), near.normal.join());
    patch(d, "face", "plane", [0], Array(9).fill(0));
    eq(requireMesh(cache.get(asset)).triCount.join(), "0,2");
  });
});

// 第 12 刀从同一份窗墙的存档走产品的显示、拾取和吸附接线。
const viewport = { w: 800, h: 800 };
function frontCamera(): OrbitCamera {
  const c = new OrbitCamera();
  c.target = { x: 0.002, y: 0.002, z: 0 };
  c.halfH = 0.003;
  c.pitch = Math.PI / 2;
  c.yaw = -Math.PI / 2;
  return c;
}
function boxAt(c: OrbitCamera, x: number, y: number, r: number): ScreenArea {
  const q = c.project({ x: x / 1000, y: y / 1000, z: 0 }, viewport)!;
  return { minX: q.x - r, maxX: q.x + r, minY: q.y - r, maxY: q.y + r };
}
function addBrepAttribute(d: Document, domain: string, spec: Record<string, Json>): void {
  d.runGesture([{ name: "document.asset.add_attribute", args: { asset, domain, spec } }]);
}
function hideGlass(d: Document): void {
  const { name, type, default_value, inheritance } = builtinColumnOf(PLANAR_BREP_GEOMETRY_TYPE, "face", "hidden")!;
  addBrepAttribute(d, "face", { name, type, default_value: default_value ?? [0], inheritance: { ...inheritance! } });
  patch(d, "face", "hidden", [1], [1]);
}
async function readingDocument(files?: Map<string, Uint8Array>): Promise<Document> {
  return withGeometryReadings((await inspect(files ?? await windowFiles())).open().document);
}
function brepDisplay(d: Document) {
  const show = displayGeometriesOf(d).get(asset);
  if (!show || typeof show === "string") throw new Error(String(show));
  return show;
}
const identity = Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0);
function withSecondPart(world: SnapWorld, other: SnapWorld, matrix: Float64Array, reverse = false, first = identity): SnapWorld {
  const testPart = reverse ? 1 : 0, second = ["other"];
  return {
    ...world, count: 2,
    shape: (k) => k === testPart ? world.shape(0) : other.shape(0),
    instance: (k) => k as ReturnType<SnapWorld["instance"]>,
    tier: () => 0,
    locked: () => false,
    selectLocked: () => false,
    path: (k) => k === testPart ? [] : second,
    find: (path) => !path.length ? testPart : path[0] === second[0] ? 1 - testPart : -1,
    matrix: (k) => k === testPart ? first : matrix,
    matricesInto(out) {
      out.set(first, 12 * testPart);
      out.set(matrix, 12 * (1 - testPart));
    },
  };
}

describe("BRep 第 12 刀：产品的几何读法", () => {
  it("窗框的四边进入显示、遮挡邻面和高亮，空窗与玻璃的命中经存开保持", async () => {
    const d = await readingDocument(), camera = frontCamera(), snap = openSnapCache(d, "brep-read");
    const w = () => snap.world(asset, []);
    const at = (x: number, y: number, xray = false) => {
      const world = w(), q = camera.project({ x: x / 1000, y: y / 1000, z: 0 }, viewport)!;
      return pickAt(world, snap.index(world, camera, viewport), camera, viewport, q.x, q.y,
        { tolerance: 4, kinds: { points: false, edges: false }, xray });
    };
    const show = brepDisplay(d);
    eq(show.tris.count, 30);
    eq(show.lines.edge.join(), "0,1,2,3,4,5,6,7");
    eq(show.faceEdges?.edge.join(), "0,1,2,3,7,6,5,4,4,5,6,7");
    const wallLines = Array.from(show.tris.line!.subarray(0, 8 * 3)).filter((n) => n >= 0);
    eq(wallLines.map((i) => show.lines.edge[i >> 1]).sort().join(), "0,1,2,3,4,5,6,7");
    const window = w().shape(0);
    eq(window.faces.holeAt?.join(), "4");
    eq(window.segments.face.subarray(window.segments.faceStart[4], window.segments.faceStart[5]).join(), "0,1");
    const hit = at(2, 2);
    eq(hit?.row, 1);
    eq(at(2, 2, true), null);
    eq(at(0.5, 2)?.row, 0);
    const halo = highlightAux(w(), at(0.5, 2)!, [], "pick");
    if (halo[0]?.geometry !== "lines") throw new Error("墙的高亮没有边界线");
    eq(halo[0].positions.length, 8 * 6);
    eq(halo[0].positions.slice(18, 24).join(), "0,0.004,0,0,0,0");
    hideGlass(d);
    eq(at(2, 2), null);
    eq(brepDisplay(d).tris.count, 24);
    const empty = w().shape(0);
    eq(empty.segments.face.subarray(empty.segments.faceStart[4], empty.segments.faceStart[5]).join(), "0");
    const lp = liveOf(w()).parts[0], q = camera.project({ x: 0.002, y: 0.002, z: 0 }, viewport)!;
    assert(faceDistance(lp, 0, camera, viewport, q.x, q.y) > 100);
    eq(faceUnderCursor(w(), camera, viewport, q.x, q.y), null);
    const back = Float64Array.from(identity);
    back[11] = -0.001;
    const behind = withSecondPart(w(), snap.world(asset, []), back);
    // 平移后让后面那份墙的实体部分落在前面的窗内。
    back[3] = 0.0016;
    const through = pickAt(behind, null, camera, viewport, q.x, q.y, { tolerance: 0, kinds: { points: false, edges: false } });
    eq(through?.path.join(), "other");
    const saved = await savedFiles(d);
    const before = requireMesh(finalTriMeshOf(d, asset));
    assert(d.undo());
    eq(at(2, 2)?.row, 1, "撤销隐藏重新显示玻璃");
    eq(brepDisplay(d).tris.count, 30);
    eq(requireMesh(finalTriMeshOf(d, asset)), before);
    assert(d.redo());
    eq(at(2, 2), null);
    const reopened = await readingDocument(saved);
    eq(brepDisplay(reopened).tris.count, 24);
    eq(snapTargetsOf(reopened).get(asset)?.tris.count, 8);
  });

  it("驱动软边更新的只有输入列，点位仍补算、平面改动重切，最终标记不写回", async () => {
    const d = await readingDocument(), touch = derivedAttributesOf(d).tablesTouched.subscribe();
    const before = requireMesh(finalTriMeshOf(d, asset)), show = brepDisplay(d), snap = openSnapCache(d, "brep-soft");
    const camera = frontCamera(), w = () => snap.world(asset, []);
    const oldShape = w().shape(0), sharp = () => [...evaluatedEdgeMark(d, asset, "sharp_edge")];
    eq(sharp().join(), "0,1,2,4,5,6,7");
    // 手写旧文件的未知 sharp_edge 仍按原字节保留，且不参与最终硬边。
    eq(d.reader.table(asset, "edge")!.column("sharp_edge")[4], 1);
    patch(d, "edge", "smooth", [4], [1]);
    eq(touch.take()?.get(asset)?.tables.get("edge")?.columns.join(), "sharp_edge,smooth");
    eq(requireMesh(finalTriMeshOf(d, asset)), before);
    eq(brepDisplay(d).lines.attributes.flag.array[4] & LINE_FLAG_SMOOTH, LINE_FLAG_SMOOTH);
    assert(brepDisplay(d) !== show && w().shape(0) !== oldShape);
    eq(sharp().join(), "0,1,2,5,6,7");
    const { x, y } = camera.project({ x: 0.002, y: 0.001, z: 0 }, viewport)!;
    const world = w(), index = snap.index(world, camera, viewport);
    const options = { tolerance: 3, kinds: { points: false, faces: false } };
    eq(pickAt(world, index, camera, viewport, x, y, options), null);
    eq(pickAt(world, index, camera, viewport, x, y, { ...options, softEdgesVisible: (p) => p.length === 0 })?.row, 4);
    const request = { kinds: { points: false, faces: false }, rule: "crossing" as const };
    const area = boxAt(camera, 2, 1, 4);
    eq(pickArea(world, index, camera, viewport, area, request).length, 0);
    eq(pickArea(world, index, camera, viewport, area, { ...request, softEdgesVisible: () => true })[0]?.edge.join(), "4");
    assert(freeformSnap(world, camera, viewport, x, y, 3, { has: () => false }, index)?.on?.domain !== "edge");
    assert(d.undo());
    eq(requireMesh(finalTriMeshOf(d, asset)), before);
    eq(brepDisplay(d).lines.attributes.flag.array[4] & LINE_FLAG_SMOOTH, 0);
    patch(d, "face", "selected", [1], [1]);
    eq(requireMesh(finalTriMeshOf(d, asset)), before);
    patch(d, "point", "position", [4], [1000, 1000, 9]);
    eq(requireMesh(finalTriMeshOf(d, asset)), before);
    const pl = liveOf(w()).parts[0].plane(0);
    eq(pl.d, 0);
    eq(pl.n.z, 1);
    patch(d, "face", "plane", [0], [0, 0, 0, 4000, 0, 0, 0, 4000, 4]);
    assert(requireMesh(finalTriMeshOf(d, asset)) !== before && liveOf(w()).parts[0].plane(0).n.y < 0);
    touch.close();
  });

  it("整面与碰到两档区分窗洞、凹套索和面心遮挡，刷选沿用可见覆盖", async () => {
    const d = await readingDocument();
    hideGlass(d);
    const snap = openSnapCache(d, "brep-area"), world = snap.world(asset, []), camera = frontCamera();
    const kinds = { points: false, edges: false };
    const faces = (area: ScreenArea, faceRule: "window" | "crossing", xray = false, view = world) =>
      pickArea(view, null, camera, viewport, area, { kinds, faceRule, xray, only: (p) => p.length === 0 })[0]?.face.join() ?? "";
    const full = boxAt(camera, 2, 2, 290), hole = boxAt(camera, 2, 2, 20), wall = boxAt(camera, 0.6, 2, 20);
    eq(faces(full, "window"), "0");
    eq(faces(hole, "crossing"), "");
    eq(faces(hole, "crossing", true), "0");
    eq(faces(wall, "crossing"), "0");
    eq(faces(wall, "crossing", true), "");
    const lasso = { pts: [[-1, -1], [5, -1], [5, 5], [2.3, 5], [2.3, 3.6], [1.7, 3.6], [1.7, 5], [-1, 5]]
      .map(([x, y]) => camera.project({ x: x / 1000, y: y / 1000, z: 0 }, viewport)!) };
    eq(faces(lasso, "window", true), "", "四角都在，墙边穿过凹口");
    const blocker = await readingDocument(await wallFiles([[0, 0], [1, 0], [1, 1], [0, 1]], [[0, 1, 2, 3]]));
    const other = openSnapCache(blocker, "cover").world(asset, []);
    const placement = Float64Array.from(identity);
    placement[3] = -0.0003; placement[7] = -0.0003; placement[11] = 0.001;
    eq(faces(full, "window", false, withSecondPart(world, other, placement)), "0", "只挡角仍可整框选中");
    placement[3] = 0.0017; placement[7] = 0.0017;
    const blocked = withSecondPart(world, other, placement);
    eq(faces(full, "window", false, blocked), "");
    eq(faces(wall, "crossing", false, blocked), "");
    eq(faces(full, "window", true, blocked), "0");
    eq(pickArea(blocked, null, camera, viewport, wall, { kinds, rule: "crossing" })[0]?.face.join(), "0");
  });

  it("格心落在窗内时只取跨过窗框而有正面积的格，改洞角后补算等于从头算", async () => {
    const d = await readingDocument(), name = "window_uv";
    addBrepAttribute(d, "corner", { name, type: "float_with_unit", unit: "px", tuple_size: 2,
      inheritance: { merge: "first", grown: "default_value", differ: "quiet", interpolation: "linear" }, default_value: [null, null] });
    patch(d, "corner", name, [0, 1, 2, 3, 4, 5, 6, 7], [0, 0, 7, 0, 7, 7, 0, 7, 1.25, 1.25, 1.25, 5, 5, 5, 5, 1.25]);
    const department = texelOwnersOf(d), get = () => department.of(asset, name)!;
    const owners = get();
    eq(owners.blockFaces.map((f) => f.join()).join("|"), "0|");
    eq(owners.polygonOn(0)?.holeAt?.join(), "4");
    eq(owners.blockAt(2, 2), -1);
    eq(owners.blockAt(1, 2), 0);
    eq(owners.sample(1, 2)?.u, 1.25);
    const tm = requireMesh(finalTriMeshOf(d, asset)), attrs = derivedAttributesOf(d).get(asset).final;
    const uvDisplay = GEOMETRY_READINGS.planar_brep.display.from(attrs, tm, {}, [name]);
    if (typeof uvDisplay === "string") throw new Error(uvDisplay);
    assert(Number.isFinite(uvDisplay.uvs[name].array[0]));
    eq(Number.isNaN(uvDisplay.uvs[name].array[48]), true);
    patch(d, "corner", name, [4, 5], [2, 1.25, 2, 5]);
    eq(get().blockAt(1, 2), 0);
    eq(get().sample(1, 2)?.u, 1.5);
    const data = (v: ReturnType<typeof get>) => [Array.from(v.owner), Array.from(v.polygonOn(0)!), v.sample(2, 2)];
    eq(JSON.stringify(data(get())), JSON.stringify(data(department.fromScratch(`${asset}/${name}`) as ReturnType<typeof get>)));
    patch(d, "corner", name, [4], Float64Array.of(NaN, 1.25));
    eq(get().polygonOn(0), null, "洞上一个角无效会令整张墙失去画布位置");
  });

  it("面面交线用真实切法穿窗，两种摆放顺序相同，软边不经面交线复活", async () => {
    const d = await readingDocument(), cut = await readingDocument(await wallFiles([[0, 0], [4, 0], [4, 4], [0, 4]], [[0, 1, 2, 3]]));
    hideGlass(d);
    const snap = openSnapCache(d, "brep-cross"), other = openSnapCache(cut, "brep-cutter").world(asset, []), camera = frontCamera();
    const vertical = Float64Array.of(1, 0, 0, 0, 0, 0, -1, 0.002, 0, 1, 0, -0.002);
    const plane = { n: { x: 0, y: 0, z: 1 }, d: 0 };
    const crosses = (world: SnapWorld) => buildTargets({ L: liveOf(world, (p) => camera.project(p, viewport)), pf: camera, vp: viewport,
      x: 400, y: 400, radiusPx: 500, eps: { point: 10, edge: 6, line: 6 }, plane, hand: handView(NO_HAND), own: new WeakMap() })
      .filter((t) => t.tag.kind === "cross").map((t) => {
        if (t.locus.dim !== 1 || t.locus.len === undefined) throw new Error("面交线必须是线段");
        const lo = t.locus.a.x, hi = lo + t.locus.dir.x * t.locus.len;
        return [Math.round(Math.min(lo, hi) * 1000), Math.round(Math.max(lo, hi) * 1000)];
      }).sort((a, b) => a[0] - b[0]);
    const world = snap.world(asset, []);
    eq(JSON.stringify(crosses(withSecondPart(world, other, vertical))), "[[0,1],[3,4]]");
    eq(JSON.stringify(crosses(withSecondPart(world, other, vertical, true))), "[[0,1],[3,4]]");
    vertical[7] = 0.003;
    eq(JSON.stringify(crosses(withSecondPart(world, other, vertical))), "[[0,4]]");
    const grazing = Float64Array.of(1, 0, 0, 0, 1, 0, 1, 0.002, 0, 1, 0, -0.002);
    eq(JSON.stringify(crosses(withSecondPart(world, other, grazing))), "[[0,2]]", "擦窗角时墙上的区间连续");
    const far = 2 ** 32 - 1;
    const moved = Float64Array.from(identity), farCut = Float64Array.from(vertical);
    for (const i of [3, 7, 11]) { moved[i] += far; farCut[i] += far; }
    const moveBoth = withSecondPart(world, other, farCut, false, moved);
    camera.target = { x: 0.002 + far, y: 0.002 + far, z: far };
    const remoteRanges = crosses(moveBoth).map((interval) => interval.map((x) => x - far * 1000));
    eq(JSON.stringify(remoteRanges), "[[0,4]]");
    camera.target = { x: 0.002, y: 0.002, z: 0 };
    // 两张真正共享棱边的面。沿这条线的一段有软边身份时不生成交线目标。
    const folded = await readingDocument(await windowFiles());
    patch(folded, "face", "plane", [1], [1000, 1000, 0, 3000, 1000, 0, 1000, 3000, 5]);
    const fold = openSnapCache(folded, "brep-fold");
    eq(JSON.stringify(crosses(fold.world(asset, []))), "[[1,3]]");
    patch(folded, "edge", "smooth", [4], [1]);
    eq(crosses(fold.world(asset, [])).length, 0);
  });

  it("同一张墙跨真桥来回两次，显示一根线，给两侧各自朝内的方向", async () => {
    const files = await wallFiles(
      [[0, 0], [10, 0], [10, 10], [0, 10], [2, 2], [2, 6], [6, 6], [6, 2]],
      [[0, 4, 5, 6, 7, 4, 0, 1, 2, 3]],
    );
    const d = await readingDocument(files), shown = brepDisplay(d), bridge = 0;
    const n = shown.lines.edge.indexOf(bridge);
    const { w1, w2 } = shown.lines.attributes;
    assert(w1.array[3 * n] !== 0);
    eq(w1.array[3 * n] + w2.array[3 * n], 0);
    eq(w1.array[3 * n + 1] + w2.array[3 * n + 1], 0);
    const t = snapTargetsOf(d).get(asset)!;
    eq(t.segments.face.subarray(t.segments.faceStart[n], t.segments.faceStart[n + 1]).join(), "0");
  });

  it("三角形区间合并共线边和接缝，滤除只接触一点与退化三角形", () => {
    const p = (x: number, y: number) => ({ x, y });
    for (const dy of [0, 1e-14, 1e-9]) {
      const a = p(0, 0), b = p(2, dy), c = p(2, 1), d = p(0, 1), dir = p(1, 0);
      const touching = [p(3, 0), p(4, 1), p(4, 2)] as const;
      const degenerate = [p(4, 0), p(5, 0), p(6, 0)] as const;
      const line = (tri: (readonly [typeof a, typeof a, typeof a])[]) =>
        JSON.stringify(lineTriangleIntervals(dir, [...tri, touching, degenerate], 1e-12));
      eq(line([[a, b, c], [a, c, d]]), dy < 1e-12 ? "[[0,2]]" : "[]");
      eq(line([[a, b, d], [b, c, d]]), dy < 1e-12 ? "[[0,2]]" : "[]");
    }
  });
});
