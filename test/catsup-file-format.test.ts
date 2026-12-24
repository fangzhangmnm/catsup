// test/catsup-file-format.test.ts —— 文件库的排版：手写的单个文件对字节（大刀第五刀第 2 段；定义 = 施工单第五刀第 4 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 2 段）。
// 写明的一处例外：这一段只有排版，还没有打开 / 钉的面，所以直接 import src/catsup-file/format.ts（不是 index.ts）。
//   第 4 段有了经公开的面的同一组期望之后，这个文件只留经公开的面的（施工记录里写着）。
// 样本照定义新编：期望的字节全写在这里，几何用字节库的 writeSafetensors 照手写的数造。不读老样本、不 import 老的那一份。
import { describe, it, eq, assert } from "./runner.mjs";
import { formatObject, hasGeometry, readGeometry, writeGeometry, CannotWriteError } from "../src/catsup-file/format.ts";
import { writeSafetensors, type Tensor } from "../src/utilities/binary-layout/index.ts";
import type { AssetDoc } from "../src/document-model/asset-workpiece/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { T, st, sourceOf } from "./catsup-file-kit.ts";
import type { ColumnInit } from "../src/document-model/undo/index.ts";   // 造几何的字节：文件头的 attributes 照数组自己造（契约 15）
import { registerAssetCommands } from "../src/document-model/asset-commands/index.ts";

const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

describe("第五刀第 2 段：JSON 的排版（手写的期望）", () => {
  it("正好 160 个码元的一行写成一行，161 个就一项一行", () => {
    const at = (n: number) => "x".repeat(n - '{ "k": "" }'.length);
    eq(formatObject([["k", at(160)]]).length, 160); eq(formatObject([["k", at(160)]]).includes("\n"), false, "160 一行");
    eq(formatObject([["k", at(161)]]), `{\n  "k": "${at(161)}"\n}`, "161 拆开");
    // 里层：缩进 2 + 键 + 值 + 逗号算进去
    const inner = (n: number) => [["a", ["y".repeat(n)]], ["b", 1]] as [string, unknown][];
    const fits = 160 - 2 - '"a": '.length - '[""]'.length - 1;   // 后面还有一项：逗号算 1
    eq(formatObject(inner(fits + 200) as never).split("\n")[1], `  "a": [`, "放不下：数组一项一行");
    const s = formatObject([["a", ["y".repeat(fits)]], ["b", "z".repeat(150)]] as never);
    eq(s.split("\n")[1], `  "a": ["${"y".repeat(fits)}"],`, "正好放得进：连着缩进、键、逗号 = 160");
    eq(s.split("\n")[1].length, 160);
    const s2 = formatObject([["a", ["y".repeat(fits + 1)]], ["b", "z".repeat(150)]] as never);
    eq(s2.split("\n").slice(1, 4).join("|"), `  "a": [|    "${"y".repeat(fits + 1)}"|  ],`, "多一个就拆");
  });
  it("嵌套的对象和数组、空的、数的最短写法、中文的键和值、没有结尾换行", () => {
    const v = JSON.parse('{"空":{},"列":[],"数":[1.990e2,0.1,-0,1e21,1e-7,5],"深":{"层":[{"名":"盒子"},[1,[2,{}]]]}}');
    eq(formatObject(Object.entries(v) as never), '{ "空": {}, "列": [], "数": [199, 0.1, 0, 1e+21, 1e-7, 5], "深": { "层": [{ "名": "盒子" }, [1, [2, {}]]] } }');
    const big = JSON.parse(`{"名":"${"长".repeat(100)}","点":[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],"材":{"颜色":[0.5,0.25,1],"说明":"${"字".repeat(120)}"}}`);
    eq(formatObject(Object.entries(big) as never), [
      "{",
      `  "名": "${"长".repeat(100)}",`,
      '  "点": [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],',
      "  \"材\": {",
      '    "颜色": [0.5, 0.25, 1],',
      `    "说明": "${"字".repeat(120)}"`,
      "  }",
      "}",
    ].join("\n"));
    eq(formatObject([]), "{}", "空的顶层");
  });
  // 一样东西的那份 JSON 的读和写 2026-12-03 搬进了内核的客户（src/catsup-file/kernel.ts，上岸表第 165 件）：先后、戳、小表、读不懂的各种样子在 catsup-file-door.test.ts 里验。
});

