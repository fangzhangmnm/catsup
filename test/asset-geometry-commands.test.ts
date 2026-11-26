// test/asset-geometry-commands.test.ts —— 大刀第二十八刀乙：几何和字节的十二条底层命令（lib/asset-commands）、写的面的三个字节动作、数的数组这种参数。
// 施工单 ai-docs/20261121-big-knife-workorder.md「第二十七刀」乙 + 统筹 11-26 两条回复（表在不在只看有没有列；字节三条做成写的面上的动作）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十八刀）。
// 只经 lib/asset-commands、lib/undo、lib/catsup-file 的出口和夹具 asset-workpiece-kit.ts。样本全是这里手写的新的。
// 一、十二条每条单独落定一步；撤到头、重做到底，每步的样子对得上；历史里记的是调的那条、数的数组原样。
// 二、乱写被拒，什么都没变、历史没多一步（每条一句话）。
// 三、写的面的三个字节动作：对的过；不是按范围改的字节 / 越界 = 拒、什么都没变；放进去的那份是抄的。
// 四、表在不在只看有没有列：存盘那一道——有活着的行、一列都没有 = CannotWriteError。
// 五、数的数组：登记册的 numbers 样子收什么、拒什么；copyArgs / sameArgs。
import { describe, it, eq, assert } from "./runner.mjs";
import { copyArgs, copyJson, gestureMeta, sameArgs, RangedBytes, type Arg } from "../lib/undo/index.ts";
import type { AssetWriter, Guid } from "../lib/asset-workpiece/index.ts";
import { registerAssetCommands } from "../lib/asset-commands/index.ts";
import { writeGeometry, CannotWriteError } from "../lib/catsup-file/format.ts";
import { seeded, gid, tagOf } from "./asset-workpiece-kit.ts";

const J = (v: unknown) => JSON.stringify(v);
const G1 = gid(1), G2 = gid(2), G3 = gid(3), G4 = gid(4);

/** seeded 的四样（1 = 两张表 pt〔p 宽 2、sel、可选 o〕和 ed〔i〕；2 = 原样字节 7；3 = 什么都没有；4 = 没有表）+ 底层命令 + 三条直接叫写的面的 raw.*。 */
function kit() {
  const k = seeded();
  registerAssetCommands(k.reg);
  const t = k.reg.table, A = (x: unknown) => x as { [k: string]: never };
  t.define("raw.setBlobBytes", { run: (w: AssetWriter, p, x) => { const o = A(x), b = o.bytes as Uint8Array; w.setBlobBytes(p, o.guid, o.format, b); b.fill(99); } });
  t.define("raw.writeBlobRange", { run: (w: AssetWriter, p, x) => { const o = A(x); w.writeBlobRange(p, o.guid, o.offset, o.bytes); } });
  t.define("raw.setBlobLength", { run: (w: AssetWriter, p, x) => { const o = A(x); w.setBlobLength(p, o.guid, o.length); } });
  t.define("raw.addTable", { run: (w: AssetWriter, p, x) => { const o = A(x); w.addTable(p, o.guid, o.domain, o.rows, []); } });
  const r = k.aw.reader, h = k.aw.history;
  const run = (name: string, args: Arg) => k.aw.gestures.do({ name, args });
  const bytes = (g: Guid) => { const b = r.blob(g); return b instanceof RangedBytes ? `${b.format}:[${Array.from(b.read(0, b.length))}]` : String(tagOf(b)); };
  const state = () => `${k.look(true)}\n${[G1, G2, G3, G4].map((g) => `${bytes(g)} ${J(r.tableNotes(g) ?? null)} ${J(r.domains(g))}`).join("\n")}`;
  /** 跑一下：成了 = "ok"；抛了 = 那句话，并且查过什么都没变、历史没多一步。 */
  const tryRun = (name: string, args: Arg): string => {
    const before = state(), n = h.entries().length;
    try { run(name, args); return "ok"; } catch (e) {
      eq(state(), before, `${name} 拒了之后什么都没变`); eq(h.entries().length, n, `${name} 拒了之后历史没多一步`);
      return String((e as Error).message ?? e);
    }
  };
  return { ...k, r, h, run, state, tryRun, bytes };
}

