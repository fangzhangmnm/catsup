// test/asset-unstamped.test.ts —— 大刀第八刀第 3 节「不算改过的地方」：asset 那一层的门和戳（测试第 5、6、7、8 条）+ 核心两个口的补（第 2、3 条）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第八刀第 2 段）。只经 lib/undo/index.ts、lib/asset-workpiece/index.ts 和夹具。
// 夹具（asset-workpiece-kit.ts UNSTAMPED）：geo 的清单 = 两列 pt.sel、pt.hl + 两条路 look、parts[by id].look；pic 的清单 = 画的 "selection"。门 = 测试自己装的一个开关。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { type AssetDoc, AssetWorkpiece, type AssetWriter } from "../lib/asset-workpiece/index.ts";
import { Tagged, gid, seeded, type Kit } from "./asset-workpiece-kit.ts";
import { repoint } from "../lib/dependency/refs.ts";
import { OPTS, W as PW, H as PH } from "./undo-painting-kit.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { Selection } from "../src/paint/kernel/src/backend/selection.ts";

const stamps = (k: Kit, ns: number[]) => ns.map((n) => { const d = (k.aw.reader.find(gid(n), []) as AssetDoc | undefined)!; return `${d._etag}/${d._timestamp}`; }).join(" ");
/** 多放两样：5 = geo 带一个按 id 的清单 parts（每项有 look、at），6 = pic 带一张空白的画。 */
function rig(): { k: Kit; p: Painting; open: { on: boolean } } {
  const k = seeded(), L = k.aw.load;
  L.asset(gid(5), { _type: "geo", _etag: "e0", _timestamp: "t0", parts: [{ id: 1, look: 0, at: 0 }, { id: 2, look: 0, at: 0 }] });
  const p = Painting.blank(PW, PH, OPTS);
  L.asset(gid(6), { _type: "pic", _etag: "e0", _timestamp: "t0" }); L.blob(gid(6), p);
  const open = { on: true };
  k.aw.gate = () => (open.on ? null : "锁着");
  return { k, p, open };
}
const sel = () => Selection.fromGray8Region(0, 0, 2, 2, new Uint8Array(4).fill(255));
const throwsLike = (f: () => unknown, re: RegExp, what = ""): void => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e instanceof U.RefusedError && re.test(String(e)), `${what}：${e === null ? "没抛" : String(e)}`); };

describe("第八刀测试第 5 条：门不让，不算改过的写照样能写", () => {
  it("清单里的列 set / touch / 加这一列 / 删这一列，清单里的路 放 / 插 / 删，画的选区；都能落定，戳一个字没变，能撤销重做", () => {
    const { k, p, open } = rig(), w = k.aw.writer, g = k.aw.gestures;
    open.on = false;
    const s0 = stamps(k, [1, 5, 6]), l0 = k.look();
    const x = g.begin({ label: "只动清单里的", direct: true });
    const t = w.table(gid(1), "pt")!;
    t.set(x.pass, "sel", [0, 2], [9, 9]);
    const v = t.touch(x.pass, "sel", [1]); v.data[1] = 4;
    t.addColumn(x.pass, { name: "hl", type: "f64" }, [1, 2, 3, 4]);
    t.removeColumn(x.pass, "hl");
    t.addColumn(x.pass, { name: "hl", type: "u8" }, [0, 0, 0, 0]);   // 第二十六刀：表里有行，加列带数据
    w.put(x.pass, gid(1), [], ["look"], [{ L: [{ id: 1 }] }]);
    w.put(x.pass, gid(1), ["look"], ["k"], [1]);
    w.insert(x.pass, gid(1), ["look", "L"], [{ id: 2 }], { by: "id" });
    w.delete(x.pass, gid(1), ["look", "L"], [1], { by: "id" });
    w.put(x.pass, gid(5), ["parts"], [1, 2], [7, 8], { by: "id", sub: ["look"] });
    w.delete(x.pass, gid(1), ["look"], ["k"]);
    const tk = p.begin(x.pass, "select", { view: true }); p.kernel!.selection.set(sel()); tk.commit();
    eq(x.commit(), "committed");
    eq(stamps(k, [1, 5, 6]), s0, "戳一个字没变");
    const l1 = k.look();
    assert(l1 !== l0, "值真的变了");
    eq(JSON.stringify((k.aw.reader.find(gid(5), []) as AssetDoc | undefined)!.parts), '[{"id":1,"look":7,"at":0},{"id":2,"look":8,"at":0}]');
    eq(k.aw.history.entries().length, 1, "进了历史");
    eq(k.aw.history.entries()[0].note, false, "那一条记着「没有改过的」");
    assert(k.aw.history.undo() !== null, "门不让也能撤销"); eq(k.look(), l0, "撤回去了"); eq(stamps(k, [1, 5, 6]), s0);
    assert(k.aw.history.redo() !== null, "门不让也能重做"); eq(k.look(), l1, "重做回来了");
    assert(p.kernel!.selection.view() !== null, "选区回来了");
  });
});

