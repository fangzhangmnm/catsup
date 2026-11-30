// test/catsup-file-door.test.ts —— 文件库的进门：手写的包来回逐字节一样、坏包的一张表、丢（大刀第五刀第 8 节第 1、10、11 条）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段）。只经公开的面（src/catsup-file/index.ts）。
// 期望照施工单第五刀第 4、5 节写；样本在 catsup-file-kit.ts 里照定义新编。
import { ATTRIBUTE_UNIT_RULE } from "../src/document-model/attribute-unit/index.ts";
import { describe, it, eq, assert } from "./runner.mjs";
import { applySnapshot, memoryFiles } from "../src/catsup-file/index.ts";
import { OpenRefusedError, inspect, type FileOptions, type Problem } from "./catsup-file-kit.ts";
import type { AssetDoc, Rule } from "../src/document-model/asset-workpiece/index.ts";
import { RawBytes } from "../src/document-model/undo/index.ts";
import { MANIFEST, PNG, T, boxPack, enc, gid, holePack, housePack, mapDiff, materialPack, openClean, opts, oraPack, st } from "./catsup-file-kit.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { OPTS as PAINT_OPTS } from "./undo-painting-kit.ts";

/** 手写一份只有一个 F32 数组的 safetensors（字节库不写 F32）：8 字节的头长 + 头 + 4 字节。 */
const f32 = () => {
  const h = enc('{"pt.p":{"dtype":"F32","shape":[1],"data_offsets":[0,4]}}'), out = new Uint8Array(8 + h.length + 4);
  new DataView(out.buffer).setUint32(0, h.length, true); out.set(h, 8); return out;
};
const rejects = async (f: () => unknown, re: RegExp, what: string): Promise<unknown> => {
  let e: unknown = null; try { await f(); } catch (x) { e = x; }
  assert(e !== null && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); return e;
};
const cols = (r: ReturnType<typeof openClean> extends Promise<infer F> ? F : never, g: string, kind: string) => {
  const t = r.workpiece.reader.table(g, kind)!;
  return t.columns().map((c) => `${c.name}:${c.type}${c.type === "index" ? `>${c.of}` : ""}${c.width === undefined ? "" : `x${c.width}`}${c.optional ? "?" : ""}=${Array.from(t.column(c.name)).join(",")}${c.optional ? `|${Array.from(t.has(c.name)!).join(",")}` : ""}`).join(" ");
};