describe("大刀第二十八刀乙一：十二条底层命令每条单独落定一步", () => {
  it("一串十五下（十二条都用到），每下一步；撤到头、重做到底样子都对得上；历史记的是调的那条", () => {
    const k = kit(), looks = [k.state()];
    const calls: [string, Arg][] = [
      ["asset.addAttribute", { guid: G4, domain: "pt", spec: { name: "x", type: "f64", width: 2 } }],
      ["asset.addElements", { guid: G4, domain: "pt", count: 2, values: { x: new Float64Array([1, 2, 3, 4]) } }],
      ["asset.setAttributeValues", { guid: G1, domain: "pt", name: "p", rows: new Int32Array([1]), values: new Float64Array([9, 8]) }],
      ["asset.addAttribute", { guid: G1, domain: "ed", spec: { name: "w", type: "i32" }, values: [7, 6] }],
      ["asset.deleteAttributeValues", { guid: G1, domain: "pt", name: "o", rows: [0] }],
      ["asset.deleteElements", { guid: G1, domain: "ed", rows: [0] }],
      ["asset.deleteAttribute", { guid: G1, domain: "pt", name: "sel" }],
      ["asset.setGeometryNote", { guid: G1, key: "unit.pt.p", value: "1e-6 m" }],
      ["asset.deleteGeometryNote", { guid: G1, key: "unit.pt.p" }],
      ["asset.setBlob", { guid: G3, format: "raw", bytes: new Uint8Array([1, 2, 3, 4]) }],
      ["asset.setBlobRange", { guid: G3, offset: 1, bytes: [9, 9] }],
      ["asset.setBlobLength", { guid: G3, length: 6 }],
      ["asset.deleteBlob", { guid: G2 }],
      ["asset.deleteElements", { guid: G4, domain: "pt", rows: [0, 1] }],
      ["asset.deleteAttribute", { guid: G4, domain: "pt", name: "x" }],
    ];
    const got: unknown[] = [];
    for (const [name, args] of calls) { got.push(k.run(name, args)); looks.push(k.state()); }
    const names = new Set(calls.map((c) => c[0]));
    eq(names.size, 12, "十二条都用到了");
    // 每一下的结果
    eq(J(got[1]), "[0,1]", "addElements 交回新行的行号");
    eq(k.r.table(G1, "pt")!.column("p")[3], 8, "setAttributeValues 改了第 1 行");
    eq(J(k.r.table(G1, "pt")!.columns().map((c) => c.name)), J(["p", "o"]), "sel 拿掉了");
    eq(k.r.table(G1, "pt")!.has("o")![0], 0, "o 的第 0 格空了");
    eq(J([0, 1].map((i) => k.r.table(G1, "ed")!.alive(i))), "[false,true]", "ed 的第 0 行拿掉了");
    eq(J(Array.from(k.r.table(G1, "ed")!.column("w")).slice(0, 2)), "[7,6]", "w 照给的值");
    eq(k.r.tableNotes(G1)?.["unit.pt.p"], undefined, "说明加了又删了");
    eq(k.bytes(G3), "raw:[1,9,9,4,0,0]", "字节：放上、从 1 写两个、加长到 6");
    eq(k.bytes(G2), "null", "G2 的字节拿掉了");
    eq(J(k.r.domains(G4)), "[]", "最后一列拿掉、表里没活着的行 = 连表一起拿掉");
    // 中间那一步：表的行删光了，表还在
    const h = k.h;
    eq(h.entries().length, calls.length, "一下一步");
    eq(J(h.entries().map((e) => gestureMeta(e)?.calls.map((c) => c.name))), J(calls.map((c) => [c[0]])), "历史里一步一条，名字是调的那条");
    assert(sameArgs(gestureMeta(h.entries()[1])!.calls[0].args, calls[1][1]), "数的数组原样记着（Float64Array）");
    for (let i = looks.length - 1; i > 0; i--) { h.undo(); eq(k.state(), looks[i - 1], `撤到第 ${i - 1} 步`); }
    for (let i = 1; i < looks.length; i++) { h.redo(); eq(k.state(), looks[i], `重做到第 ${i} 步`); }
    h.undo(); assert(k.r.domains(G4).includes("pt") && k.r.table(G4, "pt")!.count === 0, "撤一步：行删光了的表还在（deleteElements 不拿掉表）");
  });
  it("addAttribute 碰到表不在 = 建一张零行的表、只带这一列", () => {
    const k = kit();
    k.run("asset.addAttribute", { guid: G4, domain: "face", spec: { name: "m", type: "u8" } });
    const t = k.r.table(G4, "face")!;
    eq(J([t.end, t.count, t.columns().map((c) => c.name)]), J([0, 0, ["m"]]), "零行、一列");
  });
});