describe("第八刀测试第 6 条：门不让，算改过的每一种写都被拒（RefusedError，什么都没动），这一步接着能写清单里的", () => {
  const cases: [string, (w: AssetWriter, pass: U.WritePass, p: Painting) => unknown][] = [
    ["不在清单里的列", (w, s) => w.table(gid(1), "pt")!.set(s, "p", [0], [1, 1])],
    ["不在清单里的列 touch", (w, s) => w.table(gid(1), "pt")!.touch(s, "o", [0])],
    ["加行", (w, s) => w.table(gid(1), "pt")!.addRows(s, 1, { p: [0, 0], sel: [0] })],   // 第二十六刀：值跟着新行
    ["删行", (w, s) => w.table(gid(1), "pt")!.removeRows(s, [0])],
    ["加不在清单里的列", (w, s) => w.table(gid(1), "pt")!.addColumn(s, { name: "q", type: "f64" }, [0, 0, 0, 0])],
    ["删不在清单里的列", (w, s) => w.table(gid(1), "pt")!.removeColumn(s, "o")],
    ["加表", (w, s) => w.addTable(s, gid(4), "pt", 1, [{ spec: { name: "sel", type: "f64" }, data: [0] }])],
    ["删表", (w, s) => w.removeTable(s, gid(1), "ed")],
    ["不在清单里的路", (w, s) => w.put(s, gid(1), [], ["name"], ["x"])],
    ["写在清单里那条路上面的（整项换掉）", (w, s) => w.put(s, gid(5), ["parts"], [1], [{ id: 1, look: 9, at: 0 }], { by: "id" })],
    ["写在清单里那条路上面的（整个清单换掉）", (w, s) => w.put(s, gid(5), [], ["parts"], [[]])],
    ["一条指令里混着两种目标", (w, s) => w.put(s, gid(1), [], ["look", "name"], [1, "x"])],
    ["插进不在清单里的路", (w, s) => w.insert(s, gid(5), ["parts"], [{ id: 3 }], { by: "id" })],
    ["删不在清单里的路", (w, s) => w.delete(s, gid(1), [], ["mat"])],
    ["整个换 blob", (w, s) => w.setBlob(s, gid(2), new Tagged(8))],
    ["画面", (_w, s, p) => p.begin(s, "pixels")],
    ["表的说明", (w, s) => w.setTableNote(s, gid(1), "pt.p", "x")],
    ["add", (w, s) => w.add(s, gid(9), "plain")],
    ["remove", (w, s) => w.remove(s, gid(3))],
    ["copy", (w, s) => w.copy(s, gid(3), gid(9))],
    ["repoint", (w, s) => repoint(w, s, new Map([[gid(3), gid(4)]]), [...w.guids()])],
  ];
  for (const [name, f] of cases) it(name, () => {
    const { k, p, open } = rig(), w = k.aw.writer;
    open.on = false;
    const l0 = k.look(), x = k.aw.gestures.begin({ label: name, direct: true });
    let e: unknown = null;
    try { f(w, x.pass, p); } catch (z) { e = z; }
    assert(e instanceof U.RefusedError, `${name}：抛 RefusedError（实得 ${String(e)}）`);
    assert(/refused: .*: 锁着/.test(String((e as Error).message)), `${name}：错里带着门说的原因`);
    eq(k.look(), l0, `${name}：什么都没动`);
    w.table(gid(1), "pt")!.set(x.pass, "sel", [0], [5]);
    eq(x.commit(), "committed", `${name}：这一步接着写清单里的、能落定`);
    eq(k.aw.history.entries()[0]?.note, false, `${name}：落定的那一条没有改过的`);
  });
});