describe("第五刀第 1 条：手写的包——打开、读的面、整份钉出来逐字节一样", () => {
  const roundTrip = async (name: string, files: Map<string, Uint8Array>, o: FileOptions = opts()) => {
    const f = await openClean(files, o);
    eq(f.dirty, false, `${name}：刚打开不脏`);
    const s = f.freeze({ full: true });
    eq(s.full, true); eq(s.remove.length, 0, `${name}：整份的 remove 是空的`);
    const d = mapDiff(await s.files(), files);
    assert(d === null, `${name}：整份钉出来和手写的逐字节一样：${d}`);
    f.discard(s);
    return f;
  };

  it("盒子：类型、戳、property 的先后、列的种类宽度和数（二维宽 1 照旧是二维）、说明", async () => {
    const f = await roundTrip("盒子", boxPack()), r = f.workpiece.reader, g = gid(1);
    const d = (r.find(g, []) as AssetDoc | undefined)!;
    eq(Object.keys(d).join(","), "_type,_etag,_timestamp,name,size");
    eq(`${d._type} ${d._etag} ${d._timestamp}`, "definitions e-box 2026-11-22T10:00:00Z");
    eq(r.domains(g).slice().sort().join(","), "fc,pt");
    eq(cols(f, g, "pt"), "p:genericFloatx3=0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1 w:genericFloatx1=1,1,1,1,0.5,0.5,0.5,0.5");
    eq(cols(f, g, "fc"), "v:index>ptx4?=0,3,2,1,4,5,6,7,0,1,5,4,1,2,6,5,2,3,7,6,3,0,4,7|1,1,1,1,1,1", "文件头的 attributes 里声明是 index 的列 = 行号列");
    eq(JSON.stringify(r.tableNotes(g)), '{"about":"a unit box"}', "说明原样；attributes 不进说明");
    eq(JSON.stringify(f.conventions), '{"unit":"m","up":"+z"}'); eq(f.writtenBy, "hand");
  });
  it("带洞的面：一维的列、optional 的列带「有没有」、三列行号（一列 optional）", async () => {
    const f = await roundTrip("带洞的面", holePack()), g = gid(2);
    eq(cols(f, g, "fc"), "hole:index>rg?=1|1 smooth:bool=0");
    eq(cols(f, g, "lp"), "v:index>pt?=0,1,2,3,4,5,6,7|1,1,1,1,1,1,1,1"); eq(cols(f, g, "rg"), "start:index>lp?=0,4|1,1");
  });
  it("房子：放不进一行的 JSON、引用、下划线开头的普通 property、层和原点", async () => {
    const f = await roundTrip("房子", housePack()), r = f.workpiece.reader;
    eq([...r.guids()].sort().join(","), [3, 4, 5, 7, 8].map(gid).join(","));
    eq(((r.find(gid(5), []) as AssetDoc | undefined) as Record<string, unknown>)._note, "an underscore key is a plain property");
    eq((r.find(gid(7), []) as AssetDoc | undefined)!._type, "layers"); eq((r.find(gid(8), []) as AssetDoc | undefined)!._type, "origins");
  });
  it("带 PNG 贴图的材质：没写戳的读进来是 null；中文的键和值；blob 的字节和格式名", async () => {
    const f = await roundTrip("材质", materialPack()), r = f.workpiece.reader, g = gid(11);
    eq(`${(r.find(g, []) as AssetDoc | undefined)!._etag} ${(r.find(g, []) as AssetDoc | undefined)!._timestamp}`, "null null");
    eq(((r.find(g, []) as AssetDoc | undefined) as Record<string, unknown>)["中文的键"], "中文的值");
    const b = r.blob(g)!;
    eq(b.format, "png"); assert(b instanceof RawBytes, "没登记的格式 = RawBytes");
    eq(Array.from(await b.toBytes()).join(","), Array.from(PNG).join(","));
  });
  it("带 ora 的画的贴图：缺省（RawBytes）和拿画的包装当工厂（不摊开）各跑一遍", async () => {
    const blank = Painting.blank(8, 8, PAINT_OPTS), ora = await blank.toBytes();
    blank.release?.();
    const f1 = await roundTrip("ora 缺省", oraPack(ora));
    assert(f1.workpiece.reader.blob(gid(12)) instanceof RawBytes, "缺省 = RawBytes");
    const made: Painting[] = [];
    const f2 = await roundTrip("ora 工厂", oraPack(ora), opts({ blobs: { ora: (b) => { const p = new Painting(b, PAINT_OPTS); made.push(p); return p; } } }));
    eq(made.length, 1); assert(f2.workpiece.reader.blob(gid(12)) === made[0], "放进去的是工厂建的那个");
    eq(made[0].format, "ora");
  });
});

