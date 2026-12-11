// test/file-protocol-columns.test.ts —— 存了再开：用户挂的列一路走得通（文件协议收尾，2026-12-04）。
// created 2026-12-04 by Claude Fable 5.2。
// user 12-04：「你有不认识的列的时候，一定是必须得通过的」「元婴开口可以」「我们需要设计不同图元的默认继承规则……没有填的自动转默认……披露」「内核里面带着不认识的键，可以」。
// 经产品那一条路：文档的口（标准的登记单）→ app 壳的开存文件 → 文件库。对照都是算出来的：存之前的样子和开回来的样子比。
//   一、命令加列没写继承规则 = 同一条命令里照 mesh 的默认继承规则表补进声明，命令说一声；不认识的种类、带着的键照收。
//   二、存了再开：每一列的声明和数一样；进门没有要说的事（都明写了）。
//   三、手改包里的文件头：去掉一列的继承规则、把一列的继承规则换成不认识的词、加一个不认识的键 → 照开；没写的照表补上、不认识的原样带着，
//       进门各说一句；再存，补上的写进了文件、带着的原样在文件里。
//   四、内核的块 transform 里多一个不认识的键：摆放照读认识的那几样。
//   五（文件协议收尾工单第 2 刀，2026-12-04）：角的 edge 这一列文件里没有 = 打开时照别的真相列恢复，说一句，表和存之前一样；边的 point 没有 = 不恢复（推不回来）。
//       带量纲的列单位那句话程序没登记过：照收、原样带着（上面那几列里的 spawn_rate）。
import { describe, it, eq, assert } from "./runner.mjs";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, type Document } from "../src/document-model/document/index.ts";
import { documentBuild, inspectPackage } from "../src/systems/document-lifecycle/document-file.ts";
import { memoryFiles } from "../src/catsup-file/index.ts";
import { readSafetensors, writeSafetensors } from "../src/utilities/binary-layout/index.ts";
import { meshDefaultInheritance } from "../src/document-model/geometry-type/index.ts";
import { parseTransform } from "../src/document-model/expansion/placement.ts";
import { savedFiles } from "./document-file-kit.ts";
import { FREEFORM } from "../src/freeform/index.ts";

const J = (v: unknown) => JSON.stringify(v);
const gid = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const A = gid(1);
const sources = () => { let n = 0; return { mintEtag: () => `e${++n}`, now: () => `t${n}` }; };
const OPTS = () => ({ types: STANDARD_TYPES, sources: sources(), registrations: STANDARD_REGISTRATIONS });
/** 一样东西的全部列：表名.列名 → [声明, 数]。列照名字排（列在表里的先后不进文件）。 */
function columns(d: Document, g: string): Record<string, [unknown, string]> {
  const out: Record<string, [unknown, string]> = {};
  for (const domain of [...d.reader.domains(g)].sort()) {
    const t = d.reader.table(g, domain)!;
    for (const spec of [...t.columns()].sort((a, b) => (a.name < b.name ? -1 : 1))) out[`${domain}.${spec.name}`] = [spec, Array.from({ length: t.end * (spec.tuple_size ?? 1) }, (_, i) => String(t.column(spec.name)[i])).join()];
  }
  return out;
}
const GEOMETRY = `workpiece/definitions/${A}/geometry.safetensors`;
/** 改包里那份几何的文件头里的声明（数不动）。 */
function editDeclarations(files: Map<string, Uint8Array>, fn: (list: Record<string, unknown>[]) => void): Map<string, Uint8Array> {
  const { header, tensors } = readSafetensors(files.get(GEOMETRY)!);
  const list = JSON.parse(header.meta.attributes) as Record<string, unknown>[];
  fn(list);
  return new Map(files).set(GEOMETRY, writeSafetensors(tensors, { ...header.meta, attributes: JSON.stringify(list) }));
}
const declarationsOf = (files: Map<string, Uint8Array>): Record<string, unknown>[] => JSON.parse(readSafetensors(files.get(GEOMETRY)!).header.meta.attributes);
const dec = (list: Record<string, unknown>[], domain: string, name: string) => list.find((x) => x.domain === domain && x.name === name)!;

