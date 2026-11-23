// test/undo-ranged-bytes.test.ts —— 大刀第五刀之二第 3 段：能按范围改的字节（施工单第五刀之二第 3 节；第 7 节第 13–17 条）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀之二）。只经 lib/undo/index.ts。
import { describe, it, eq, assert } from "./runner.mjs";
import * as U from "../lib/undo/index.ts";
import { counterSubject, walk } from "./undo-contract.ts";
import { jsonSubject } from "./undo-json-kit.ts";
import { rangedSubject, type RangedH } from "./undo-blobs-kit.ts";

const bytes = (...xs: number[]) => Uint8Array.from(xs);
const arr = (b: Uint8Array) => Array.from(b).join(",");
const setup = (init: Uint8Array, opts?: { maxLength?: number }) => {
  const wp = new U.Workpiece(), bl = new U.Blobs(wp, "bl"), f = new U.RangedBytes(init, "bin", opts);
  bl.load("f", f);
  return { wp, bl, f };
};
const throws = (f: () => unknown, re: RegExp, msg: string) => { let e: unknown = null; try { f(); } catch (x) { e = x; } assert(e instanceof Error && re.test(e.message), `${msg}：${String(e)}`); };

describe("第五刀之二第 3 段：能按范围改的字节（第 13 条：随机走）", () => {
  for (const seed of [301, 302, 303, 304, 305, 306]) it(`种子 ${seed}：随机的写、改长度、记号、回到记号、取消、撤销、重做（旁边一份普通的 Uint8Array 当模型）`, () => {
    const made: RangedH[] = [];
    const r = walk([rangedSubject("rb", made)], seed, 500);
    assert((r.moves.commit ?? 0) > 20 && (r.moves.undo ?? 0) > 10 && (r.moves.rewind ?? 0) > 5, JSON.stringify(r.moves));
    assert(r.threw > 10, `不合法的也出过（${r.threw}）`);
  });
  it("塞会抛的对调、额度很小、和 JSON / 计数组件混着", () => {
    let flips = 0, ev = 0;
    for (const seed of [311, 312, 313, 314]) {
      const r = walk([rangedSubject("rb"), jsonSubject("j"), counterSubject("n")], seed, 600, { quotaBytes: seed % 2 ? 20000 : 1 << 30 });
      flips += r.flipErrors; ev += r.evicted;
    }
    assert(flips > 0, `对调抛过（${flips}）`); assert(ev > 0, `挤过（${ev}）`);
  });
});