/** 手写的一份几何：一个盒子的四个点（pt）、一条边表（ed：两个号指着 pt）、一列可选的号、一列二维宽度 1、整块的说明。
 *  ed.v、ed.o 是行号列，pt.p 带单位，pt.c 是枚举：每一列的声明写在文件头保留的键 attributes 里（契约 15，上岸表第 97 件；照键排好）；说明里只剩真说明，
 *  其中一条和某一列同名、长得像以前的声明（ed.v → {"index_of":"pt"}）：现在它什么意思都没有，原样进出。 */
function boxGeometry(): { bytes: Uint8Array; notes: Record<string, string> } {
  const notes = { "ed.v": '{"index_of":"pt"}', "about": "一个盒子", "pt.gone": "列已经删了的备注" };
  const bytes = st({
    "pt.p": T("F64", [4, 3], [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]),
    "pt.w": T("F64", [4, 1], [1, 2, 3, 4]),
    "pt.flag": T("BOOL", [4], [1, 0, 1, 0]),
    "pt.c": T("U8", [4, 2], [0, 1, 2, 0, 1, 1, 2, 2]),   // 枚举列（上岸表第 97 件）：U8，数是 names 里的第几个
    "ed.v": T("I32", [3, 2], [0, 1, 1, 2, 2, 3]),
    "ed.o": T("I32", [3], [3, -1, 2]),   // −1 = 不指着任何一行（契约 18）
  }, notes, { "ed.v": "pt", "ed.o": "pt", "pt.c": { type: "enum", names: ["red", "green", "blue"] }, "pt.p": { type: "float_with_unit", unit: "1e-6 m" } });
  return { bytes, notes };
}
function loadInto(bytes: Uint8Array) {
  const k = fresh();
  registerAssetCommands(k.reg);
  k.aw.load.asset(gid(1), { _type: "geo", _etag: null, _timestamp: null });
  const g = readGeometry(bytes);
  if (typeof g === "string") throw new Error(g);
  for (const [kind, t] of g.domains) k.aw.load.table(gid(1), kind, t.rows, t.columns as unknown as readonly ColumnInit[]);   // 文件库读出来的列的声明 → 元婴收的样子（产品里这一步在 src/systems/document-lifecycle/document-file.ts）
  if (g.notes) k.aw.load.tableNotes(gid(1), g.notes);
  return k;
}
type K = ReturnType<typeof loadInto>;
type Call = [string, Record<string, unknown>];
/** 一步里跑几条 asset.* 命令（第三十刀之前：直接写的手势退出这里，改走命令）；open = 不落定，交回开着的手势。 */
function cmds(k: K, label: string, calls: Call[], open = false) {
  const s = k.aw.gestures.begin({ label });
  for (const [name, args] of calls) s.run({ name, args: args as never });
  if (!open) s.commit();
  return s;
}