describe("大刀第二十八刀乙二：乱写被拒，什么都没变", () => {
  it("每条一句话", () => {
    const k = kit();
    const cases: [string, string, Arg, RegExp][] = [
      ["表不在", "asset.addElements", { guid: G4, domain: "pt", count: 1 }, /no pt table \(add an attribute first\)/],
      ["这样东西不在", "asset.addElements", { guid: gid(0x99), domain: "pt", count: 1 }, /is not in this file/],
      ["少给一列不是可选的", "asset.addElements", { guid: G1, domain: "ed", count: 1 }, /./],
      ["最后一列、表里还有活着的行", "asset.deleteAttribute", { guid: G1, domain: "ed", name: "i" }, /last attribute .* still has 2 elements/],
      ["没这一列", "asset.deleteAttribute", { guid: G1, domain: "pt", name: "nope" }, /has no attribute "nope"/],
      ["值不是数", "asset.setAttributeValues", { guid: G1, domain: "pt", name: "p", rows: [0], values: ["a", "b"] }, /./],
      ["行号不是整数", "asset.setAttributeValues", { guid: G1, domain: "pt", name: "p", rows: [0.5], values: [1, 2] }, /./],
      ["值的个数不对", "asset.setAttributeValues", { guid: G1, domain: "pt", name: "p", rows: [0], values: [1] }, /./],
      ["不是可选的列不能空", "asset.deleteAttributeValues", { guid: G1, domain: "pt", name: "p", rows: [0] }, /./],
      ["说明的键是 index_of = 写的面拒、原样往外抛", "asset.setGeometryNote", { guid: G1, key: "index_of", value: "x" }, /index_of/],
      ["删一条没有的说明", "asset.deleteGeometryNote", { guid: G1, key: "nope" }, /has no note "nope"/],
      ["字节超出 0–255", "asset.setBlob", { guid: G3, format: "raw", bytes: [256] }, /./],
      ["删没有的字节", "asset.deleteBlob", { guid: G3 }, /has no bytes/],
      ["原样字节不是按范围改的", "asset.setBlobRange", { guid: G2, offset: 0, bytes: [1] }, /not the kind written by range/],
      ["原样字节不能改长度", "asset.setBlobLength", { guid: G2, length: 3 }, /not the kind written by range/],
      ["没有字节就写范围", "asset.setBlobRange", { guid: G3, offset: 0, bytes: [1] }, /it has no bytes/],
    ];
    for (const [what, name, args, re] of cases) { const m = k.tryRun(name, args); assert(m !== "ok" && re.test(m), `${what}：${m}`); }
    k.run("asset.setBlob", { guid: G3, format: "raw", bytes: [1, 2, 3] });
    const m = k.tryRun("asset.setBlobRange", { guid: G3, offset: 2, bytes: [1, 2] });
    assert(m !== "ok", `越界 = 拒：${m}`);
    eq(k.bytes(G3), "raw:[1,2,3]", "越界那一下什么都没写");
  });
});

describe("大刀第二十八刀乙三：写的面的三个字节动作", () => {
  it("setBlobBytes 放进去的是抄的；writeBlobRange / setBlobLength 对的过，不是按范围改的 / 越界 = 拒、什么都没变", () => {
    const k = kit();
    k.run("raw.setBlobBytes", { guid: G3, format: "raw", bytes: new Uint8Array([5, 6, 7]) });
    eq(k.bytes(G3), "raw:[5,6,7]", "交进去之后改交进来的那份（填成 99）不影响它");
    k.run("raw.writeBlobRange", { guid: G3, offset: 0, bytes: new Uint8Array([1, 1]) });
    k.run("raw.setBlobLength", { guid: G3, length: 1 });
    eq(k.bytes(G3), "raw:[1]", "对的两下都过");
    for (const [what, name, args, re] of [
      ["原样字节写范围", "raw.writeBlobRange", { guid: G2, offset: 0, bytes: new Uint8Array([1]) }, /not the kind written by range/],
      ["原样字节改长度", "raw.setBlobLength", { guid: G2, length: 0 }, /not the kind written by range/],
      ["越界", "raw.writeBlobRange", { guid: G3, offset: 1, bytes: new Uint8Array([1]) }, /./],
      ["这样东西不在", "raw.setBlobBytes", { guid: gid(0x99), format: "raw", bytes: new Uint8Array([1]) }, /no asset/],
    ] as [string, string, Arg, RegExp][]) { const m = k.tryRun(name, args); assert(m !== "ok" && re.test(m), `${what}：${m}`); }
  });
});

