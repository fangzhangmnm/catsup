// test/file-protocol-columns.test.ts —— 存了再开：用户挂的列一路走得通（文件协议收尾，2026-12-04）。
// created 2026-12-04 by Claude Fable 5.2。edited 2026-12-24 by Claude Code：加「元婴收的列都存得下、打得开」那一条（bool 明写宽 1 存得下打不开，随机测试造列时宽 1 一律省略，没碰到过）。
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
import { carried } from "../src/systems/modifiers/carry.ts";
import { Modifier } from "../src/systems/modifiers/modifier.ts";
import { SubdivisionModifier } from "../src/systems/modifiers/subdivision.ts";
import { version } from "../src/backward-compatibility/index.ts";
import { attributeTablesOf } from "../src/utilities/attribute-tables/index.ts";
import { savedFiles } from "./document-file-kit.ts";
import { FREEFORM } from "../src/freeform/index.ts";
import { runAny, lastSaidOf } from "./document-walk-kit.ts";   // 元婴返工工单第 6 刀：mesh.* 经 APIRegistry（照名字分路）

const { readdirSync, readFileSync } = (await import("node:fs" as string)) as { readdirSync(p: URL, o: { recursive: true }): string[]; readFileSync(p: URL, enc: string): string };
const throws = (f: () => unknown, re: RegExp, what: string): void => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e !== null && re.test(String(e)), `${what}: ${String(e)}`); };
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
  runAny(d, [{ name: "document.asset.add", args: { asset: A, type: "definitions", properties: { name: { value: "a" }, geometry_type: { value: "mesh" } } } }]);
  runAny(d, [
    { name: "document.asset.add_elements", args: { asset: A, domain: "point", count: 2, values: { position: [0, 0, 0, 1e6, 0, 0] } } },
    { name: "document.asset.add_elements", args: { asset: A, domain: "face", count: 1 } },
    // 用户挂的列：没写继承规则。单位那句话是程序没登记过的（user 12-04：「原样带着」）。
    { name: "document.asset.add_attribute", args: { asset: A, domain: "face", spec: { name: "spawn_rate", type: "float_with_unit", unit: "spawns/min" }, values: [0.25] } },
    { name: "document.asset.add_attribute", args: { asset: A, domain: "face", spec: { name: "is_trigger", type: "bool" } } },
    { name: "document.asset.add_attribute", args: { asset: A, domain: "point", spec: { name: "weight", type: "generic_float", unknown_fields: { ui: { widget: "slider" } } }, values: [0.5, 2] } },
    // 不认识的种类（照存法带着）
    { name: "document.asset.add_attribute", args: { asset: A, domain: "point", spec: { name: "q", type: "unknown", store: "f64", tuple_size: 4, unknown_fields: { type: "quaternion" } }, values: [0, 0, 0, 1, 0, 0, 1, 0] } },
    // 自己写了继承规则的：照写的
    { name: "document.asset.add_attribute", args: { asset: A, domain: "edge", spec: { name: "crease", type: "generic_float", inheritance: { merge: "same", grown: "default_value", differ: "quiet" } } } },
  ]);
  return { d };
}