function started(): { d: Document } {
  const d = createDocument(OPTS());
  d.runGesture([{ name: "document.asset.add", args: { asset: A, type: "definitions", properties: { name: { value: "a" }, geometry_type: { value: "mesh" } } } }]);
  d.runGesture([
    { name: "document.asset.add_elements", args: { asset: A, domain: "point", count: 2, values: { position: [0, 0, 0, 1e6, 0, 0] } } },
    { name: "document.asset.add_elements", args: { asset: A, domain: "face", count: 1 } },
    // 用户挂的列：没写继承规则。单位那句话是程序没登记过的（user 12-04：「原样带着」）。
    { name: "document.asset.add_attribute", args: { asset: A, domain: "face", spec: { name: "spawn_rate", type: "float_with_unit", unit: "spawns/min" }, values: [0.25] } },
    { name: "document.asset.add_attribute", args: { asset: A, domain: "face", spec: { name: "is_trigger", type: "bool" } } },
    { name: "document.asset.add_attribute", args: { asset: A, domain: "point", spec: { name: "weight", type: "generic_float", unknown_fields: { ui: { widget: "slider" } } }, values: [0.5, 2] } },
    // 不认识的种类（照存法带着）
    { name: "document.asset.add_attribute", args: { asset: A, domain: "point", spec: { name: "q", type: "unknown", store: "f64", tuple_size: 4, unknown_fields: { type: "quaternion" } }, values: [0, 0, 0, 1, 0, 0, 1, 0] } },
    // 自己写了继承规则的：照写的
    { name: "document.asset.add_attribute", args: { asset: A, domain: "edge", spec: { name: "crease", type: "generic_float", inheritance: { merge: "same", grown: "empty", differ: "quiet" } } } },
  ]);
  return { d };
}

