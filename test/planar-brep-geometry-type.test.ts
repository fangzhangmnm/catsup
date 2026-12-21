// 第九刀的手写窗洞样本，走产品的存开入口和逐条命令的元婴校验。
// GPT-6.2 Sol（Codex，型号由用户在本次会话确认）· 2026-12-21
import { assert, describe, eq, it } from "./runner.mjs";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, type Document } from "../src/document-model/document/index.ts";
import { activeSelectionOf, builtinColumnOf, MESH_GEOMETRY_TYPE, PLANAR_BREP_GEOMETRY_TYPE } from "../src/document-model/geometry-type/index.ts";
import { APIRegistry, DOCUMENT_MODEL_API } from "../src/systems/api/index.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import type { PickHit } from "../src/systems/pick/index.ts";
import { activeCalls, areaCalls, clickCalls, selectionView, wholeLayerCalls } from "../src/systems/select/index.ts";
import { readSafetensors, writeSafetensors, type Tensor } from "../src/utilities/binary-layout/index.ts";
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
    put("face.selected", flags([1, 0]));
    put("edge.smooth", flags([0, 0, 0, 1, 0, 0, 0, 0]));
    put("edge.sharp_edge", flags([0, 0, 0, 0, 1, 0, 0, 0]));
    put("hole.face", indexes([0]));
    put("hole.corner", indexes([4]));
    put("active.face", indexes([0]));
  });
}

const patch = (d: Document, domain: string, attribute: string, indices: number[], values: number[]) =>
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