describe("第五刀第 10 条：进门的一张表（第 5 节每一条造一个坏的包）", () => {
  const G = gid(1), DEF = `workpiece/definitions/${G}/`;
  const good = () => boxPack();
  const edit = (f: (m: Map<string, Uint8Array>) => void) => { const m = good(); f(m); return m; };
  type Case = [string, Map<string, Uint8Array>, "blocking" | "droppable", string, RegExp, FileOptions?];
  const nullRule: Rule = { name: "whole-file", check: () => [{ rule: "whole-file", guid: null, detail: "the whole file is wrong" }] };
  const cases: Case[] = [
    ["没有 manifest.json", edit((m) => m.delete("manifest.json")), "blocking", "manifest.json", /^missing$/],
    ["manifest 不是 JSON", edit((m) => m.set("manifest.json", enc("{"))), "blocking", "manifest.json", /not UTF-8 JSON/],
    ["manifest 不是对象", edit((m) => m.set("manifest.json", enc("[7]"))), "blocking", "manifest.json", /not a JSON object/],
    ["没有 contract 这个数", edit((m) => m.set("manifest.json", enc('{"contract":"8","written_by":"x","conventions":{}}'))), "blocking", "manifest.json", /no contract number/],
    ["contract 比 17 新", edit((m) => m.set("manifest.json", enc('{"contract":18,"written_by":"x","conventions":{}}'))), "blocking", "manifest.json", /newer than 17/],
    ["contract 比 17 老（上岸表第 117 件之前的 16：数组的名字拼成「图元种类.列名」）", edit((m) => m.set("manifest.json", enc('{"contract":16,"written_by":"x","conventions":{}}'))), "blocking", "manifest.json", /older than 17/],
    ["缺 written_by", edit((m) => m.set("manifest.json", enc('{"contract":17,"conventions":{}}'))), "blocking", "manifest.json", /written_by/],
    ["conventions 不是对象", edit((m) => m.set("manifest.json", enc('{"contract":17,"written_by":"x","conventions":[]}'))), "blocking", "manifest.json", /conventions/],
    ["manifest 多一个键", edit((m) => m.set("manifest.json", enc('{"contract":17,"written_by":"x","conventions":{},"extra":1}'))), "blocking", "manifest.json", /unknown keys: extra/],
    ["一个 GUID 两个文件夹", edit((m) => m.set(`workpiece/layers/${G}/layer.json`, enc("{}"))), "blocking", "workpiece/", /more than one folder/],
    ["规矩报的 guid 是 null", good(), "blocking", "workpiece/", /^whole-file: the whole file is wrong$/, opts({ rules: [nullRule] })],
    ["路径不在两种形状里", edit((m) => m.set("readme.txt", enc("hi"))), "droppable", "readme.txt", /not manifest\.json or workpiece/],
    ["路径多一段", edit((m) => m.set(`${DEF}sub/x.json`, enc("{}"))), "droppable", `${DEF}sub/x.json`, /not manifest\.json or workpiece/],
    ["类型不在 TYPES 里", edit((m) => m.set(`workpiece/stuff/${gid(2)}/stuff.json`, enc("{}"))), "droppable", `workpiece/stuff/${gid(2)}/stuff.json`, /type stuff is not one of/],
    ["文件夹里没有 main", edit((m) => m.set(`workpiece/materials/${gid(2)}/other.txt`, enc("x"))), "droppable", `workpiece/materials/${gid(2)}/`, /no material\.json/],
    ["main 不是 UTF-8", edit((m) => m.set(`${DEF}properties.json`, Uint8Array.of(0xff, 0xfe))), "droppable", DEF, /properties\.json: not UTF-8/],
    ["main 不是 JSON", edit((m) => m.set(`${DEF}properties.json`, enc("{x"))), "droppable", DEF, /properties\.json: not JSON/],
    ["main 不是对象", edit((m) => m.set(`${DEF}properties.json`, enc("[]"))), "droppable", DEF, /not a JSON object/],
    ["_etag 不是字符串", edit((m) => m.set(`${DEF}properties.json`, enc('{ "_etag": 1 }'))), "droppable", DEF, /_etag is not a string/],
    ["_timestamp 不是字符串", edit((m) => m.set(`${DEF}properties.json`, enc('{ "_timestamp": null }'))), "droppable", DEF, /_timestamp is not a string/],
    ["main 里有 _type", edit((m) => m.set(`${DEF}properties.json`, enc('{ "_type": "definitions" }'))), "droppable", DEF, /has a _type key/],
    ["GUID 不是小写的", edit((m) => m.set(`workpiece/layers/${G.replace(/1$/, "A")}/layer.json`, enc("{}"))), "droppable", `workpiece/layers/${G.replace(/1$/, "A")}/`, /lowercase 8-4-4-4-12/],
    ["几何本身坏", edit((m) => m.set(`${DEF}geometry.safetensors`, Uint8Array.of(1, 2, 3))), "droppable", DEF, /^geometry: /],
    ["几何里的数组是 F32", edit((m) => m.set(`${DEF}geometry.safetensors`, f32())), "droppable", DEF, /^geometry: .*F32/],
    ["几何名字没有种类", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ p: T("F64", [1], [1]) }))), "droppable", DEF, /^geometry: /],
    ["有一个数组没有声明点到", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ p: T("F64", [1], [1]) }))), "droppable", DEF, /^geometry: array "p" is not named by any declaration/],
    ["BOOL 是二维", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.b": T("BOOL", [1, 1], [1]) }))), "droppable", DEF, /^geometry: /],
    ["同一种的列不一样长", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("F64", [2], [1, 2]), "pt.b": T("F64", [3], [1, 2, 3]) }))), "droppable", DEF, /^geometry: /],
    [".has 对不上", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("F64", [2], [1, 2]), "pt.a.has": T("BOOL", [3], [1, 1, 1]) }))), "droppable", DEF, /^geometry: /],
    ["宽度超过上限", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("F64", [1, 65], new Array(65).fill(0)) }))), "droppable", DEF, /^geometry: /],
    ["optional 的「没有」那一格不是 0", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("I32", [2], [0, 7]), "pt.a.has": T("BOOL", [2], [1, 0]) }))), "droppable", DEF, /^geometry: column pt\.a row 1: marked none but holds 7/],
    ["文件头的 attributes 不是 JSON", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("I32", [1], [0]) }, { attributes: "{" }))), "droppable", DEF, /^geometry: the header key attributes is not JSON/],
    ["一列的声明不是字典", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("I32", [1], [0]) }, { attributes: "[1]" }))), "droppable", DEF, /^geometry: .*\[0\] is not a dictionary/],
    ["一条声明都没有", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("I32", [1], [0]) }, { attributes: "[]" }))), "droppable", DEF, /^geometry: array "pt\.a" is not named by any declaration/],
    ["带量纲的列写的单位没登记过（attribute-unit 的规矩）", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("F64", [1], [0]) }, {}, { "pt.a": { type: "floatWithUnit", unit: "furlong" } }))), "droppable", DEF, /^attribute-unit: pt\.a: unit "furlong" is not a registered unit$/, opts({ rules: [ATTRIBUTE_UNIT_RULE] })],
    ["声明点到的列不在", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("I32", [1], [0]) }, {}, { "pt.b": "pt" }))), "droppable", DEF, /^geometry: .*column pt\.b names array/],
    ["行号列不是 I32", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("F64", [1], [0]) }, {}, { "pt.a": "pt" }))), "droppable", DEF, /^geometry: .*not I32/],
    ["of 说的那种这份几何里没有", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.a": T("I32", [1], [0]) }, {}, { "pt.a": "zz" }))), "droppable", DEF, /^geometry: .*"zz" is not a domain in this geometry/],
    ["不能带几何的类型有几何", edit((m) => { m.set(`workpiece/materials/${gid(2)}/material.json`, enc("{}")); m.set(`workpiece/materials/${gid(2)}/geometry.safetensors`, st({ "pt.a": T("F64", [1], [1]) })); }), "droppable", `workpiece/materials/${gid(2)}/geometry.safetensors`, /does not carry geometry/],
    ["不能带内容的类型有内容文件", edit((m) => { m.set(`workpiece/materials/${gid(2)}/material.json`, enc("{}")); m.set(`workpiece/materials/${gid(2)}/image.png`, PNG); }), "droppable", `workpiece/materials/${gid(2)}/image.png`, /does not carry content/],
    ["两个内容文件（第二个起）", edit((m) => { const t = `workpiece/textures/${gid(2)}/`; m.set(t + "texture.json", enc("{}")); m.set(t + "image.ora", enc("o")); m.set(t + "image.png", PNG); }), "droppable", `workpiece/textures/${gid(2)}/image.png`, /a second content file/],
    ["不认识的文件", edit((m) => m.set(`${DEF}notes.txt`, enc("x"))), "droppable", `${DEF}notes.txt`, /not a file this type has/],
    ["规矩报的有 guid（号指着越界的行）", edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.p": T("F64", [2], [0, 1]), "fc.v": T("I32", [1], [5]), "fc.v.has": T("BOOL", [1], [1]) }, {}, { "fc.v": "pt" }))), "droppable", DEF, /^index: fc\.v row 0: 5 is not a live row of pt$/],
  ];
  for (const [name, files, where, at, re, o] of cases) {
    it(name, async () => {
      const d = await inspect(memoryFiles(files), o ?? opts());
      const other = where === "blocking" ? d.droppable : d.blocking;
      const hit = (where === "blocking" ? d.blocking : d.droppable).filter((p: Problem) => p.at === at && re.test(p.reason));
      assert(hit.length === 1, `落在 ${where}、at = ${at}：${JSON.stringify(d)}`);
      eq(other.length, 0, `别的那一栏是空的：${JSON.stringify(other)}`);
      await rejects(() => d.open(where === "droppable" ? [] : undefined), /refused to open/, "没解决 = 打不开");
    });
  }
  it("说明里和某一列同名、长得像声明的只是说明；那一列照 attributes 里写的读成普通整数列，指着越界的号也开得了", async () => {
    const files = edit((m) => m.set(`${DEF}geometry.safetensors`, st({ "pt.p": T("F64", [2], [0, 1]), "fc.v": T("I32", [1], [5]) }, { "fc.v": '{"index_of":"pt"}' })));
    const d = await inspect(memoryFiles(files), opts());
    eq(d.blocking.length + d.droppable.length, 0, JSON.stringify(d));
    const f = d.open(), t = f.workpiece.reader.table(gid(1), "fc")!;
    eq(JSON.stringify(t.columns()), '[{"name":"v","type":"genericInt"}]');
    eq(f.workpiece.reader.tableNotes(gid(1))!["fc.v"], '{"index_of":"pt"}');
  });
  it("好的包没有问题；读盘本身失败 = inspect rejected", async () => {
    const d = await inspect(memoryFiles(good()), opts());
    eq(d.blocking.length + d.droppable.length, 0);
    const broken = { paths: () => ["manifest.json"], read: () => Promise.reject(new Error("disk gone")) };
    await rejects(() => inspect(broken, opts()), /disk gone/, "读不出来");
  });
  it("一个 Door 只能成功打开一次", async () => {
    const d = await inspect(memoryFiles(good()), opts());
    d.open();
    await rejects(() => d.open(), /already opened/, "第二次");
  });
});