describe("大刀第二十八刀乙四：有活着的行、一列都没有的表写不出去", () => {
  it("writeGeometry 抛 CannotWriteError；零行零列的不抛（对照）", () => {
    const k = kit();
    k.run("raw.addTable", { guid: G4, domain: "q", rows: 0 });
    writeGeometry(k.r, G4);
    k.run("raw.addTable", { guid: G4, domain: "z", rows: 3 });
    let e: unknown = null; try { writeGeometry(k.r, G4); } catch (x) { e = x; }
    assert(e instanceof CannotWriteError && /domain z has 3 live rows but no columns/.test((e as Error).message), `抛的是 ${String(e)}`);
  });
});

describe("大刀第二十八刀乙五：数的数组这种参数", () => {
  it("numbers 样子：收 Float64Array / Int32Array / Uint8Array / 普通的数的清单；拒字、空（没开 allowEmpty）、i32 的小数、u8 超界、f64 的 NaN", () => {
    const k = kit();
    const ok = (name: string, a: Arg) => eq(k.tryRun(name, a), "ok", `${name} 收 ${J(a)}`);
    const no = (name: string, a: Arg) => assert(k.tryRun(name, a) !== "ok", `${name} 拒 ${J(a)}`);
    ok("asset.setAttributeValues", { guid: G1, domain: "pt", name: "p", rows: new Int32Array([0]), values: new Float64Array([1, 2]) });
    ok("asset.setAttributeValues", { guid: G1, domain: "pt", name: "p", rows: [0], values: [1, 2] });
    ok("asset.setAttributeValues", { guid: G1, domain: "pt", name: "p", rows: new Uint8Array([0]), values: new Int32Array([1, 2]) });
    no("asset.setAttributeValues", { guid: G1, domain: "pt", name: "p", rows: [], values: [] });
    no("asset.setAttributeValues", { guid: G1, domain: "pt", name: "p", rows: [0], values: [1, Number.NaN] });
    no("asset.setAttributeValues", { guid: G1, domain: "pt", name: "p", rows: "0", values: [1, 2] });
    ok("asset.setBlob", { guid: G3, format: "raw", bytes: [] });
    no("asset.setBlob", { guid: G3, format: "raw", bytes: [1.5] });
    no("asset.setBlob", { guid: G3, format: "raw", bytes: [-1] });
    no("asset.setPropertyValues", { guid: G3, at: [], ids: ["n"], values: [new Float64Array([1])] });
  });
  it("copyArgs 抄出来的：JSON 那几层冻住、数的数组是自己的一份；sameArgs 按构造、长度、每个数比；带数的数组的那份不会被当成 JSON 放过", () => {
    const f = new Float64Array([1, 2]), a = { a: f, b: [1, { c: "x" }] };
    const c = copyArgs(a, "t"), cc = c as unknown as { a: Float64Array; b: unknown[] };
    assert(cc.a !== f && Object.isFrozen(c) && Object.isFrozen(cc.b), "冻住、数的数组换了一份");
    f[0] = 9; eq(cc.a[0], 1, "改原来的不影响抄的");
    assert(sameArgs(c, { a: new Float64Array([1, 2]), b: [1, { c: "x" }] }), "一样");
    assert(!sameArgs(c, { a: new Int32Array([1, 2]), b: [1, { c: "x" }] }), "构造不一样 = 不一样");
    assert(!sameArgs(c, { a: new Float64Array([1]), b: [1, { c: "x" }] }), "长度不一样 = 不一样");
    assert(!sameArgs(c, { a: new Float64Array([1, 3]), b: [1, { c: "x" }] }), "一个数不一样 = 不一样");
    let e: unknown = null; try { copyJson(c, "t"); } catch (x) { e = x; }
    assert(e !== null, "copyJson 不收带数的数组的那份");
  });
});