describe("第五刀第 2 段：几何的读和写（手写的 safetensors）", () => {
  it("读进来是手写的那个意思；原样写回去逐字节一样（二维宽度 1 还是二维、说明原样）", () => {
    const { bytes, notes } = boxGeometry(), k = loadInto(bytes), r = k.aw.reader;
    eq(r.domains(gid(1)).join(","), "ed,pt");
    const pt = r.table(gid(1), "pt")!;
    eq(pt.columns().map((c) => `${c.name}:${c.type}:${c.tuple_size ?? "-"}`).join(" "), "c:enum:2 flag:bool:- p:float_with_unit:3 w:generic_float:1", "列的种类和宽度（照文件头里声明的先后 = 照列名排）");
    eq(JSON.stringify(pt.columns().find((c) => c.name === "w")), '{"name":"w","type":"generic_float","tuple_size":1,"default_value":[0]}', "二维 [4, 1] = tuple_size: 1");
    eq(JSON.stringify(pt.columns().find((c) => c.name === "flag")), '{"name":"flag","type":"bool","default_value":[0]}', "一维 = 没有 width");
    eq(JSON.stringify(pt.columns().find((c) => c.name === "p")), '{"name":"p","type":"float_with_unit","unit":"1e-6 m","tuple_size":3,"default_value":[0,0,0]}', "带量纲的列：单位那句话在声明里");
    eq(JSON.stringify(pt.columns().find((c) => c.name === "c")), '{"name":"c","type":"enum","names":["red","green","blue"],"tuple_size":2,"default_value":[0,0]}', "枚举列：名字表在声明里");
    eq(Array.from(pt.column("p")).join(","), "0,0,0,1,0,0,1,1,0,0,1,0");
    eq(JSON.stringify(r.table(gid(1), "ed")!.columns().find((c) => c.name === "o")), '{"name":"o","type":"index","of":"pt","default_value":[-1]}', "声明是 index 的列 = 行号列");
    eq(JSON.stringify(r.table(gid(1), "ed")!.columns().find((c) => c.name === "v")), '{"name":"v","type":"index","of":"pt","tuple_size":2,"default_value":[-1,-1]}');
    eq(Array.from(r.table(gid(1), "ed")!.column("o")).join(","), "3,-1,2", "−1 原样读进来");
    eq(JSON.stringify(r.tableNotes(gid(1))), JSON.stringify(Object.fromEntries(Object.entries(notes).sort((a, b) => (a[0] < b[0] ? -1 : 1)))), "说明原样（不拆、不解；文件头里的键按名字排，读进来就是那个先后；attributes 不进说明）");
    assert(sameBytes(writeGeometry(sourceOf(r), gid(1)), bytes), "写回去逐字节一样");
  });
  it("一步开着有死行 = 不写；号越界 = 写的时候抛（点名哪样东西、哪一列、哪一行）；of 说的那种图元没有 = 抛；说明的键叫 attributes = 抛；说明不是 JSON 照写", () => {
    // 前两样落定那一下工件自带的规矩 "index" 就拒了（第二十四刀）：写的那一层自己也拦，在手势开着、规矩还没查的时候写
    const k = loadInto(boxGeometry().bytes), r = k.aw.reader;
    const during = (label: string, calls: Call[]): unknown => {
      const s = cmds(k, label, calls, true);
      let e: unknown = null; try { writeGeometry(sourceOf(r), gid(1)); } catch (x) { e = x; }
      s.cancel();
      return e;
    };
    // 上岸表第 112 件（2026-11-30，Claude Fable 5.2）：规矩挂在每条指令之后，头两样（删掉还被指着的点、行号越界）那一条命令当条就被 index 拒，
    //   「手势开着、规矩还没查」的样子从命令到不了了；写的那一层对这两样的拦法从公开的面测不到，这里改成测命令被拒。
    const refused = (label: string, calls: Call[]): unknown => {
      const s = k.aw.gestures.begin({ label });
      let x: unknown = null; try { for (const [name, args] of calls) s.run({ name, args: args as never }); } catch (y) { x = y; }
      s.cancel();
      return x;
    };
    let e = refused("删一个点（边还指着它）", [["document.asset.delete_elements", { asset: gid(1), domain: "pt", indices: [1] }]]);
    assert(/refused by rules: index/.test(String(e)) && /1 is not a live row of pt/.test(String(e)) && String(e).includes(gid(1)), String(e));
    e = refused("越界", [["document.asset.set_attribute_values", { asset: gid(1), domain: "ed", attribute: "v", indices: [0], values: [99, 1] }]]); assert(/99 is not a live row/.test(String(e)), String(e));
    e = refused("说的种类没有", [["document.asset.add_attribute", { asset: gid(1), domain: "ed", spec: { name: "x", type: "index", of: "nope" } }]]);   // 同上：这一条当条被 index 拒
    assert(/refused by rules: index/.test(String(e)) && /ed\.x: of "nope" is not a domain it has/.test(String(e)), String(e));
    // 说明的键叫 attributes：写的面当场就拒（工件那一层，第二十四刀统筹审后）；这里是第二层，只有放进来的路（load 不查）摆得出这种样子
    const k2 = fresh(); k2.aw.load.asset(gid(1), { _type: "geo", _etag: null, _timestamp: null }); k2.aw.load.tableNotes(gid(1), { attributes: '{"ed.v":{"type":"index","of":"pt"}}' });
    e = null; try { writeGeometry(sourceOf(k2.aw.reader), gid(1)); } catch (x) { e = x; }
    assert(e instanceof CannotWriteError && /a table note is keyed attributes/.test(String(e)), String(e));
    cmds(k, "说明不是 JSON", [["document.asset.set_geometry_metadata", { asset: gid(1), key: "ed.v", value: "{" }]]);
    const g = readGeometry(writeGeometry(sourceOf(r), gid(1)));
    assert(typeof g !== "string" && g.notes!["ed.v"] === "{", "说明不解：原样写、原样读回");
  });
  it("不算改过的列也照写（大刀第三十五刀；pt.sel 在这一套的清单里）；删列之后那条备注还在、原样写", () => {
    const k = loadInto(boxGeometry().bytes), r = k.aw.reader;
    cmds(k, "加一列、删一列", [["document.asset.add_attribute", { asset: gid(1), domain: "pt", spec: { name: "sel", type: "generic_float" }, values: [0, 0, 0, 0] }],   // 第二十六刀：表里有行，加列带数据
      ["document.asset.delete_attribute", { asset: gid(1), domain: "ed", attribute: "v" }]]);
    const g = readGeometry(writeGeometry(sourceOf(r), gid(1)));
    if (typeof g === "string") throw new Error(g);
    eq(g.domains.get("pt")!.columns.map((c) => c.spec.name).sort().join(","), "c,flag,p,sel,w", "sel 照写");
    eq(g.domains.get("ed")!.columns.map((c) => c.spec.name).join(","), "o");
    eq(JSON.stringify(g.domains.get("ed")!.columns[0].spec), '{"name":"o","type":"index","of":"pt","default_value":[-1]}', "剩下的那一列照旧是行号列");
    eq(g.notes!["ed.v"], '{"index_of":"pt"}', "和删掉的列同名的那条说明还在");
  });
  it("读不懂的几何交回原因（每一种一条）", () => {
    const cases: [string, Uint8Array, RegExp][] = [
      ["safetensors 本身坏", Uint8Array.of(1, 2, 3), /shorter than 8 bytes/],
      ["有一个数组没有声明点到", st({ p: T("F64", [1], [0]) }), /array "p" is not named by any declaration/],
      ["维数是三", st({ "pt.p": T("F64", [1, 1, 1], [0]) }), /rank 3/],
      ["宽度超过上限", st({ "pt.p": T("F64", [1, 65], new Array(65).fill(0)) }), /tuple_size 65 is not 1\.\.64/],
      ["bool 宽 2", st({ "pt.f": T("BOOL", [1, 2], [1, 0]) }), /tuple_size 2 is not 1\.\.1 for bool/],
      ["同一种图元的列不一样长", st({ "pt.a": T("F64", [1], [0]), "pt.b": T("F64", [2], [0, 0]) }), /differ in length/],
      ["种类的名字是空的", st({ ".p": T("F64", [1], [0]) }), /domain "" is not a non-empty string/],
      ["文件头的 attributes 不是 JSON", st({ "pt.p": T("I32", [1], [0]) }, { attributes: "{" }), /header key attributes is not JSON/],
      ["attributes 不是清单", st({ "pt.p": T("I32", [1], [0]) }, { attributes: "{}" }), /header key attributes is not a list/],
      ["一列的声明不是字典", st({ "pt.p": T("I32", [1], [0]) }, { attributes: "[3]" }), /\[0\] is not a dictionary/],
      ["列的种类那一栏不是字符串", st({ "pt.p": T("I32", [1], [0]) }, { attributes: '[{"domain":"pt","name":"p","type":3,"array":"pt.p"}]' }), /type 3 is not a non-empty string/],
      ["有一列没有声明", st({ "pt.p": T("I32", [1], [0]), "pt.q": T("I32", [1], [0]) }, { attributes: '[{"domain":"pt","name":"p","type":"generic_int","array":"pt.p"}]' }), /array "pt\.q" is not named by any declaration in the header key attributes/],
      ["一条声明都没有", st({ "pt.p": T("I32", [1], [0]) }, { attributes: "[]" }), /array "pt\.p" is not named by any declaration/],
      ["声明点到的列不在", st({ "pt.p": T("I32", [1], [0]) }, {}, { "pt.q": "pt" }), /column pt\.q names array "missing:pt\.q", which is not in this geometry/],
      ["声明里列名是空的", st({ "pt.p": T("I32", [1], [0]) }, {}, { pt: "pt" }), /name "" is not a non-empty string/],
      ["数组的类型和种类对不上（行号列不是 I32）", st({ "pt.p": T("F64", [1], [0]) }, {}, { "pt.p": "pt" }), /pt\.p is declared index \(attributes\) but is F64, not I32/],
      ["数组的类型和种类对不上（浮点数声明成 generic_int）", st({ "pt.p": T("F64", [1], [0]) }, {}, { "pt.p": { type: "generic_int" } }), /pt\.p is declared generic_int \(attributes\) but is F64, not I32/],
      ["of 说的种类没有", st({ "pt.p": T("I32", [1], [0]) }, {}, { "pt.p": "ed" }), /of "ed" is not a domain in this geometry/],
      ["行号列里有比 −1 小的号", st({ "pt.p": T("I32", [1], [-2]) }, {}, { "pt.p": "pt" }), /column pt\.p: \[0\] -2 is not a row number/],
      ["带量纲的列没写单位", st({ "pt.p": T("F64", [1], [0]) }, {}, { "pt.p": { type: "float_with_unit" } }), /a float_with_unit column needs unit/],
      ["行号列没写 of", st({ "pt.p": T("I32", [1], [0]) }, {}, { "pt.p": { type: "index" } }), /index column needs of/],
      ["枚举列没有名字表", st({ "pt.p": T("U8", [1], [0]) }, {}, { "pt.p": { type: "enum" } }), /names is not 1\.\.256 non-empty strings/],
      ["枚举列的数不在名字表里", st({ "pt.p": T("U8", [1], [2]) }, {}, { "pt.p": { type: "enum", names: ["a", "b"] } }), /column pt\.p: \[0\] 2 is not one of its 2 enum values/],
      ["f64 不是有限的数", st({ "pt.p": T("F64", [1], [NaN]) }), /not a finite number/],
    ];
    for (const [what, b, re] of cases) {   // 种类不是那四种的：字节库写不出来，下面手造一个头
      const g = readGeometry(b);
      assert(typeof g === "string" && re.test(g), `${what}：${typeof g === "string" ? g : "读进来了"}`);
    }
    const h = new TextEncoder().encode('{"pt.p":{"dtype":"F32","shape":[1],"data_offsets":[0,4]}}');
    const raw = new Uint8Array(8 + h.length + 4); new DataView(raw.buffer).setBigUint64(0, BigInt(h.length), true); raw.set(h, 8);
    const g = readGeometry(raw); assert(typeof g === "string" && /F32; F64 \/ I32 \/ U8 \/ BOOL are read/.test(g), String(g));
  });
  // 文件协议收尾（2026-12-04，Claude Fable 5.2；user 12-04：「你有不认识的列的时候，一定是必须得通过的」）
  it("不认识的种类照数组自己写的类型当成数读、不查数的意思；声明里不认识的键、样子不认识的继承规则带着；写回去那几样原样在", () => {
    const attributes = JSON.stringify([
      { domain: "pt", name: "q", type: "quaternion", basis: "xyzw", default_value: [0, 0, 0, 0], array: "a" },                                   // 不认识的种类（F64，宽 4），带一个不认识的键
      { domain: "pt", name: "tag", type: "generic_int", unit: "1", hint: { ui: ["slider", 3] }, default_value: [0], array: "b" },        // 认识的种类：用不上的 unit、不认识的 hint 都带着
      { domain: "pt", name: "w", type: "generic_float", inheritance: { merge: "average", weight: 2 }, default_value: [0], array: "c" },       // 继承规则不是「三栏都是字符串的字典」：原样带着
      { domain: "pt", name: "m", type: "mask8", default_value: [0], array: "d" },                                                       // 不认识的种类（U8）
      { domain: "pt", name: "on", type: "flag2", default_value: [0, 0], array: "e" },                                                      // 不认识的种类（BOOL，两维）
    ]);
    const bytes = st({ a: T("F64", [2, 4], [0, 0, 0, 1, NaN, Infinity, -0.5, 2]), b: T("I32", [2], [7, -3]), c: T("F64", [2], [1, 2]), d: T("U8", [2], [255, 0]), e: T("BOOL", [2, 2], [1, 0, 0, 1]) }, { attributes });
    const g = readGeometry(bytes);
    if (typeof g === "string") throw new Error(g);
    const spec = (n: string) => g.domains.get("pt")!.columns.find((c) => c.spec.name === n)!;
    eq(JSON.stringify(spec("q").spec), '{"name":"q","type":"unknown","store":"f64","tuple_size":4,"default_value":[0,0,0,0],"unknown_fields":{"type":"quaternion","basis":"xyzw"}}');
    assert(Number.isNaN(spec("q").data[4]) && spec("q").data[5] === Infinity, "不认识的种类：不是有限的数也读进来");
    eq(JSON.stringify(spec("tag").spec), '{"name":"tag","type":"generic_int","default_value":[0],"unknown_fields":{"unit":"1","hint":{"ui":["slider",3]}}}');
    eq(JSON.stringify(spec("w").spec), '{"name":"w","type":"generic_float","default_value":[0],"unknown_fields":{"inheritance":{"merge":"average","weight":2}}}');
    eq(JSON.stringify(spec("m").spec), '{"name":"m","type":"unknown","store":"u8","default_value":[0],"unknown_fields":{"type":"mask8"}}');
    eq(JSON.stringify(spec("on").spec), '{"name":"on","type":"unknown","store":"bool","tuple_size":2,"default_value":[0,0],"unknown_fields":{"type":"flag2"}}');
    // 放进元婴、再写出来、再读：声明和数都一样（数组的名字换成 "0".."4" 不算）
    const k = loadInto(bytes), back = readGeometry(writeGeometry(sourceOf(k.aw.reader), gid(1)));
    if (typeof back === "string") throw new Error(back);
    for (const c of g.domains.get("pt")!.columns) {
      const b = back.domains.get("pt")!.columns.find((x) => x.spec.name === c.spec.name)!;
      eq(JSON.stringify(b.spec), JSON.stringify(c.spec), `${c.spec.name} 的声明`);
      eq(Array.from(b.data, String).join(), Array.from(c.data, String).join(), `${c.spec.name} 的数`);
    }
    // 不认识的种类照常维护行：加一行，没给值的格是 0
    cmds(k, "加一行", [["document.asset.add_elements", { asset: gid(1), domain: "pt", count: 1 }]]);
    const t = k.aw.reader.table(gid(1), "pt")!;
    eq([8, 9, 10, 11].map((i) => t.column("q")[i]).join(), "0,0,0,0", "新行填 0");
    eq(t.column("m")[2], 0);
    // 认识的种类照旧查：数组的类型对不上 = 读不懂
    const bad = readGeometry(st({ a: T("F64", [1], [0]) }, { attributes: '[{"domain":"pt","name":"p","type":"bool","array":"a"}]' }));
    assert(typeof bad === "string" && /declared bool/.test(bad), String(bad));
  });
  it("说明里和某一列同名、长得像声明的，只是说明（那一列照 attributes 里写的读）；写出去每一列都带声明、照键排；没有列 = 不写这个键", () => {
    const g = readGeometry(st({ "pt.p": T("I32", [1], [0]) }, { "pt.p": '{"index_of":"pt"}' }));
    if (typeof g === "string") throw new Error(g);
    eq(JSON.stringify(g.domains.get("pt")!.columns[0].spec), '{"name":"p","type":"generic_int","default_value":[0]}', "不是行号列");
    eq(g.notes!["pt.p"], '{"index_of":"pt"}', "说明原样");
    const k = loadInto(st({ "a.x": T("I32", [1], [0]), "b.y": T("I32", [1], [0]), "b.z": T("F64", [1], [0]) }, {}, { "b.y": "a", "a.x": "b", "b.z": { type: "float_with_unit", unit: "1" } }));
    const meta = (bytes: Uint8Array) => JSON.parse(dec(bytes.subarray(8, 8 + Number(new DataView(bytes.buffer, bytes.byteOffset).getBigUint64(0, true)))))["__metadata__"];
    eq(meta(writeGeometry(sourceOf(k.aw.reader), gid(1))).attributes, '[{"domain":"a","name":"x","type":"index","of":"b","default_value":[-1],"array":"0"},{"domain":"b","name":"y","type":"index","of":"a","default_value":[-1],"array":"1"},{"domain":"b","name":"z","type":"float_with_unit","unit":"1","default_value":[0],"array":"2"}]', "照图元种类、列名排；种类、of、unit 原样；数在哪个数组写明");
    eq(meta(writeGeometry(sourceOf(k.aw.reader), gid(1))).index_of, undefined, "契约 15 起没有 index_of 这个键");
    // 删最后一列 = 连表一起拿掉，表里还有行就拒：先删行再删列
    cmds(k, "拿掉全部的列", [["document.asset.delete_attribute", { asset: gid(1), domain: "b", attribute: "y" }], ["document.asset.delete_elements", { asset: gid(1), domain: "a", indices: [0] }], ["document.asset.delete_attribute", { asset: gid(1), domain: "a", attribute: "x" }], ["document.asset.delete_elements", { asset: gid(1), domain: "b", indices: [0] }], ["document.asset.delete_attribute", { asset: gid(1), domain: "b", attribute: "z" }]]);   // 先拆掉指着别人的那一头（上岸表第 112 件：每条命令之后行号都得指得准）
    eq(hasGeometry(sourceOf(k.aw.reader), gid(1)), false, "一列都没有、也没有说明 = 不写几何");
  });
});
