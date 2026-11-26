// test/blob-clone.test.ts —— 大刀第二十三刀第 5 节第 5、6 条：字节会抄一份（clone）；抄一样东西连字节一起抄。
// created 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十三刀第 4 段）。
// 只经公开的面：lib/undo、lib/asset-workpiece、lib/document、src/paint-blob/painting.ts（+ 三个测试工具箱）。
// 「块两边共用」没有公开的面看得见（memoryBytes 各算各的），这一句照施工单跳过，记在施工记录。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import type { AssetDoc, AssetWriter, Guid } from "../lib/asset-workpiece/index.ts";
import { createDocument, STANDARD_REGISTRATIONS, type Document, type Registration } from "../lib/document/index.ts";
import { Tagged, fresh, gid, tagOf } from "./asset-workpiece-kit.ts";
import { OPTS, W as PW, H as PH, printOf } from "./undo-painting-kit.ts";
import { Painting } from "../src/paint-blob/painting.ts";

const bytes = (...xs: number[]) => Uint8Array.from(xs);
const arr = (b: Uint8Array) => Array.from(b).join(",");
const J = (v: unknown) => JSON.stringify(v);
const throws = (f: () => unknown, re: RegExp, msg: string) => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e instanceof Error && re.test(e.message), `${msg}：${String(e)}`); };
const all = (f: U.RangedBytes) => arr(f.read(0, f.length));
const setup = (init: Uint8Array, opts?: { maxLength?: number }) => {
  const wp = new U.Workpiece(), bl = new U.Blobs(wp, "bl"), f = new U.RangedBytes(init, "bin", opts);
  bl.load("f", f);
  return { wp, bl, f };
};