describe("第五刀第 11 条：丢", () => {
  const badFolder = `workpiece/materials/${gid(20)}/`, badFile = `workpiece/definitions/${gid(1)}/notes.txt`;
  const withJunk = () => { const m = boxPack(); m.set(badFolder + "material.json", enc("[]")); m.set(badFile, enc("x")); return m; };
  it("少写一条、多写一条 = 抛，带全部没解决的问题", async () => {
    const d = await inspect(memoryFiles(withJunk()), opts());
    eq(d.droppable.map((p) => p.at).join(" | "), `${badFile} | ${badFolder}`);
    const e1 = await rejects(() => d.open([badFolder]), /refused to open/, "少写一条") as InstanceType<typeof OpenRefusedError>;
    eq(e1.problems.map((p) => p.at).join(","), badFile);
    const e2 = await rejects(() => d.open([badFolder, badFile, "workpiece/nope/"]), /in drop but not a droppable problem/, "多写一条") as InstanceType<typeof OpenRefusedError>;
    eq(e2.problems.map((p) => p.at).join(","), "workpiece/nope/");
  });
  it("丢掉的不在内存里、dirty 是 true、钉出来 remove 里有它们；applySnapshot 之后再进门没有问题、打开是干净的", async () => {
    const base = withJunk(), d = await inspect(memoryFiles(base), opts());
    const f = d.open([badFolder, badFile]);
    eq(f.workpiece.reader.has(gid(20)), false, "丢掉的那样东西不在");
    eq(f.dirty, true, "丢过 = 不干净");
    eq(f.differences().map((x) => `${x.how} ${x.at}`).join(" | "), `dropped ${badFile} | dropped ${badFolder}`);
    const s = f.freeze();
    eq(s.remove.join(" | "), `${badFile} | ${badFolder}`);
    eq([...(await s.files()).keys()].join(","), "manifest.json", "没改过的东西不写");
    const next = await applySnapshot(base, s);
    f.confirm(s);
    eq(f.dirty, false, "回话之后干净");
    const again = await openClean(next);
    eq(again.dirty, false);
    assert(mapDiff(next, boxPack()) === null, "丢完的包就是那个好的盒子");
  });
});

void MANIFEST;