describe("第五刀之二第 3 段：写、改长度的规矩（第 14 条）", () => {
  it("越界、段数对不上、长度不对 = 抛，什么都没变", () => {
    const { wp, f } = setup(bytes(1, 2, 3, 4), { maxLength: 10 });
    const s = wp.begin();
    throws(() => f.write(s.pass, [3], [bytes(9, 9)]), /outside/, "最后一段出了头");
    throws(() => f.write(s.pass, [0, 4], [bytes(7), bytes(8)]), /outside/, "第二段整个在外面（前一段也没做）");
    throws(() => f.write(s.pass, [-1], [bytes(1)]), /outside/, "负的偏移");
    throws(() => f.write(s.pass, [0.5], [bytes(1)]), /outside/, "不是整数的偏移");
    throws(() => f.write(s.pass, [0, 1], [bytes(1)]), /same length/, "段数对不上");
    throws(() => f.write(s.pass, [0], [[1] as unknown as Uint8Array]), /not a Uint8Array/, "段不是字节");
    throws(() => f.setLength(s.pass, 11), /setLength/, "超过 maxLength");
    throws(() => f.setLength(s.pass, -1), /setLength/, "负的");
    throws(() => f.setLength(s.pass, 2.5), /setLength/, "不是整数");
    eq(arr(f.read(0, 4)), "1,2,3,4"); eq(f.length, 4);
    eq(s.changed().reports.size, 0, "什么都没报");
    s.cancel();
  });
  it("重叠的段后面的盖前面的；读越界 = 抛；截短再拉长是 0（取消回得来）", () => {
    const { wp, f } = setup(bytes(1, 2, 3, 4, 5, 6));
    const s = wp.begin();
    f.write(s.pass, [0, 2], [bytes(9, 9, 9, 9), bytes(7)]);
    eq(arr(f.read(0, 6)), "9,9,7,9,5,6");
    throws(() => f.read(4, 3), /outside/, "读越界");
    f.setLength(s.pass, 2); f.setLength(s.pass, 6);
    eq(arr(f.read(0, 6)), "9,9,0,0,0,0", "拉出来的那一段是 0，不是原来的字节");
    s.cancel();
    eq(arr(f.read(0, 6)), "1,2,3,4,5,6", "取消回得来");
  });
  it("跨块的大文件：截短到块中间再拉长，那一块后面也是 0；撤销、重做都回得来", () => {
    const n = 4096 * 3 + 100, init = new Uint8Array(n).map((_, i) => (i % 250) + 1);
    const { wp, f } = setup(init);
    let s = wp.begin(); f.setLength(s.pass, 5000); f.setLength(s.pass, n); s.commit();
    const now = f.read(0, n);
    eq(now.subarray(0, 5000).every((v, i) => v === init[i]), true); eq(now.subarray(5000).every((v) => v === 0), true);
    wp.history.undo(); eq(arr(f.read(0, n)), arr(init));
    wp.history.redo(); eq(arr(f.read(0, n)), arr(now));
    s = wp.begin(); f.setLength(s.pass, 0); s.commit(); eq(f.length, 0);
    wp.history.undo(); eq(arr(f.read(0, n)), arr(now));
  });
  it("没放进 Blobs = 写抛；release 之后读、写、toBytes 都抛", async () => {
    const f = new U.RangedBytes(bytes(1), "bin"), wp = new U.Workpiece(), s = wp.begin();
    throws(() => f.write(s.pass, [0], [bytes(2)]), /not in any blobs/, "没放进去");
    eq(arr(f.read(0, 1)), "1", "没放进去也能读");
    s.cancel();
    const fresh = new U.Workpiece(), bl2 = new U.Blobs(fresh, "b2"), h = new U.RangedBytes(bytes(5), "bin"); bl2.load("x", h);
    const s3 = fresh.begin(); bl2.set(s3.pass, "x", undefined); s3.commit();
    // 历史里还拿着它：没 release；把历史挤掉就 release 了
    fresh.history.setQuotaBytes(1); const s4 = fresh.begin(); bl2.set(s4.pass, "y", new U.RawBytes(bytes(1), "raw")); s4.commit();
    throws(() => h.read(0, 1), /after release/, "release 之后读");
    const s5 = fresh.begin();
    throws(() => h.write(s5.pass, [0], [bytes(1)]), /after release/, "release 之后写");
    s5.cancel();
    let rejected = false; await h.toBytes().catch(() => { rejected = true; }); eq(rejected, true, "release 之后 toBytes");
  });
  it("写都报同一块（\"bytes\"）：写之前的口抛 = 抛、什么都没动（第八刀第 2 节）", () => {
    const { wp, f } = setup(bytes(1, 2));
    const seen: string[] = [];
    wp.writeHook = (name, where, what) => { const w = where as U.BlobsWriteSite; seen.push(`${name}:${w.key}:${String(w.area)}`); throw new U.RefusedError(what, "锁着"); };
    const s = wp.begin();
    throws(() => f.write(s.pass, [0], [bytes(9)]), /锁着/, "口不让");
    throws(() => f.setLength(s.pass, 5), /锁着/, "口不让");
    eq(arr(f.read(0, 2)), "1,2"); eq(seen.join(" | "), `bl:f:${U.RANGED_BYTES_AREA} | bl:f:${U.RANGED_BYTES_AREA}`, "两种写都报那一块");
    wp.writeHook = null; s.cancel();
  });
});

