// test/catsup-file-format.test.ts —— 文件库的排版：手写的单个文件对字节（大刀第五刀第 2 段；定义 = 施工单第五刀第 4 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 2 段）。
// 写明的一处例外：这一段只有排版，还没有打开 / 钉的面，所以直接 import lib/catsup-file/format.ts（不是 index.ts）。
//   第 4 段有了经公开的面的同一组期望之后，这个文件只留经公开的面的（施工记录里写着）。
// 样本照定义新编：期望的字节全写在这里，几何用字节库的 writeSafetensors 照手写的数造。不读老样本、不 import 老的那一份。
import { describe, it, eq, assert } from "./runner.mjs";
import { formatObject, readGeometry, readMain, writeGeometry, writeMain, CannotWriteError } from "../lib/catsup-file/format.ts";
import { writeSafetensors, type Tensor } from "../lib/binary-layout/index.ts";
import type { AssetDoc } from "../lib/asset-workpiece/index.ts";
import { fresh, gid } from "./asset-workpiece-kit.ts";
import { registerAssetCommands } from "../lib/asset-commands/index.ts";

const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);
const T = (dtype: Tensor["dtype"], shape: number[], xs: number[]): Tensor =>
  ({ dtype, shape, data: dtype === "F64" ? Float64Array.from(xs) : dtype === "I32" ? Int32Array.from(xs) : Uint8Array.from(xs) });
const st = (ts: Record<string, Tensor>, meta: Record<string, string> = {}) => writeSafetensors(new Map(Object.entries(ts)), meta);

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
  it("一样东西的那份 JSON：没有 _type；_etag、_timestamp 不是 null 才写、在最前面；别的键照内存里的先后；读回来是同一个意思", () => {
    const doc = { _type: "definitions", _etag: "e1", _timestamp: "2026-11-22T00:00:00Z", name: "盒子", parts: [] } as unknown as AssetDoc;
    const text = '{ "_etag": "e1", "_timestamp": "2026-11-22T00:00:00Z", "name": "盒子", "parts": [] }';
    eq(dec(writeMain(doc)), text);
    eq(dec(writeMain({ ...doc, _etag: null, _timestamp: null } as AssetDoc)), '{ "name": "盒子", "parts": [] }', "null 不写");
    const back = readMain(new TextEncoder().encode('{ "name": "盒子", "_timestamp": "t", "z": 1, "_etag": "e" }'), "materials");
    eq(JSON.stringify(back), '{"_type":"materials","_etag":"e","_timestamp":"t","name":"盒子","z":1}', "戳挪到最前面，别的照文件里的先后");
    eq(JSON.stringify(readMain(new TextEncoder().encode('{ "name": 1 }'), "layers")), '{"_type":"layers","_etag":null,"_timestamp":null,"name":1}');
    eq(readMain(new TextEncoder().encode('{ "_type": "x" }'), "layers"), "has a _type key (the type is the folder)");
    eq(readMain(new TextEncoder().encode('{ "_etag": 3 }'), "layers"), "_etag is not a string");
    eq(readMain(new TextEncoder().encode("[1]"), "layers"), "not a JSON object");
    eq(readMain(Uint8Array.of(0xff, 0xfe), "layers"), "not UTF-8");
    assert(String(readMain(new TextEncoder().encode("{"), "layers")).startsWith("not JSON"), "不是 JSON");
    eq(readMain(new TextEncoder().encode('{ "_x": 1 }'), "layers") instanceof Object, true, "下划线开头的别的键是普通 property");
  });
});

/** 手写的一份几何：一个盒子的四个点（pt）、一条边表（ed：两个号指着 pt）、一列可选的号、一列二维宽度 1、整块的说明。
 *  大刀第二十四刀（edited 2026-11-25 by Claude Opus 5.5）：ed.v、ed.o 是行号列，写在文件头保留的键 index_of 里（照键排好）；说明里只剩真说明，
 *  其中一条和某一列同名、长得像以前的声明（ed.v → {"index_of":"pt"}）：现在它什么意思都没有，原样进出。 */