describe("第二十三刀测试第 5 条：字节抄一份（clone）", () => {
  it("原样字节：同一份字节、同一个格式名，是另一个对象、没放进任何 Blobs（能放进另一个 Blobs）", async () => {
    const a = new U.RawBytes(bytes(1, 2, 3), "raw"), c = a.clone();
    assert(c !== a && c.inside === null, "另一个对象、里面不变");
    eq(c.format, "raw"); eq(arr(await c.toBytes()), "1,2,3");
    const wp = new U.Workpiece(), bl = new U.Blobs(wp, "x"); bl.load("c", c); eq(bl.get("c"), c, "放得进去");
  });
  it("分段字节：一样的字节和格式名；一步开着时抄 = 含这一步写的；之后两边各改各的；撤销原来那份不碰抄的；同一个 maxLength", () => {
    const init = new Uint8Array(10000).map((_, i) => i & 255);
    const { wp, bl, f } = setup(init, { maxLength: 12000 });
    const s = wp.begin();
    f.write(s.pass, [5000], [bytes(7, 7, 7)]);
    const c = f.clone();
    assert(c instanceof U.RangedBytes && c !== f, "新的一份");
    eq(c.format, "bin"); eq(c.length, 10000); eq(all(c), all(f), "抄的那一下的样子（含这一步写的）");
    eq(arr(c.read(5000, 3)), "7,7,7");
    f.write(s.pass, [5001], [bytes(1)]);   // 原来那份这一步里接着写（抄过之后再写要另抄那一块）
    eq(arr(c.read(5000, 3)), "7,7,7", "原来那份再写，抄的不变");
    s.commit();
    wp.history.undo();
    eq(all(f), arr(init), "原来那份撤回去了"); eq(arr(c.read(5000, 3)), "7,7,7", "撤原来那份不碰抄的");
    wp.history.redo(); eq(arr(f.read(5000, 2)), "7,1", "重做回来");
    // 抄的放进同一个 Blobs 的另一个名字下，再写它
    const s2 = wp.begin(); bl.set(s2.pass, "g", c); c.write(s2.pass, [0, 5000], [bytes(9), bytes(8)]); s2.commit();
    eq(arr(f.read(0, 1)), "0", "写抄的，原来的第一个字节不变"); eq(arr(f.read(5000, 2)), "7,1", "原来的那一块不变");
    eq(arr(c.read(0, 1)), "9"); eq(arr(c.read(5000, 3)), "8,7,7");
    wp.history.undo();
    eq(bl.get("g"), undefined, "放进去的那一步撤了"); eq(arr(c.read(5000, 3)), "7,7,7", "那一步里写抄的也撤了"); eq(arr(f.read(5000, 2)), "7,1", "原来的不动");
    wp.history.redo();
    eq(bl.get("g"), c, "重做放回来"); eq(arr(c.read(0, 1)), "9", "重做回来");
    const s3 = wp.begin();
    throws(() => c.setLength(s3.pass, 12001), /setLength/, "maxLength 跟着抄：超了照样抛");
    c.setLength(s3.pass, 12000); s3.commit(); eq(c.length, 12000);
  });
  it("分段字节：放掉之后抄 = 抛；没放进 Blobs 的新的一份不能直接写（要先放进去）", () => {
    const f = new U.RangedBytes(bytes(1, 2), "bin"), c = f.clone();
    const wp = new U.Workpiece(), s = wp.begin();
    throws(() => c.write(s.pass, [0], [bytes(5)]), /not in any blobs/, "还没放进任何 Blobs");
    s.cancel();
    f.release(); throws(() => f.clone(), /after release/, "放掉之后");
  });
  it("画（摊开着）：一步开着、笔抬了时抄 = 含这一步画的；新的那一份收着（第二十四刀第 0 节）、摊开后没有历史；取消原来那一步不碰抄的；两边各画各的", async () => {
    const wp = new U.Workpiece(), bl = new U.Blobs(wp, "pics"), p = Painting.blank(PW, PH, OPTS);
    bl.load("p", p);
    const leaf = (x: Painting) => x.kernel!.layerTree!.view().activeId!;
    const blank = J(printOf(p));
    const s = wp.begin();
    const t = p.begin(s.pass, "pixels"); p.kernel!.layerTiles.putRegion(leaf(p), 1, 1, 2, 2, new Uint8ClampedArray(16).fill(200)); t.commit();
    const c = p.clone(), drawn = J(printOf(p));
    assert(drawn !== blank, "对照：真画上了");
    eq(c.state, "folded", "新的那一份收着，不当场建内核"); eq(c.format, "ora");
    s.cancel();
    eq(J(printOf(p)), blank, "原来那一步取消了");
    await c.unfold();
    eq(J(printOf(c)), drawn, "抄的样子 = 抄的那一下（取消原来那一步不碰它）");
    eq(c.foldRefusal(), null, "新的那一份没有历史（能折回）");
    const wp2 = new U.Workpiece(), bl2 = new U.Blobs(wp2, "other"); bl2.load("c", c);
    const s2 = wp2.begin(); const t2 = c.begin(s2.pass, "more"); c.kernel!.layerTiles.putRegion(leaf(c), 5, 5, 1, 1, Uint8ClampedArray.of(1, 2, 3, 255)); t2.commit(); s2.commit();
    eq(J(printOf(p)), blank, "画抄的，原来的不变");
  });
  it("画：笔没抬时抄 = 抛（先抬笔）；放掉之后抄 = 抛", () => {
    const wp = new U.Workpiece(), bl = new U.Blobs(wp, "pics"), p = Painting.blank(PW, PH, OPTS);
    bl.load("p", p);
    const s = wp.begin(), t = p.begin(s.pass, "stroke");
    throws(() => p.clone(), /stroke is still open|stroke is open/, "笔没抬");
    t.cancel(); s.cancel();
    const q = Painting.blank(PW, PH, OPTS); q.release();
    throws(() => q.clone(), /after release/, "放掉之后");
  });
  it("画（收着）：抄的也收着，字节一样；摊开之后两边的样子一样", async () => {
    const p0 = Painting.blank(PW, PH, OPTS), ora = await p0.toBytes();
    const p = new Painting(ora, OPTS), c = p.clone();
    eq(c.state, "folded"); eq(arr(await c.toBytes()), arr(ora), "字节一样");
    await p.unfold(); await c.unfold();
    eq(J(printOf(c)), J(printOf(p)), "摊开一样");
  });
});