describe("第八刀测试第 7 条：戳", () => {
  it("只动清单里的 = 不换；两种都动 = 换（只换动到的那样）；只动清单里的那一条门不让时能撤销，改过的不能", () => {
    const { k, open } = rig(), w = k.aw.writer, g = k.aw.gestures;
    const s0 = stamps(k, [1, 5]);
    let x = g.begin({ label: "只清单", direct: true });
    w.table(gid(1), "pt")!.set(x.pass, "sel", [0], [3]); w.put(x.pass, gid(5), ["parts"], [1], [5], { by: "id", sub: ["look"] });
    x.commit(); eq(stamps(k, [1, 5]), s0, "只动清单里的 = 不换");
    x = g.begin({ label: "两种", direct: true });
    w.table(gid(1), "pt")!.set(x.pass, "sel", [0], [4]); w.put(x.pass, gid(1), [], ["name"], ["y"]);
    w.put(x.pass, gid(5), ["parts"], [2], [6], { by: "id", sub: ["look"] });
    x.commit(); eq(stamps(k, [1, 5]), "e1/t1 e0/t0", "gid 1 两种都动 = 换；gid 5 只动清单 = 不换");
    eq(k.aw.history.entries().map((e) => e.note).join(","), "false,true", "两条的记号");
    open.on = false;
    const l = k.look(), pos = k.aw.history.position;
    let e: unknown = null; try { k.aw.history.undo(); } catch (z) { e = z; }
    assert(e instanceof U.RefusedError, "改过的那一条门不让时不能撤销"); eq(k.aw.history.position, pos, "游标没动"); eq(k.look(), l, "什么都没对调（第 2 条）");
    open.on = true; k.aw.history.undo(); open.on = false;
    assert(k.aw.history.undo() !== null, "只动清单里的那一条门不让时能撤销");
    e = null; try { k.aw.history.redo(); } catch (z) { e = z; }
    assert(e === null, "它也能重做");
    e = null; try { k.aw.history.redo(); } catch (z) { e = z; }
    assert(e instanceof U.RefusedError, "改过的那一条门不让时不能重做");
  });
});