const IXOF = '{"ed.o":"pt","ed.v":"pt"}';
function boxGeometry(): { bytes: Uint8Array; notes: Record<string, string> } {
  const notes = { "ed.v": '{"index_of":"pt"}', "about": "一个盒子", "pt.gone": "列已经删了的备注" };
  const bytes = st({
    "pt.p": T("F64", [4, 3], [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]),
    "pt.w": T("F64", [4, 1], [1, 2, 3, 4]),
    "pt.flag": T("BOOL", [4], [1, 0, 1, 0]),
    "pt.c": T("U8", [4, 4], [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 9, 9, 9, 9]),
    "ed.v": T("I32", [3, 2], [0, 1, 1, 2, 2, 3]),
    "ed.v.has": T("BOOL", [3], [1, 1, 1]),   // 第二十六刀：行号列一律可以空着，带 .has
    "ed.o": T("I32", [3], [3, 0, 2]),
    "ed.o.has": T("BOOL", [3], [1, 0, 1]),
  }, { ...notes, index_of: IXOF });
  return { bytes, notes };
}
function loadInto(bytes: Uint8Array) {
  const k = fresh();
  registerAssetCommands(k.reg);
  k.aw.load.asset(gid(1), { _type: "geo", _etag: null, _timestamp: null });
  const g = readGeometry(bytes);
  if (typeof g === "string") throw new Error(g);
  for (const [kind, t] of g.domains) k.aw.load.table(gid(1), kind, t.rows, t.columns);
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
    eq(pt.columns().map((c) => `${c.name}:${c.type}:${c.width ?? "-"}`).join(" "), "p:f64:3 w:f64:1 c:u8:4 flag:bool:-", "列的种类和宽度（照文件里数组的先后）");
    eq(JSON.stringify(pt.columns().find((c) => c.name === "w")), '{"name":"w","type":"f64","width":1}', "二维 [4, 1] = width: 1");
    eq(JSON.stringify(pt.columns().find((c) => c.name === "flag")), '{"name":"flag","type":"bool"}', "一维 = 没有 width");
    eq(Array.from(pt.column("p")).join(","), "0,0,0,1,0,0,1,1,0,0,1,0");
    eq(JSON.stringify(r.table(gid(1), "ed")!.columns().find((c) => c.name === "o")), '{"name":"o","type":"index","of":"pt","optional":true}', "index_of 点到的列 = 行号列");
    eq(JSON.stringify(r.table(gid(1), "ed")!.columns().find((c) => c.name === "v")), '{"name":"v","type":"index","of":"pt","width":2,"optional":true}');
    eq(Array.from(r.table(gid(1), "ed")!.has("o")!).join(","), "1,0,1");
    eq(JSON.stringify(r.tableNotes(gid(1))), JSON.stringify(Object.fromEntries(Object.entries(notes).sort((a, b) => (a[0] < b[0] ? -1 : 1)))), "说明原样（不拆、不解；文件头里的键按名字排，读进来就是那个先后；index_of 不进说明）");
    assert(sameBytes(writeGeometry(r, gid(1)), bytes), "写回去逐字节一样");
  });
  it("删行：只写活着的行、重新编号；行号列跟着改号；optional 的「没有」那几行不改", () => {
    const k = loadInto(boxGeometry().bytes), r = k.aw.reader;
    cmds(k, "删一个点", [["asset.deleteElements", { guid: gid(1), domain: "pt", rows: [0] }], ["asset.deleteElements", { guid: gid(1), domain: "ed", rows: [0] }]]);   // 指着 0 的那条边一起删
    // 剩下的 pt：原来的 1、2、3 → 0、1、2；ed：原来的 1、2 → 0、1；ed.v [1,2] [2,3] → [0,1] [1,2]；ed.o 原来的第 1 行「没有」（值 0 不改），第 2 行 2 → 1
    const want = st({
      "pt.p": T("F64", [3, 3], [1, 0, 0, 1, 1, 0, 0, 1, 0]),
      "pt.w": T("F64", [3, 1], [2, 3, 4]),
      "pt.flag": T("BOOL", [3], [0, 1, 0]),
      "pt.c": T("U8", [3, 4], [0, 255, 0, 255, 0, 0, 255, 255, 9, 9, 9, 9]),
      "ed.v": T("I32", [2, 2], [0, 1, 1, 2]),
      "ed.v.has": T("BOOL", [2], [1, 1]),
      "ed.o": T("I32", [2], [0, 1]),
      "ed.o.has": T("BOOL", [2], [0, 1]),
    }, { ...boxGeometry().notes, index_of: IXOF });
    assert(sameBytes(writeGeometry(r, gid(1)), want), "和笨办法算的手写期望一样");
  });
  it("号指着死行 / 越界 = 写的时候抛（点名哪样东西、哪一列、哪一行），不写成 -1；of 说的那种图元没有 = 抛；说明的键叫 index_of = 抛；说明不是 JSON 照写", () => {
    // 前两样落定那一下工件自带的规矩 "index" 就拒了（第二十四刀）：写的那一层自己也拦，在手势开着、规矩还没查的时候写
    const k = loadInto(boxGeometry().bytes), r = k.aw.reader;
    const during = (label: string, calls: Call[]): unknown => {
      const s = cmds(k, label, calls, true);
      let e: unknown = null; try { writeGeometry(r, gid(1)); } catch (x) { e = x; }
      s.cancel();
      return e;
    };
    let e = during("删一个点（边还指着它）", [["asset.deleteElements", { guid: gid(1), domain: "pt", rows: [1] }]]);
    assert(e instanceof CannotWriteError && /column ed\.v row 0: 1 is not a live row of pt/.test(String(e)) && String(e).includes(gid(1)), String(e));
    e = during("越界", [["asset.setAttributeValues", { guid: gid(1), domain: "ed", name: "v", rows: [0], values: [99, 1] }]]); assert(/99 is not a live row/.test(String(e)), String(e));
    e = during("说的种类没有", [["asset.addAttribute", { guid: gid(1), domain: "ed", spec: { name: "x", type: "index", of: "nope", optional: true } }]]);
    assert(e instanceof CannotWriteError && /column ed\.x: of "nope" is not a domain it has/.test(String(e)), String(e));
    // 说明的键叫 index_of：写的面当场就拒（工件那一层，第二十四刀统筹审后）；这里是第二层，只有放进来的路（load 不查）摆得出这种样子
    const k2 = fresh(); k2.aw.load.asset(gid(1), { _type: "geo", _etag: null, _timestamp: null }); k2.aw.load.tableNotes(gid(1), { index_of: '{"ed.v":"pt"}' });
    e = null; try { writeGeometry(k2.aw.reader, gid(1)); } catch (x) { e = x; }
    assert(e instanceof CannotWriteError && /a table note is keyed index_of/.test(String(e)), String(e));
    cmds(k, "说明不是 JSON", [["asset.setGeometryNote", { guid: gid(1), key: "ed.v", value: "{" }]]);
    const g = readGeometry(writeGeometry(r, gid(1)));
    assert(typeof g !== "string" && g.notes!["ed.v"] === "{", "说明不解：原样写、原样读回");
  });
  it("跳过的列不写（文件库照 aw.unstamped 交进来；第八刀第 2 节）；删列之后那条备注还在、原样写", () => {
    const k = loadInto(boxGeometry().bytes), r = k.aw.reader;
    cmds(k, "加一列、删一列", [["asset.addAttribute", { guid: gid(1), domain: "pt", spec: { name: "sel", type: "f64" }, values: [0, 0, 0, 0] }],   // 第二十六刀：表里有行，加列带数据
      ["asset.deleteAttribute", { guid: gid(1), domain: "ed", name: "v" }]]);
    const all = readGeometry(writeGeometry(r, gid(1)));
    if (typeof all === "string") throw new Error(all);
    eq(all.domains.get("pt")!.columns.map((c) => c.spec.name).sort().join(","), "c,flag,p,sel,w", "不跳 = sel 照写");
    const g = readGeometry(writeGeometry(r, gid(1), ["pt.sel"]));
    if (typeof g === "string") throw new Error(g);
    eq(g.domains.get("pt")!.columns.map((c) => c.spec.name).sort().join(","), "c,flag,p,w", "sel 不写");
    eq(g.domains.get("ed")!.columns.map((c) => c.spec.name).join(","), "o");
    eq(JSON.stringify(g.domains.get("ed")!.columns[0].spec), '{"name":"o","type":"index","of":"pt","optional":true}', "剩下的那一列照旧是行号列");
    eq(g.notes!["ed.v"], '{"index_of":"pt"}', "和删掉的列同名的那条说明还在");
  });
  it("读不懂的几何交回原因（每一种一条）", () => {
    const cases: [string, Uint8Array, RegExp][] = [
      ["safetensors 本身坏", Uint8Array.of(1, 2, 3), /shorter than 8 bytes/],
      ["没有 <种类>.<列名>", st({ p: T("F64", [1], [0]) }), /not named <domain>.<column>/],
      ["多于两段", st({ "pt.a.b": T("F64", [1], [0]) }), /has no column pt\.a|not named/],
      [".has 对不上", st({ "pt.p": T("F64", [2], [0, 0]), "pt.p.has": T("BOOL", [3], [1, 1, 1]) }), /has does not match/],
      ["维数是三", st({ "pt.p": T("F64", [1, 1, 1], [0]) }), /rank 3/],
      ["宽度超过上限", st({ "pt.p": T("F64", [1, 65], new Array(65).fill(0)) }), /width 65 is not 1\.\.64/],
      ["BOOL 是二维", st({ "pt.f": T("BOOL", [1, 1], [1]) }), /BOOL with two dimensions/],
      ["同一种图元的列不一样长", st({ "pt.a": T("F64", [1], [0]), "pt.b": T("F64", [2], [0, 0]) }), /differ in length/],
      ["种类的名字是空的", st({ ".p": T("F64", [1], [0]) }), /domain "" is empty/],
      ["文件头的 index_of 不是 JSON", st({ "pt.p": T("I32", [1], [0]) }, { index_of: "{" }), /header key index_of is not JSON/],
      ["index_of 不是字典", st({ "pt.p": T("I32", [1], [0]) }, { index_of: "[1]" }), /header key index_of is not a dictionary/],
      ["index_of 的值不是串", st({ "pt.p": T("I32", [1], [0]) }, { index_of: '{"pt.p":3}' }), /"pt\.p" maps to 3, not a domain name/],
      ["index_of 点到的列不在", st({ "pt.p": T("I32", [1], [0]) }, { index_of: '{"pt.q":"pt"}' }), /names column pt\.q, which is not in this geometry/],
      ["index_of 点到的不是 <种类>.<列名>", st({ "pt.p": T("I32", [1], [0]) }, { index_of: '{"pt":"pt"}' }), /names column pt, which is not in this geometry/],
      ["行号列不是 I32", st({ "pt.p": T("F64", [1], [0]) }, { index_of: '{"pt.p":"pt"}' }), /pt\.p is a row-number column \(index_of\) but is F64, not I32/],
      ["index_of 说的种类没有", st({ "pt.p": T("I32", [1], [0]) }, { index_of: '{"pt.p":"ed"}' }), /index_of "ed" is not a domain in this geometry/],
      ["行号列不带 .has（第二十六刀：行号列一律可以空着）", st({ "pt.p": T("I32", [1], [0]) }, { index_of: '{"pt.p":"pt"}' }), /column pt\.p: index_of names it a row-number column, so it must come with pt\.p\.has/],
      ["行号列里有负的号", st({ "pt.p": T("I32", [1], [-1]), "pt.p.has": T("BOOL", [1], [1]) }, { index_of: '{"pt.p":"pt"}' }), /column pt\.p: \[0\] -1 is not a row number/],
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
  it("第二十四刀：说明里和某一列同名、写着 index_of 的，现在只是说明（那一列读成普通整数列）；行号列写出去带 index_of、照键排", () => {
    const g = readGeometry(st({ "pt.p": T("I32", [1], [0]) }, { "pt.p": '{"index_of":"pt"}' }));
    if (typeof g === "string") throw new Error(g);
    eq(JSON.stringify(g.domains.get("pt")!.columns[0].spec), '{"name":"p","type":"i32"}', "不是行号列");
    eq(g.notes!["pt.p"], '{"index_of":"pt"}', "说明原样");
    const k = loadInto(st({ "a.x": T("I32", [1], [0]), "a.x.has": T("BOOL", [1], [1]), "b.y": T("I32", [1], [0]), "b.y.has": T("BOOL", [1], [1]), "b.z": T("F64", [1], [0]) }, { index_of: '{"b.y":"a","a.x":"b"}' }));
    const meta = (bytes: Uint8Array) => JSON.parse(dec(bytes.subarray(8, 8 + Number(new DataView(bytes.buffer, bytes.byteOffset).getBigUint64(0, true)))))["__metadata__"];
    eq(meta(writeGeometry(k.aw.reader, gid(1))).index_of, '{"a.x":"b","b.y":"a"}', "照键排");
    // 删最后一列 = 连表一起拿掉，表里还有行就拒：a 先删行再删列
    cmds(k, "拿掉两列行号", [["asset.deleteAttribute", { guid: gid(1), domain: "b", name: "y" }], ["asset.deleteElements", { guid: gid(1), domain: "a", rows: [0] }], ["asset.deleteAttribute", { guid: gid(1), domain: "a", name: "x" }]]);
    eq(meta(writeGeometry(k.aw.reader, gid(1)))?.index_of, undefined, "一个行号列都没有 = 不写这个键");
  });
});