/** 抄不了的原样字节。 */
class NoClone extends Tagged { clone(): never { throw new Error("no clone: this blob cannot be copied"); } }
/** 抄出来的那一份格式名不对（放进 Blobs 时会抛），数得出还了几次：用来走「后面的写抛了」那条路。 */
class BadCopy extends U.RawBytes {
  copies: U.RawBytes[] = [];
  constructor(n: number) { super(Uint8Array.of(n), "bad"); }
  clone(): U.RawBytes {
    const c = new (class extends U.RawBytes { released = 0; release(): void { this.released++; } })(this.bytes, "bad/format");
    this.copies.push(c); return c;
  }
}
const ranged = (b: U.WorkpieceBlob | undefined): U.RangedBytes => { assert(b instanceof U.RangedBytes, `是分段字节：${String(b)}`); return b as U.RangedBytes; };

describe("第二十三刀测试第 6 条：抄一样东西连字节一起抄（写的面 copy）", () => {
  it("带字节的抄过去：to 上的字节一样、互不影响（两边各写）；撤销拿掉、重做回来", () => {
    const k = fresh(), A = k.aw, r = A.reader, a = gid(1), b = gid(2);
    A.load.asset(a, { _type: "pic", _etag: "e0", _timestamp: "t0", name: "src" });
    A.load.blob(a, new U.RangedBytes(bytes(1, 2, 3, 4), "bin"));
    const go = (f: (w: AssetWriter, p: U.WritePass) => void) => { const x = A.gestures.begin({ label: "x", direct: true }); f(A.writer, x.pass); eq(x.commit(), "committed"); };
    go((w, p) => { ranged(r.blob(a)).write(p, [0], [bytes(9)]); w.copy(p, a, b); });
    const fa = ranged(r.blob(a)), fb = ranged(r.blob(b));
    assert(fa !== fb, "另一份"); eq(fb.format, "bin"); eq(all(fb), "9,2,3,4", "同一步里先写再抄 = 抄到写过的");
    go((_w, p) => fb.write(p, [1], [bytes(7)]));
    eq(all(fa), "9,2,3,4", "写抄的，原来的不变");
    go((_w, p) => fa.write(p, [2], [bytes(6)]));
    eq(all(fb), "9,7,3,4", "写原来的，抄的不变");
    A.history.undo(); A.history.undo(); A.history.undo();
    eq(r.has(b), false, "撤到抄之前：to 不在"); eq(r.blob(b), undefined); eq(all(fa), "1,2,3,4");
    A.history.redo();
    eq(r.has(b), true, "重做回来"); eq(all(ranged(r.blob(b))), "9,2,3,4", "字节回到抄的那一下");
  });
  it("原样字节也抄（同一份字节、另一个对象）；没有字节的照旧只抄 JSON 和表", () => {
    const k = fresh(), A = k.aw, r = A.reader;
    A.load.asset(gid(1), { _type: "pic", _etag: "e0", _timestamp: "t0" }); A.load.blob(gid(1), new Tagged(42));
    A.load.asset(gid(3), { _type: "pic", _etag: "e0", _timestamp: "t0", name: "no blob" });
    const x = A.gestures.begin({ label: "x", direct: true });
    A.writer.copy(x.pass, gid(1), gid(2)); A.writer.copy(x.pass, gid(3), gid(4)); x.commit();
    eq(tagOf(r.blob(gid(2))), 42); assert(r.blob(gid(2)) !== r.blob(gid(1)), "另一个对象");
    eq(r.blob(gid(4)), undefined, "没有字节的不长出字节"); eq((r.find(gid(4), []) as AssetDoc | undefined)?.name, "no blob");
  });
  it("字节抄不了 = copy 抛、to 不在、什么都没变（手势里先查）", () => {
    const k = fresh(), A = k.aw, r = A.reader, a = gid(1);
    A.load.asset(a, { _type: "pic", _etag: "e0", _timestamp: "t0", name: "src" });
    A.load.table(a, "pt", 1, [{ spec: { name: "p", type: "f64" }, data: [5] }]);
    A.load.blob(a, new NoClone(3));
    const before = k.look(), x = A.gestures.begin({ label: "x", direct: true });
    throws(() => A.writer.copy(x.pass, a, gid(2)), /no clone/, "抛");
    eq(r.has(gid(2)), false, "to 不在"); eq(r.domains(gid(2)).length, 0, "也没有表"); eq(k.look(), before, "什么都没变");
    eq(x.commit(), "nothing", "这一步什么都没写");
  });
  it("后面的写抛了：抄出来、还没交给 Blobs 的那一份自己还掉（release 一次）", () => {
    const k = fresh(), A = k.aw, a = gid(1), src = new BadCopy(4);
    A.load.asset(a, { _type: "pic", _etag: "e0", _timestamp: "t0" }); A.load.blob(a, src);
    const before = k.look(), x = A.gestures.begin({ label: "x", direct: true });
    throws(() => A.writer.copy(x.pass, a, gid(2)), /format/, "放进 Blobs 时抛");
    eq(src.copies.length, 1); eq((src.copies[0] as unknown as { released: number }).released, 1, "还了一次");
    x.cancel(); eq(k.look(), before, "手势取消之后什么都没变");
  });
});