describe("第五刀之二第 3 段：抄进来、交出去（第 15 条）", () => {
  it("toBytes() 之后再写，先前交出去的那一份不变；构造时交进来的那份之后被改，它不变；写进去的段之后被改，它不变", async () => {
    const init = bytes(1, 2, 3), { wp, f } = setup(init);
    init[0] = 99;
    eq(arr(f.read(0, 3)), "1,2,3", "构造时抄了");
    const s = wp.begin();
    const p = bytes(7); f.write(s.pass, [1], [p]); p[0] = 42;
    eq(arr(f.read(0, 3)), "1,7,3", "写进去的是抄的");
    const shot = f.toBytes();
    f.write(s.pass, [0, 2], [bytes(5), bytes(6)]);
    eq(arr(await shot), "1,7,3", "交出去的那一份定在调的那一下");
    const again = await f.toBytes(); again[0] = 0;
    eq(arr(f.read(0, 3)), "5,7,6", "交出去的是新的一份");
    s.commit();
  });
});

describe("第五刀之二第 3 段：额度（第 16 条）", () => {
  it("一个 1 MiB 的写一个字节，落定：这一条占的额度是块的量级，不是 1 MiB", () => {
    const { wp, f } = setup(new Uint8Array(1 << 20));
    const u0 = wp.history.usageBytes(), s = wp.begin(); f.write(s.pass, [123456], [bytes(1)]); s.commit();
    const d = wp.history.usageBytes() - u0;
    assert(d >= 4096 && d < 3 * 4096, `一块的量级：${d}`);
    wp.history.undo();
    const d2 = wp.history.usageBytes() - u0;
    assert(d2 < 3 * 4096, `撤销之后重新估，还是一块的量级：${d2}`);
  });
});

describe("第五刀之二第 3 段：变了什么（第 17 条）", () => {
  it("写了又写回原值 = null；改长度报两个长度；ranges 照偏移排、不重叠、挨着的并起来，盖得住每个真变了的字节", () => {
    const n = 4096 * 2 + 10, init = new Uint8Array(n).map((_, i) => i & 7);
    const { wp, f } = setup(init);
    let s = wp.begin();
    f.write(s.pass, [5], [bytes(99)]); f.write(s.pass, [5], [bytes(init[5])]);
    eq(s.changed().reports.get("bl") ?? null, null, "写回原值 = 没变");
    s.cancel();
    s = wp.begin();
    const at = [3, 4090, 4100, 8000];
    for (const o of at) f.write(s.pass, [o], [bytes(200, 201)]);
    s.commit();
    wp.history.undo();
    const r = wp.history.redo()!.changes.reports.get("bl") as U.BlobsChanges;
    const c = r.changed[0].inside as unknown as U.RangedBytesChanges;
    eq(c.areas.join(","), U.RANGED_BYTES_AREA); eq(c.lengthBefore, n); eq(c.lengthAfter, n);
    for (let k = 1; k < c.ranges.length; k++) assert(c.ranges[k - 1].offset + c.ranges[k - 1].length < c.ranges[k].offset, `不重叠、挨着的并了：${JSON.stringify(c.ranges)}`);
    const now = f.read(0, n);
    for (let x = 0; x < n; x++) if (now[x] !== init[x]) assert(c.ranges.some((g) => g.offset <= x && x < g.offset + g.length), `第 ${x} 个字节变了却没报`);
    s = wp.begin(); f.setLength(s.pass, 20); s.commit();
    const c2 = (wp.history.undo()!.changes.reports.get("bl") as U.BlobsChanges).changed[0].inside as unknown as U.RangedBytesChanges;
    eq(c2.lengthBefore, 20); eq(c2.lengthAfter, n);
  });
  it("预演：每帧回到记号再写，发布出去的报的是上一次发布到现在", () => {
    const { wp, f } = setup(new Uint8Array(100));
    const s = wp.begin(); s.mark();
    for (let k = 1; k <= 5; k++) {
      s.rewindTo(1); f.write(s.pass, [k], [bytes(k)]);
      const c = (s.flush().reports.get("bl") as U.BlobsChanges).changed[0].inside as unknown as U.RangedBytesChanges;
      if (k > 1) assert(c.ranges.some((g) => g.offset <= k - 1 && k - 1 < g.offset + g.length), `上一帧写的那一处回去了也报（${JSON.stringify(c.ranges)}）`);
      assert(c.ranges.some((g) => g.offset <= k && k < g.offset + g.length), "这一帧写的报了");
    }
    s.commit();
  });
});