describe("文件协议收尾：用户挂的列存了再开", () => {
  it("默认的继承规则表：并成一行只看种类（布尔 = 有一个就算，别的 = 取第一个）；凭空长出来面上、角上跟旁边，行号列、不认识的种类、点边填默认值；值不一样一律说", () => {
    const of = (domain: string, type: string) => { const r = meshDefaultInheritance(domain, { name: "x", type } as never); return r && `${r.merge}/${r.grown}/${r.differ}`; };
    for (const d of ["face", "corner"]) {
      eq(of(d, "bool"), "any/neighbour/say"); eq(of(d, "generic_float"), "first/neighbour/say"); eq(of(d, "enum"), "first/neighbour/say");
      eq(of(d, "index"), "first/default_value/say"); eq(of(d, "unknown"), "first/default_value/say");
    }
    for (const d of ["point", "edge"]) { eq(of(d, "bool"), "any/default_value/say"); eq(of(d, "int_with_unit"), "first/default_value/say"); }
    eq(of("active", "bool"), null, "四张表之外不归 mesh 管");
  });
  it("命令加列没写继承规则 = 照表补进声明；不认识的种类、带着的键照收", () => {
    const { d } = started(), c = columns(d, A);
    eq(J(c["face.spawn_rate"][0]), '{"name":"spawn_rate","type":"float_with_unit","unit":"spawns/min","inheritance":{"merge":"first","grown":"neighbour","differ":"say","interpolation":"linear"},"default_value":[0]}');
    eq(J(c["face.is_trigger"][0]), '{"name":"is_trigger","type":"bool","inheritance":{"merge":"any","grown":"neighbour","differ":"say","interpolation":"nearest"},"default_value":[0]}');
    eq(J(c["point.weight"][0]), '{"name":"weight","type":"generic_float","inheritance":{"merge":"first","grown":"default_value","differ":"say","interpolation":"linear"},"default_value":[0],"unknown_fields":{"ui":{"widget":"slider"}}}');
    eq(J(c["point.q"][0]), '{"name":"q","type":"unknown","store":"f64","tuple_size":4,"inheritance":{"merge":"first","grown":"default_value","differ":"say","interpolation":"nearest"},"default_value":[0,0,0,0],"unknown_fields":{"type":"quaternion"}}');
    eq(J(c["edge.crease"][0]), '{"name":"crease","type":"generic_float","inheritance":{"merge":"same","grown":"default_value","differ":"quiet","interpolation":"linear"},"default_value":[0]}', "自己写了的照写的（只缺 interpolation 那一栏 = 照表补这一栏）");
    eq(d.checkRules().length, 0, "规矩都过");
    // 补了什么，命令说一声
    runAny(d, [{ name: "document.asset.add_attribute", args: { asset: A, domain: "corner", spec: { name: "uv_island", type: "generic_int" } } }]);
    eq(J(lastSaidOf(d)), '[{"code":"inheritDefaulted","domain":"corner","column":"uv_island","merge":"first","grown":"neighbour","differ":"say","interpolation":"nearest"},{"code":"defaultValueDefaulted","domain":"corner","column":"uv_island","default_value":"[0]"}]');
  });
  it("元婴收的列都存得下、打得开、再存字节一样：每一种种类配每一种宽度的写法（没写、明写 1、2、64），空表和有行的表", async () => {
    const extra: Record<string, object> = { bool: {}, enum: { names: ["a", "b"] }, index: { of: "point" }, float_with_unit: { unit: "m" }, int_with_unit: { unit: "1" }, generic_float: {}, generic_int: {} };
    const kinds = [...Object.entries(extra).map(([type, more]) => ({ label: type, type, more })), ...["f64", "i32", "u8", "bool"].map((store) => ({ label: `unknown_${store}`, type: "unknown", more: { store, unknown_fields: { type: "colour" } } }))];
    const accepted: string[] = [];
    for (const { label, type, more } of kinds) for (const w of [undefined, 1, 2, 64, 65]) {
      const { d } = started(), form = `${label} ${w ?? "-"}`, spec = { name: "x", type, ...more, ...(w === undefined ? {} : { tuple_size: w }) };
      try {
        runAny(d, [
          { name: "document.asset.add_attribute", args: { asset: A, domain: "face", spec, values: Array.from({ length: w ?? 1 }, (_, i) => (i + 1) % 2) } },
          { name: "document.asset.add_attribute", args: { asset: A, domain: "mine", spec } },
        ]);
      } catch { continue; }
      accepted.push(form);
      const before = columns(d, A), files = await savedFiles(d), door = await inspectPackage(memoryFiles(files), { build: documentBuild(OPTS()) });
      eq(J([door.blocking, door.droppable]), "[[],[]]", form);
      const again = door.open();
      eq(J(columns(again.document, A)), J(before), form);
      eq(J([...(await savedFiles(again.document)).get(GEOMETRY)!]), J([...files.get(GEOMETRY)!]), form);
    }
    eq(accepted.join(), kinds.flatMap(({ label }) => (label === "bool" ? ["-", 1] : ["-", 1, 2, 64]).map((w) => `${label} ${w}`)).join(), "收哪些：bool 只许一个数，别的 1 到 64");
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
    eq(J(columns(d2, A)["edge.crease"][0]), '{"name":"crease","type":"generic_float","inheritance":{"merge":"same","grown":"default_value","differ":"quiet","interpolation":"linear"},"default_value":[0]}', "别的三栏照文件里写的");
    eq(J(dec(declarationsOf(await savedFiles(d2)), "edge", "crease").inheritance), '{"merge":"same","grown":"default_value","differ":"quiet","interpolation":"linear"}', "补上的这一栏存进了文件");
  });
  it("包里一列没写继承规则、一列的继承规则是不认识的词、一列多一个不认识的键：照开；没写的照表补上、不认识的原样带着，各说一句；再存，补上的写进文件、带着的原样在", async () => {
    const { d } = started();
    const files = editDeclarations(await savedFiles(d), (list) => {
      delete dec(list, "face", "spawn_rate").inheritance;
      dec(list, "face", "is_trigger").inheritance = { merge: "majority", grown: "default_value", differ: "say" };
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
    eq(J(c["face.spawn_rate"][0]), '{"name":"spawn_rate","type":"float_with_unit","unit":"spawns/min","inheritance":{"merge":"first","grown":"neighbour","differ":"say","interpolation":"linear"},"default_value":[0]}', "照表补上了");
    eq(J(c["face.is_trigger"][0]), '{"name":"is_trigger","type":"bool","inheritance":{"merge":"any","grown":"neighbour","differ":"say","interpolation":"nearest"},"default_value":[0],"unknown_fields":{"inheritance":{"merge":"majority","grown":"default_value","differ":"say"}}}', "不认识的那一份带着，程序照默认办");
    eq(J(c["edge.crease"][0]), '{"name":"crease","type":"generic_float","inheritance":{"merge":"same","grown":"default_value","differ":"quiet","interpolation":"linear"},"default_value":[0],"unknown_fields":{"plugin_version":"2.1"}}');
    eq(d2.checkRules().length, 0);
    const again = declarationsOf(await savedFiles(d2));
    eq(J(dec(again, "face", "spawn_rate").inheritance), '{"merge":"first","grown":"neighbour","differ":"say","interpolation":"linear"}', "补上的这一次存进了文件");
    eq(J(dec(again, "face", "is_trigger").inheritance), '{"merge":"majority","grown":"default_value","differ":"say"}', "不认识的继承规则原样写回");
    eq(dec(again, "edge", "crease").plugin_version, "2.1", "不认识的键原样写回");
    eq(dec(again, "point", "q").type, "quaternion", "不认识的种类的词原样写回");
  });
  it("角的 edge 文件里没有：打开时照别的真相列恢复，说一句，表和存之前一样，再存写进文件；边的 point 没有：不恢复，这样东西在门口列出来", async () => {
    const opts = () => ({ types: STANDARD_TYPES, sources: sources(), registrations: [...STANDARD_REGISTRATIONS] });
    const d = createDocument(opts());
    runAny(d, [{ name: "document.asset.add", args: { asset: A, type: "definitions", properties: { name: { value: "a" }, geometry_type: { value: "mesh" } } } }]);
    runAny(d, [{ name: "mesh.add_primitive", args: { asset: A, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 2, 3] } }]);
    // 一条不在任何面上的边（从角推不回来的那一种）
    const n = d.reader.table(A, "point")!.end;
    runAny(d, [{ name: "document.asset.add_elements", args: { asset: A, domain: "point", count: 2, values: { position: [5e6, 0, 0, 6e6, 0, 0] } } }, { name: "document.asset.add_elements", args: { asset: A, domain: "edge", count: 1, values: { point: [n, n + 1] } } }]);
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

// 列的默认值工单第 1 刀（2026-12-17，Claude Opus 5.5）：一格凭空来时填什么 = 这一列自己声明的 default_value。
describe("列的默认值：default_value", () => {
  const INH = { merge: "same", grown: "default_value", differ: "quiet", interpolation: "linear" } as const;
  type Spec = Extract<Parameters<Document["runGesture"]>[0][number], { readonly name: "document.asset.add_attribute" }>["args"]["spec"];
  const add = (d: Document, domain: string, spec: Record<string, unknown>) => { const loose = spec as unknown as Spec; runAny(d, [{ name: "document.asset.add_attribute", args: { asset: A, domain, spec: loose } }]); };
  const opts = () => ({ types: STANDARD_TYPES, sources: sources(), registrations: [...STANDARD_REGISTRATIONS] });
  const boxed = (): Document => {
    const d = createDocument(opts());
    runAny(d, [{ name: "document.asset.add", args: { asset: A, type: "definitions", properties: { name: { value: "a" }, geometry_type: { value: "mesh" } } } }]);
    runAny(d, [{ name: "mesh.add_primitive", args: { asset: A, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 2, 3] } }]);
    return d;
  };
  const values = (d: Document, domain: string, name: string): string => columns(d, A)[`${domain}.${name}`][1];

  it("加列时已经在的行、加行时没给值的格都填它（每个分量各填各的，null = NaN）；撤销、重做对；明写了 = 命令不说", () => {
    const { d } = started();
    add(d, "point", { name: "w3", type: "generic_float", tuple_size: 3, inheritance: INH, default_value: [1, -2.5, 0] });
    eq(J(lastSaidOf(d)), "[]");
    add(d, "point", { name: "uv", type: "generic_float", tuple_size: 2, inheritance: INH, default_value: [null, null] });
    eq(values(d, "point", "w3"), "1,-2.5,0,1,-2.5,0"); eq(values(d, "point", "uv"), "NaN,NaN,NaN,NaN");
    const before = J(columns(d, A));
    runAny(d, [{ name: "document.asset.add_elements", args: { asset: A, domain: "point", count: 1 } }]);
    eq(values(d, "point", "w3"), "1,-2.5,0,1,-2.5,0,1,-2.5,0"); eq(values(d, "point", "position").split(",").slice(6).join(), "0,0,0");
    const after = J(columns(d, A));
    d.undo(); eq(J(columns(d, A)), before); d.redo(); eq(J(columns(d, A)), after);
  });
  it("自由建模：凭空长出来的行、并到一起值不一样（same）填的都是它", () => {
    const d = boxed();
    add(d, "face", { name: "density", type: "generic_float", inheritance: INH, default_value: [1] });
    add(d, "edge", { name: "width", type: "generic_float", inheritance: INH, default_value: [7] });
    const faces = d.reader.table(A, "face")!.end;
    runAny(d, [{ name: "document.asset.set_attribute_values", args: { asset: A, domain: "face", attribute: "density", indices: Array.from({ length: faces }, (_, i) => i), values: Array.from({ length: faces }, (_, i) => 2 + i) } }]);
    runAny(d, [{ name: "mesh.add_primitive", args: { asset: A, kind: "box", frame: { o: [9, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } }]);
    eq(values(d, "face", "density").split(",").slice(faces).join(), "1,1,1,1,1,1", "新的一个方块的六张面");
    assert(values(d, "edge", "width").split(",").every((x) => x === "7"));
  });
  it("修改器带列：凭空的行填它；上一个修改器新造的列照它交的声明填、照它的声明混", () => {
    const { d } = started();
    add(d, "point", { name: "w", type: "generic_float", tuple_size: 2, inheritance: INH, default_value: [1, 3] });
    add(d, "point", { name: "to", type: "index", of: "face", inheritance: { ...INH, interpolation: "nearest" } });
    add(d, "point", { name: "uv", type: "generic_float", inheritance: INH, default_value: [null] });
    const rows = { rows: 2, origin: Int32Array.from([0, -1]) };
    const t = carried(attributeTablesOf(d.reader, A), { point: { ...rows, columns: {
      made: { tuple_size: 1, values: [5, 6], declaration: { inheritance: INH, default_value: [9] } },
      picked: { tuple_size: 1, values: [5, 6], declaration: { inheritance: { ...INH, interpolation: "nearest" }, default_value: [null] } } } } }, "maker").tables;
    eq([t.column("point", "w")[2], t.column("point", "w")[3], t.column("point", "to")[1], t.column("point", "uv")[1]].map(String).join(), "1,3,-1,NaN");
    const blend = { start: Int32Array.from([0, 0, 0, 2]), row: Int32Array.from([0, 1]), weight: Float64Array.from([0.25, 0.75]) };
    const next = carried(t, { point: { rows: 3, origin: Int32Array.from([0, -1, -1]), blend } }, "next").tables;
    eq(Array.from(next.column("point", "made") as ArrayLike<number>).join(), "5,9,5.75"); eq(Array.from(next.column("point", "picked") as ArrayLike<number>).map(String).join(), "5,NaN,6");
  });
  it("修改器的一列只有一份声明：新造的没交、交得不对，已经有的又交、宽对不上 = 抛，说是哪个修改器、哪一列；行不动的那一种写法一样", () => {
    const { d } = started(), input = attributeTablesOf(d.reader, A), n = input.rows("point");
    const decl = { inheritance: INH, default_value: [0] }, rows = (columns: Record<string, unknown>) => ({ point: { rows: n, origin: Int32Array.from({ length: n }, (_, i) => i), columns } }), same = (columns: Record<string, unknown>) => ({ point: { sameRows: true, columns } });
    const values = new Float64Array(3 * n);
    for (const shape of [rows, same]) {
      const go = (name: string, c: Record<string, unknown>) => () => carried(input, shape({ [name]: { values, ...c } }) as never, "maker");
      throws(go("made", { tuple_size: 1 }), /maker: point\.made: .*needs a declaration/, "没交");
      throws(go("made", { tuple_size: 1, declaration: { inheritance: { ...INH, grown: "nan" }, default_value: [0] } }), /maker: point\.made: inheritance\.grown/, "继承规则的样子不对");
      throws(go("made", { tuple_size: 1, declaration: { inheritance: INH, default_value: [0, 0] } }), /maker: point\.made: default_value/, "default_value 的长度不对");
      throws(go("made", { tuple_size: 1, values: new Int32Array(n), declaration: { inheritance: { ...INH, interpolation: "nearest" }, default_value: [null] } }), /maker: point\.made: default_value\[0\]: null/, "整数的列写 null");
      throws(go("position", { tuple_size: 3, declaration: decl }), /maker: point\.position: the input already has this column/, "已经有的又交");
      throws(go("position", { tuple_size: 1 }), /maker: point\.position: it is 3 wide/, "宽对不上");
      go("made", { tuple_size: 1, declaration: decl })(); go("position", { tuple_size: 3 })();
    }
  });
  it("修改器新造一列、后面接细分：凭空的行填声明里的值", () => {
    const d = boxed(), input = attributeTablesOf(d.reader, A), edges = input.rows("edge");
    class Maker extends Modifier { readonly type = "maker"; readonly scope = "attributes" as const; readonly geometryTypes = ["mesh"]; readonly origin = "rows-unchanged" as const; readonly params = { version: version(1, 0, 0), schema: {}, defaults: {} };
      evaluate(t: typeof input) { return { edge: { sameRows: true as const, columns: { made: { tuple_size: 1, values: new Float64Array(t.rows("edge")).fill(2), declaration: { inheritance: INH, default_value: [7] } } } } }; } }
    const maker = new Maker(), sub = new SubdivisionModifier();
    const t1 = carried(input, maker.evaluate(input), maker.type).tables, r = carried(t1, sub.evaluate(t1, { levels: 1 }), sub.type);
    const origin = r.origin("edge")!, got = r.tables.column("edge", "made"); let grown = 0;
    for (let e = 0; e < r.tables.rows("edge"); e++) { eq(got[e], origin[e] < 0 ? 7 : 2); if (origin[e] < 0) grown++; }
    assert(grown > 0 && edges > 0, "有凭空长出来的边");
  });
  it("样子不对 = 当场拒，什么都没变", () => {
    const { d } = started(), before = J(columns(d, A));
    const bad: [string, Record<string, unknown>, RegExp][] = [
      ["长度和宽对不上", { type: "generic_float", tuple_size: 2, default_value: [1] }, /not a list of 2 numbers/], ["不是清单", { type: "generic_float", default_value: 1 }, /not a list/],
      ["行号列只许 −1", { type: "index", of: "face", default_value: [0] }, /an index column has -1/], ["布尔", { type: "bool", default_value: [2] }, /not 0 or 1/],
      ["枚举", { type: "enum", names: ["a", "b"], default_value: [2] }, /not one of its 2 enum values/], ["整数", { type: "generic_int", default_value: [0.5] }, /not an integer/],
      ["无穷大", { type: "generic_float", default_value: [Infinity] }, /finite/], ["真的 NaN", { type: "generic_float", default_value: [NaN] }, /finite/], ["字符串", { type: "generic_float", default_value: ["1"] }, /not a finite number or null/],
      ["整数列写 null", { type: "generic_int", default_value: [null] }, /only for float_with_unit/], ["grown 的老词 nan", { type: "generic_float", inheritance: { ...INH, grown: "nan" } }, /is not one of default_value, neighbour/], ["grown 的老词 empty", { type: "generic_float", inheritance: { ...INH, grown: "empty" } }, /is not one of default_value, neighbour/],
    ];
    for (const [what, spec, why] of bad) { throws(() => add(d, "point", { name: "x", ...spec }), why, what); eq(J(columns(d, A)), before, what); }
  });
  it("存：每一列的 default_value 都在文件头里；开回来一样，不说", async () => {
    const d = boxed();
    add(d, "face", { name: "density", type: "generic_float", inheritance: INH, default_value: [1] });
    add(d, "corner", { name: "uv", type: "generic_float", tuple_size: 2, inheritance: INH, default_value: [null, null] });
    const files = await savedFiles(d), list = declarationsOf(files);
    for (const x of list) assert(Array.isArray(x.default_value), `${x.domain}.${x.name}`);
    eq(J([dec(list, "face", "density").default_value, dec(list, "corner", "uv").default_value, dec(list, "edge", "point").default_value]), "[[1],[null,null],[-1,-1]]");
    const door = await inspectPackage(memoryFiles(files), { build: documentBuild(opts()) });
    eq(door.columnNotes.length, 0); eq(J(columns(door.open().document, A)), J(columns(d, A)));
  });
  it("没写 default_value 的文件：照开，照类型补上、每一列一条，数不动，不算改过；再存写进文件。没写、数里却有 NaN = 坏了（NaN 只有 default_value 里有 null 的列许有）", async () => {
    const d = boxed();
    add(d, "corner", { name: "uv", type: "generic_float", tuple_size: 2, inheritance: INH });
    const saved = await savedFiles(d), n = declarationsOf(saved).length;
    const door = await inspectPackage(memoryFiles(editDeclarations(saved, (list) => { for (const x of list) delete x.default_value; })), { build: documentBuild(opts()) });
    eq(J([door.blocking, door.droppable]), "[[],[]]"); eq(door.columnNotes.length, n); assert(door.columnNotes.every((x) => x.code === "defaultValueDefaulted"));
    const d2 = door.open().document;
    eq(J(columns(d2, A)), J(columns(d, A))); eq(d2.checkpoint.dirty, false);
    eq(J(declarationsOf(await savedFiles(d2))), J(declarationsOf(saved)));
    const holed = boxed();
    add(holed, "corner", { name: "place", type: "generic_float", inheritance: INH, default_value: [null] });
    const bad = await inspectPackage(memoryFiles(editDeclarations(await savedFiles(holed), (list) => { delete dec(list, "corner", "place").default_value; })), { build: documentBuild(opts()) });
    assert(J([bad.blocking, bad.droppable]).includes("corner.place: [0] NaN is not a finite number"), J([bad.blocking, bad.droppable]));
  });
  it("文件里写着、这个程序不认识的 default_value：照开，照类型补的办，说一句；再存原样写回", async () => {
    const { d } = started();
    const odd: [string, string, unknown][] = [["face", "spawn_rate", "half"], ["point", "weight", [1, 2]]];
    const files = editDeclarations(await savedFiles(d), (list) => { for (const [dom, name, v] of odd) dec(list, dom, name).default_value = v; });
    const door = await inspectPackage(memoryFiles(files), { build: documentBuild(OPTS()) });
    eq(J([door.blocking, door.droppable]), "[[],[]]");
    eq(J(door.columnNotes.filter((x) => x.code === "defaultValueNotRecognized").map((x) => `${x.domain}.${x.column}`).sort()), '["face.spawn_rate","point.weight"]');
    const d2 = door.open().document, again = declarationsOf(await savedFiles(d2));
    for (const [dom, name, v] of odd) { eq(J((columns(d2, A)[`${dom}.${name}`][0] as { default_value: unknown }).default_value), "[0]"); eq(J(dec(again, dom, name).default_value), J(v)); }
  });
  it("守卫：空格填什么只问 cellFromNothing，容器之外不手写「行号列 −1、别的 0」", () => {
    const hits: string[] = [];
    for (const top of ["document-model", "systems", "freeform", "derived-data", "catsup-file", "user-space", "workpiece-view", "utilities"])
      for (const f of readdirSync(new URL(`../src/${top}/`, import.meta.url), { recursive: true })) {
        if (!f.endsWith(".ts") || (top === "document-model" && f.replaceAll("\\", "/") === "undo/arrays.ts")) continue;
        const text = readFileSync(new URL(`../src/${top}/${f}`, import.meta.url), "utf8");
        if (/(===\s*"index"|\.of\s*!==\s*undefined)\s*\?\s*-1\b/.test(text)) hits.push(`${top}/${f}`);
      }
    eq(hits.join(), "");
  });
});