// 文档上：asset.shallowCopy、part.makeUnique 的结果带着字节（第 4 节「part.makeUnique 加一条钉住的测试、代码不改」）
const BLOB_REG: Registration = {
  name: "test-blob-clone",
  commands(reg) {
    reg.define({ name: "testBlob.put", tier: "low", doc: "test only", params: { guid: { shape: { kind: "guid" }, doc: "Which asset." }, bytes: { shape: { kind: "json" }, doc: "The bytes." } },
      run(w, p, a) { w.setBlob(p, a.guid as Guid, new U.RangedBytes(Uint8Array.from(a.bytes as number[]), "bin")); } });
    reg.define({ name: "testBlob.write", tier: "low", doc: "test only", params: { guid: { shape: { kind: "guid" }, doc: "Which asset." }, at: { shape: { kind: "json" }, doc: "Where." }, bytes: { shape: { kind: "json" }, doc: "The bytes." } },
      run(w, p, a) { ranged(w.blob(a.guid as Guid)).write(p, [a.at as number], [Uint8Array.from(a.bytes as number[])]); } });
  },
};
function doc(): Document {
  let n = 0;
  return createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: [...STANDARD_REGISTRATIONS, BLOB_REG] }, { conventions: {}, writtenBy: "blob-clone.test" });
}
const P = (n: number): Guid => `00000000-0000-4000-9000-${n.toString(16).padStart(12, "0")}`;

describe("第二十三刀测试第 6 条（续）：上层的两条命令抄出来的带字节", () => {
  it("asset.shallowCopy：抄出来的带一样的字节、各写各的", () => {
    const d = doc(), r = d.reader;
    d.runGesture([{ name: "asset.add", args: { guid: gid(1), type: "definitions", properties: { name: "one" } } }, { name: "testBlob.put", args: { guid: gid(1), bytes: [1, 2, 3] } }]);
    d.runGesture([{ name: "asset.shallowCopy", args: { pairs: [[gid(1), gid(2)]] } }]);
    eq(all(ranged(r.blob(gid(2)))), "1,2,3", "带着字节");
    d.runGesture([{ name: "testBlob.write", args: { guid: gid(2), at: 0, bytes: [9] } }]);
    eq(all(ranged(r.blob(gid(1)))), "1,2,3", "写抄的，原来的不变"); eq(all(ranged(r.blob(gid(2)))), "9,2,3");
  });
  it("part.makeUnique（钉住：代码没改，经写的面 copy 就带上了）：新的那一样带一样的字节、各写各的；撤销拿掉", () => {
    const d = doc(), r = d.reader;
    d.runGesture([
      { name: "asset.add", args: { guid: gid(2), type: "definitions", properties: { name: "two" } } },
      { name: "testBlob.put", args: { guid: gid(2), bytes: [4, 5] } },
      { name: "asset.add", args: { guid: gid(1), type: "definitions", properties: { name: "one", parts: [{ guid: P(1), asset: { ref: gid(2) } }] } } },
    ]);
    d.runGesture([{ name: "part.makeUnique", args: { owner: gid(1), parts: [P(1)], guid: gid(3) } }]);
    eq(all(ranged(r.blob(gid(3)))), "4,5", "带着字节");
    d.runGesture([{ name: "testBlob.write", args: { guid: gid(3), at: 1, bytes: [0] } }]);
    eq(all(ranged(r.blob(gid(2)))), "4,5", "写新的，原来的不变"); eq(all(ranged(r.blob(gid(3)))), "4,0");
    d.undo(); d.undo(); eq(r.has(gid(3)), false, "撤销拿掉");
  });
});