describe("文件协议收尾：用户挂的列存了再开", () => {
  it("默认的继承规则表：并成一行只看种类（布尔 = 有一个就算，别的 = 取第一个）；凭空长出来面上跟旁边，行号列、不认识的种类、点边角填默认值；值不一样一律说", () => {
    const of = (domain: string, type: string) => { const r = meshDefaultInheritance(domain, { name: "x", type } as never); return r && `${r.merge}/${r.grown}/${r.differ}`; };
    eq(of("face", "bool"), "any/neighbour/say"); eq(of("face", "generic_float"), "first/neighbour/say"); eq(of("face", "enum"), "first/neighbour/say");
    eq(of("face", "index"), "first/empty/say"); eq(of("face", "unknown"), "first/empty/say");
    for (const d of ["point", "edge", "corner"]) { eq(of(d, "bool"), "any/empty/say"); eq(of(d, "int_with_unit"), "first/empty/say"); }
    eq(of("active", "bool"), null, "四张表之外不归 mesh 管");
  });
  it("命令加列没写继承规则 = 照表补进声明；不认识的种类、带着的键照收", () => {
    const { d } = started(), c = columns(d, A);
    eq(J(c["face.spawn_rate"][0]), '{"name":"spawn_rate","type":"float_with_unit","unit":"spawns/min","inheritance":{"merge":"first","grown":"neighbour","differ":"say","interpolation":"linear"}}');
    eq(J(c["face.is_trigger"][0]), '{"name":"is_trigger","type":"bool","inheritance":{"merge":"any","grown":"neighbour","differ":"say","interpolation":"nearest"}}');
    eq(J(c["point.weight"][0]), '{"name":"weight","type":"generic_float","inheritance":{"merge":"first","grown":"empty","differ":"say","interpolation":"linear"},"unknown_fields":{"ui":{"widget":"slider"}}}');
    eq(J(c["point.q"][0]), '{"name":"q","type":"unknown","store":"f64","tuple_size":4,"inheritance":{"merge":"first","grown":"empty","differ":"say","interpolation":"nearest"},"unknown_fields":{"type":"quaternion"}}');
    eq(J(c["edge.crease"][0]), '{"name":"crease","type":"generic_float","inheritance":{"merge":"same","grown":"empty","differ":"quiet","interpolation":"linear"}}', "自己写了的照写的（只缺 interpolation 那一栏 = 照表补这一栏）");
    eq(d.checkRules().length, 0, "规矩都过");
    // 补了什么，命令说一声
    d.runGesture([{ name: "document.asset.add_attribute", args: { asset: A, domain: "corner", spec: { name: "uv_island", type: "generic_int" } } }]);
    eq(J(d.lastComments()), '[{"code":"inheritDefaulted","domain":"corner","column":"uv_island","merge":"first","grown":"empty","differ":"say","interpolation":"nearest"}]');
  });
  it("存了再开：每一列的声明和数一样；进门没有要说的事", async () => {
    const { d } = started(), before = columns(d, A);
    const files = await savedFiles(d);
    const door = await inspectPackage(memoryFiles(files), { build: documentBuild(OPTS()) });
    eq(J([door.blocking, door.droppable]), "[[],[]]");
    eq(J(door.columnNotes.filter((n) => n.code !== "columnTypeNotKnown" && n.code !== "columnKeysCarried")), "[]", "继承规则都明写在文件里：没有补的");
    eq(J(door.columnNotes.map((n) => [n.code, n.domain, n.column]).sort()), J([["columnKeysCarried", "point", "weight"], ["columnTypeNotKnown", "point", "q"]]), "带着的两样各说一句");
    const d2 = door.open().document;
    eq(J(columns(d2, A)), J(before));
    eq(d2.checkpoint.dirty, false, "刚打开不算改过");
  });
  it("包里一列的继承规则只有三栏（interpolation 这一栏出来之前写的）：照开，照默认表补这一栏、说一句；再存，四栏都写进文件", async () => {
    const { d } = started();
    const files = editDeclarations(await savedFiles(d), (list) => {
      const inh = dec(list, "edge", "crease").inheritance as Record<string, unknown>;
      delete inh.interpolation;
    });
    const door = await inspectPackage(memoryFiles(files), { build: documentBuild(OPTS()) });
    eq(J([door.blocking, door.droppable]), "[[],[]]", "不挡、不问丢不丢");
    eq(J(door.columnNotes.filter((n) => n.code === "interpolationDefaulted").map((n) => [`${n.domain}.${n.column}`, n.interpolation])), '[["edge.crease","linear"]]');
    const d2 = door.open().document;
    eq(J(columns(d2, A)["edge.crease"][0]), '{"name":"crease","type":"generic_float","inheritance":{"merge":"same","grown":"empty","differ":"quiet","interpolation":"linear"}}', "别的三栏照文件里写的");
    eq(J(dec(declarationsOf(await savedFiles(d2)), "edge", "crease").inheritance), '{"merge":"same","grown":"empty","differ":"quiet","interpolation":"linear"}', "补上的这一栏存进了文件");
  });
  it("包里一列没写继承规则、一列的继承规则是不认识的词、一列多一个不认识的键：照开；没写的照表补上、不认识的原样带着，各说一句；再存，补上的写进文件、带着的原样在", async () => {
    const { d } = started();
    const files = editDeclarations(await savedFiles(d), (list) => {
      delete dec(list, "face", "spawn_rate").inheritance;
      dec(list, "face", "is_trigger").inheritance = { merge: "majority", grown: "empty", differ: "say" };
      dec(list, "edge", "crease").plugin_version = "2.1";
    });
    const door = await inspectPackage(memoryFiles(files), { build: documentBuild(OPTS()) });
    eq(J([door.blocking, door.droppable]), "[[],[]]", "不挡、不问丢不丢");
    const notes = door.columnNotes.map((n) => J([n.code, `${n.domain}.${n.column}`, n.merge ?? n.keys ?? n.type ?? ""])).sort();
    eq(J(notes), J([
      J(["columnKeysCarried", "edge.crease", "plugin_version"]), J(["columnKeysCarried", "point.weight", "ui"]), J(["columnTypeNotKnown", "point.q", "quaternion"]),
      J(["inheritDefaulted", "face.is_trigger", "any"]), J(["inheritDefaulted", "face.spawn_rate", "first"]), J(["inheritNotRecognized", "face.is_trigger", ""]),
    ].sort()));
    const d2 = door.open().document, c = columns(d2, A);
    eq(J(c["face.spawn_rate"][0]), '{"name":"spawn_rate","type":"float_with_unit","unit":"spawns/min","inheritance":{"merge":"first","grown":"neighbour","differ":"say","interpolation":"linear"}}', "照表补上了");
    eq(J(c["face.is_trigger"][0]), '{"name":"is_trigger","type":"bool","inheritance":{"merge":"any","grown":"neighbour","differ":"say","interpolation":"nearest"},"unknown_fields":{"inheritance":{"merge":"majority","grown":"empty","differ":"say"}}}', "不认识的那一份带着，程序照默认办");
    eq(J(c["edge.crease"][0]), '{"name":"crease","type":"generic_float","inheritance":{"merge":"same","grown":"empty","differ":"quiet","interpolation":"linear"},"unknown_fields":{"plugin_version":"2.1"}}');
    eq(d2.checkRules().length, 0);
    const again = declarationsOf(await savedFiles(d2));
    eq(J(dec(again, "face", "spawn_rate").inheritance), '{"merge":"first","grown":"neighbour","differ":"say","interpolation":"linear"}', "补上的这一次存进了文件");
    eq(J(dec(again, "face", "is_trigger").inheritance), '{"merge":"majority","grown":"empty","differ":"say"}', "不认识的继承规则原样写回");
    eq(dec(again, "edge", "crease").plugin_version, "2.1", "不认识的键原样写回");
    eq(dec(again, "point", "q").type, "quaternion", "不认识的种类的词原样写回");
  });
  it("角的 edge 文件里没有：打开时照别的真相列恢复，说一句，表和存之前一样，再存写进文件；边的 point 没有：不恢复，这样东西在门口列出来", async () => {
    const opts = () => ({ types: STANDARD_TYPES, sources: sources(), registrations: [...STANDARD_REGISTRATIONS, FREEFORM.registration] });
    const d = createDocument(opts());
    d.runGesture([{ name: "document.asset.add", args: { asset: A, type: "definitions", properties: { name: { value: "a" }, geometry_type: { value: "mesh" } } } }]);
    d.runGesture([{ name: "mesh.add_primitive", args: { asset: A, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 2, 3] } }]);
    // 一条不在任何面上的边（从角推不回来的那一种）
    const n = d.reader.table(A, "point")!.end;
    d.runGesture([{ name: "document.asset.add_elements", args: { asset: A, domain: "point", count: 2, values: { position: [5e6, 0, 0, 6e6, 0, 0] } } }, { name: "document.asset.add_elements", args: { asset: A, domain: "edge", count: 1, values: { point: [n, n + 1] } } }]);
    eq(d.checkRules().length, 0);
    const before = columns(d, A), saved = await savedFiles(d);
    /** 包里那份几何去掉一列：声明和它的数组都拿走。 */
    const without = (domain: string, name: string): Map<string, Uint8Array> => {
      const { header, tensors } = readSafetensors(saved.get(GEOMETRY)!);
      const list = JSON.parse(header.meta.attributes) as Record<string, unknown>[], gone = dec(list, domain, name), rest = new Map(tensors);
      rest.delete(gone.array as string);
      return new Map(saved).set(GEOMETRY, writeSafetensors(rest, { ...header.meta, attributes: JSON.stringify(list.filter((x) => x !== gone)) }));
    };
    const door = await inspectPackage(memoryFiles(without("corner", "edge")), { build: documentBuild(opts()) });
    eq(J([door.blocking, door.droppable]), "[[],[]]", "不挡、不问丢不丢");
    eq(J(door.columnNotes.map((x) => [x.code, x.domain, x.column])), '[["truthColumnRestored","corner","edge"]]', "说一句");
    const d2 = door.open().document;
    eq(J(columns(d2, A)), J(before), "恢复出来的和存之前的一样（每个角的边只有一个答案）");
    eq(d2.checkRules().length, 0);
    assert(declarationsOf(await savedFiles(d2)).some((x) => x.domain === "corner" && x.name === "edge"), "再存：这一列写进了文件");
    const bad = await inspectPackage(memoryFiles(without("edge", "point")), { build: documentBuild(opts()) });
    eq(bad.columnNotes.length, 0, "边的 point 不恢复");
    assert(bad.blocking.length + bad.droppable.length > 0, "缺了必须有的一列：这样东西在门口列出来");
  });
  it("内核的块 transform 里多出不认识的键：照读认识的那几样（rotation 里面同样）", () => {
    eq(J(parseTransform({ position: [1, 2, 3], pivot: [0, 0, 0], rotation: { axis: [0, 0, 1], angle: 90, order: "xyz" } })), '{"position":[1,2,3],"rotation":{"axis":[0,0,1],"angle":90}}');
    eq(parseTransform({ position: [1, 2] }), null, "认识的键的值样子不对 = 认不出");
  });
});