describe("第八刀测试第 8 条：同名的列、同样的路、同样的块，在清单里没有它的类型上算改过", () => {
  it("geo2 / pic2 / plain 没有清单：写 sel 列、look 路、画的选区 = 换戳，门不让时拒", () => {
    let n = 0;
    const aw = new AssetWorkpiece({
      sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` },
      types: ["geo", "geo2", "pic", "pic2", "plain"],
      commands: new U.CommandTable<AssetWriter>(),
      unstamped: { geo: { columns: ["pt.sel"], paths: [["look"]] }, pic: { areas: ["selection"] } },
    });
    const p = Painting.blank(PW, PH, OPTS);
    aw.load.asset(gid(1), { _type: "geo2", _etag: "e0", _timestamp: "t0" });
    aw.load.table(gid(1), "pt", 1, [{ spec: { name: "sel", type: "f64" }, data: [0] }]);
    aw.load.asset(gid(2), { _type: "plain", _etag: "e0", _timestamp: "t0" });
    aw.load.asset(gid(3), { _type: "pic2", _etag: "e0", _timestamp: "t0" }); aw.load.blob(gid(3), p);
    const st = () => [1, 2, 3].map((i) => (aw.reader.find(gid(i), []) as AssetDoc | undefined)!._etag).join(" ");
    const writes: [string, (s: U.WritePass) => void][] = [
      ["sel 列", (s) => aw.writer.table(gid(1), "pt")!.set(s, "sel", [0], [1])],
      ["look 路", (s) => aw.writer.put(s, gid(2), [], ["look"], [1])],
      ["画的选区", (s) => { const t = p.begin(s, "select", { view: true }); p.kernel!.selection.set(sel()); t.commit(); }],
    ];
    aw.gate = () => "锁着";
    for (const [name, f] of writes) {
      const x = aw.gestures.begin({ label: name, direct: true });
      let e: unknown = null; try { f(x.pass); } catch (z) { e = z; }
      assert(e instanceof U.RefusedError, `${name}：门不让时拒`);
      x.cancel();
    }
    aw.gate = null;
    for (const [name, f] of writes) { const x = aw.gestures.begin({ label: name, direct: true }); f(x.pass); x.commit(); }
    eq(st(), "e1 e2 e3", "三样各自换了戳");
    eq(aw.history.entries().map((e) => e.note).join(","), "true,true,true");
  });
});

describe("第八刀测试第 1 条的补：blob 整个换报的位置", () => {
  it("整个换 = { key, area: null }，冻住的；它抛 = 值没动，这一步接着能写别的", () => {
    const wp = new U.Workpiece(), bl = new U.Blobs(wp, "bl"), j = new U.JsonStore(wp, "j");
    const a = new U.RawBytes(Uint8Array.of(1), "x"), b = new U.RawBytes(Uint8Array.of(2), "x");
    bl.load("k", a);
    const seen: string[] = [];
    wp.writeHook = (name, where, what) => { const w = where as U.BlobsWriteSite; seen.push(`${name}:${w.key}:${String(w.area)}:${Object.isFrozen(w)}`); if (name === "bl") throw new U.RefusedError(what, "锁着"); };
    const s = wp.begin();
    let e: unknown = null; try { bl.set(s.pass, "k", b); } catch (z) { e = z; }
    assert(e instanceof U.RefusedError, "抛"); assert(bl.get("k") === a, "值没动");
    j.put(s.pass, [], ["v"], [1]); s.commit();
    eq(j.get("v"), 1, "接着写别的、能落定"); eq(wp.history.entries().length, 1);
    eq(seen[0], "bl:k:null:true", "报的位置"); eq(seen.length, 2, "j 那一下也问了");
  });
});

describe("第八刀测试第 2、3 条：核心两个口的补", () => {
  it("Entry.note = beforeSeal 交回的那个；没装 = undefined；撤销重做之后还是它（同一个对象）", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j");
    let s = wp.begin(); j.put(s.pass, [], ["a"], [1]); s.commit();
    eq(wp.history.entries()[0].note, undefined, "没装 = undefined");
    const note = { k: 1 };
    wp.beforeSeal = () => note;
    s = wp.begin(); j.put(s.pass, [], ["b"], [1]); s.commit();
    assert(wp.history.entries()[1].note === note, "交回的那个");
    wp.history.undo(); wp.history.redo();
    assert(wp.history.entries()[1].note === note, "撤销重做之后还是它");
    eq(wp.history.entries()[0].note, undefined);
  });
  it("turnHook 抛 = 游标没动、没有组件对调过（Gestures 重新打开时它抛 = 交回 null 在 undo-gestures.test.ts 定点 8 和「再一个种子」那条）", () => {
    const wp = new U.Workpiece(), j = new U.JsonStore(wp, "j"), o = new U.JsonStore(wp, "o");
    const s = wp.begin(); j.put(s.pass, [], ["v"], [1]); o.put(s.pass, [], ["k"], [2]); s.commit();
    const lock = (dir: "undo" | "redo") => { throw new U.RefusedError(dir, "锁着"); };
    const now = () => J([j.get("v"), o.get("k"), wp.history.position]);
    wp.turnHook = lock;
    const before = now();
    let e: unknown = null; try { wp.history.undo(); } catch (z) { e = z; }
    assert(e instanceof U.RefusedError, "撤销抛"); eq(now(), before, "游标没动、两个组件都没对调");
    wp.turnHook = null; wp.history.undo(); wp.turnHook = lock;
    const mid = now();
    e = null; try { wp.history.redo(); } catch (z) { e = z; }
    assert(e instanceof U.RefusedError, "重做抛"); eq(now(), mid, "重做也一样");
    wp.turnHook = null; assert(wp.history.redo() !== null, "口拿掉之后照常");
  });
});

const J = (v: unknown) => JSON.stringify(v);

describe("第八刀第 3 段：门在一步当中关上（这一页没写，施工时钉的）", () => {
  it("先写了算改过的、再关门、落定 = RefusedError(seal)：不铸、什么都没进历史、手势还开着；取消干净；开门再落定照常", () => {
    const { k, open } = rig(), r = k.aw.reader, l0 = k.look(true), m0 = k.minted();
    const x = k.aw.gestures.begin({ label: "当中关门", direct: true });
    k.aw.writer.put(x.pass, gid(3), [], ["tint"], [9]);
    open.on = false;
    throwsLike(() => x.commit(), /refused: seal: 锁着/, "落定被拒");
    eq(k.minted(), m0, "不白铸一对"); eq(k.aw.history.entries().length, 0, "没进历史"); assert(k.aw.gestures.open === x, "手势还开着");
    x.cancel(); eq(k.look(true), l0, "取消 = 回到原样");
    open.on = true;
    const y = k.aw.gestures.begin({ label: "当中关门又开", direct: true });
    k.aw.writer.put(y.pass, gid(3), [], ["tint"], [9]);
    open.on = false; throwsLike(() => y.commit(), /refused: seal/); open.on = true;
    eq(y.commit(), "committed"); eq((r.find(gid(3), []) as AssetDoc | undefined)!.tint, 9); assert((r.find(gid(3), []) as AssetDoc | undefined)!._etag !== "e0", "换了戳");
  });
  it("这一步只删了算改过的东西（删掉的不盖戳）也拦", () => {
    const { k, open } = rig(), l0 = k.look(true);
    const x = k.aw.gestures.begin({ label: "删", direct: true });
    k.aw.writer.remove(x.pass, gid(3));
    open.on = false; throwsLike(() => x.commit(), /refused: seal/); x.cancel(); eq(k.look(true), l0);
  });
});

describe("第八刀之后的小修第一、四处：拦在落定之前的门里；零个目标的放、删不算改过", () => {
  const make = () => {
    const calls = { etag: 0, now: 0 };
    const aw = new AssetWorkpiece({
      sources: { mintEtag: () => `e${++calls.etag}`, now: () => `t${++calls.now}` },
      types: ["plain", "geo"], commands: new U.CommandTable<AssetWriter>(), unstamped: { geo: { paths: [["look"]] } },
    });
    aw.load.asset(gid(1), { _type: "plain", _etag: "e0", _timestamp: "t0", a: { b: 1 } });
    const open = { on: true };
    aw.gate = () => (open.on ? null : "锁着");
    return { aw, calls, open };
  };
  it("被拒的那一下：铸戳、取时刻的来源都没被叫；这一步照旧开着；开门再落定 = 铸一对", () => {
    const { aw, calls, open } = make();
    const x = aw.gestures.begin({ label: "当中关门", direct: true });
    aw.writer.put(x.pass, gid(1), [], ["c"], [2]);
    open.on = false;
    throwsLike(() => x.commit(), /refused: seal: 锁着/, "落定被拒");
    eq(`${calls.etag},${calls.now}`, "0,0", "两个来源都没被叫");
    assert(aw.gestures.open === x, "这一步还开着");
    open.on = true;
    eq(x.commit(), "committed"); eq(`${calls.etag},${calls.now}`, "1,1", "开门再落定 = 铸一对");
    eq((aw.reader.find(gid(1), []) as AssetDoc | undefined)!._etag, "e1");
  });
  it("门不让时：清单里没有路的类型，零个目标的放和删、删一条本来就没有的表的说明都不抛；落定什么都不换", () => {
    const { aw, calls, open } = make();
    open.on = false;
    const y = aw.gestures.begin({ label: "零个目标", direct: true });
    aw.writer.put(y.pass, gid(1), [], [], []);
    aw.writer.put(y.pass, gid(1), ["a"], [], []);
    aw.writer.delete(y.pass, gid(1), [], []);
    aw.writer.delete(y.pass, gid(1), ["a"], []);
    aw.writer.setTableNote(y.pass, gid(1), "k", undefined);
    y.commit();
    eq(`${calls.etag},${calls.now}`, "0,0", "没铸");
    eq(aw.history.entries().length, 0, "什么都没进历史");
    eq((aw.reader.find(gid(1), []) as AssetDoc | undefined)!._etag, "e0");
    // 给了 by 的零个目标照旧照清单比：这一类没有清单 = 拒
    const z = aw.gestures.begin({ label: "带 by", direct: true });
    let e: unknown = null; try { aw.writer.delete(z.pass, gid(1), ["a"], [], { by: "id" }); } catch (q) { e = q; }
    assert(e instanceof U.RefusedError, "带 by 的照旧拒"); z.cancel();
  });
});
