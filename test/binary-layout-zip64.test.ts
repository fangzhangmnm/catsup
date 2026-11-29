// 数据层 src/utilities/binary-layout 的 zip64（施工单第三十七节；契约第十一节第 19 条）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of 2026-11-18（foundation-1）
// 常驻测试（这一组一秒以内）：头的编码解码（大数）、把门槛调小的那一组 + 默认门槛钉住、同样的内容同样的字节、读的那一头该拒的都拒、
// 名字碰巧像定位记录、从本地头走。七万个条目、真过 4 GB、单个条目过 4 GB、拿 Python 对照 = 一次性的验收，不在这里（user 11-18：「验收和常驻测试是两回事」）。
// 形状照 test/binary-layout/zip64-kit.ts 里照规范自己写的拆包器对，不拿 zip.ts 自己的读法对自己。
import { describe, it, eq, assert } from "./runner.mjs";
import { ZipReader, ZipWalker, ZipWriter, memorySink, memorySource, type ByteSource, type ZipEntryInfo } from "../src/utilities/binary-layout/index.ts";
import { _zipInternals, type Zip64Limits } from "../src/utilities/binary-layout/zip.ts";
import { nodeZipCodec as codec } from "./node-zip-codec.ts";
import { REAL, expectShape, inspect, type Limits } from "./binary-layout/zip64-kit.ts";

const F16 = 0xffff, F32 = 0xffffffff, MAX = Number.MAX_SAFE_INTEGER;
const enc = new TextEncoder();
const dv = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

interface Item { readonly path: string; readonly data: Uint8Array; readonly store: boolean }
async function build(items: readonly Item[], lim?: Partial<Zip64Limits>): Promise<{ bytes: Uint8Array; entries: readonly ZipEntryInfo[] }> {
  const sink = memorySink();
  const w = new ZipWriter(sink, codec, lim ? { _zip64: lim } : undefined);
  for (const it of items) await w.add(it.path, it.data, it.store);
  const r = await w.finish();
  return { bytes: sink.bytes(), entries: r.entries };
}
/** 中央目录读回每个条目、从本地头走一遍：都和写进去的一样。 */
async function readBack(src: ByteSource, items: readonly Item[]): Promise<void> {
  const z = await ZipReader.open(src, codec);
  eq(z.entries().length, items.length, "entry count");
  for (const it of items) assert(same(await z.read(it.path), it.data), `${it.path} reads back`);
  const w = new ZipWalker(src, codec);
  let at = 0;
  for (const it of items) {
    const e = await w.entryAt(at);
    assert(e !== null, `walker stops before ${it.path}`);
    eq(e!.path, it.path);
    assert(same(await w.read(e!), it.data), `walker reads ${it.path}`);
    at = e!.next;
  }
}
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
async function rejects(bytes: Uint8Array, re: RegExp, what: string): Promise<void> {
  let caught: unknown = null;
  try {
    const z = await ZipReader.open(memorySource(bytes), codec);
    for (const e of z.entries()) await z.read(e.path);
  } catch (e) { caught = e; }
  assert(caught !== null, `${what}: read without complaint`);
  assert(re.test(String((caught as Error).message)), `${what}: wrong reason: ${(caught as Error).message}`);
}
/** 好压的一段（压过的远小于原来的）。 */
const runs = (n: number, c = 97): Uint8Array => new Uint8Array(n).fill(c);
/** 压不动的一段。 */
function noise(n: number, seed = 7): Uint8Array {
  const out = new Uint8Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; out[i] = x & 255; }
  return out;
}
/** 三种装不下都碰得到的一组条目：小的、好压的大的（只有解开的大小装不下）、压不动的（压过的比原来大）、存着不压的（门槛全调小时三项都写满）、只有位置装不下的、两个大小都装不下又不一样的（压过的比原来大）。 */
function mixed(): Item[] {
  return [
    { path: "a.json", data: enc.encode('{"a":1}'), store: false },
    { path: "blocks/b.bin", data: runs(400), store: false },
    { path: "d.bin", data: noise(60, 5), store: false },
    { path: "c.png", data: noise(90, 3), store: true },
    { path: "目录/e.json", data: enc.encode("〔中文名字〕".repeat(9)), store: false },
    { path: "f.json", data: runs(20, 98), store: false },
    { path: "g.bin", data: noise(100, 9), store: false },
  ];
}

describe("zip64：头的编码解码（大数）", () => {
  const { localHeader, centralHeader, endRecords, readCentral, LIMITS } = _zipInternals;
  const name = enc.encode("x/大.bin");
  const BIG = [2 ** 32 - 1, 2 ** 32, 2 ** 40, 2 ** 53 - 1];
  it("2^32 − 1、2^32、2^40、2^53 − 1：本地头、中央目录、结尾记录写进去读出来一样", () => {
    for (const v of BIG) {
      // 本地头：两个大小都写满、扩展里先解开的后压过的
      const l = localHeader(name, 8, 0x12345678, v - 1, v, LIMITS), lv = dv(l);
      eq(lv.getUint16(4, true), 45); eq(lv.getUint32(18, true), F32); eq(lv.getUint32(22, true), F32); eq(lv.getUint16(28, true), 20);
      const x = 30 + name.length;
      eq(lv.getUint16(x, true), 1); eq(lv.getUint16(x + 2, true), 16);
      eq(Number(lv.getBigUint64(x + 4, true)), v); eq(Number(lv.getBigUint64(x + 12, true)), v - 1);
      // 中央目录：三项各种组合
      for (const [u, c, o] of [[v, v, v], [v, 5, 7], [5, v, 7], [5, 7, v], [v, 5, v]] as const) {
        const e: ZipEntryInfo = { path: "x/大.bin", method: 8, crc32: 0xdeadbeef, size: u, compressedSize: c, headerAt: o };
        const h = centralHeader(name, e, LIMITS);
        const back = readCentral(h, 0, 0, new TextDecoder("utf-8", { fatal: true }));
        eq(JSON.stringify(back.e), JSON.stringify({ ...e, crc32: 0xdeadbeef }));
        eq(back.next, h.length);
        eq(dv(h).getUint16(6, true), 45);
      }
      // 结尾：条目数、目录的大小和位置（位置 + 大小 = 定位记录里写的，不许过 2^53 − 1）
      const cdAt = MAX - v, t = endRecords(v, v, cdAt, LIMITS), tv = dv(t);
      eq(t.length, 56 + 20 + 22);
      eq(Number(tv.getBigUint64(24, true)), v); eq(Number(tv.getBigUint64(32, true)), v); eq(Number(tv.getBigUint64(40, true)), v); eq(Number(tv.getBigUint64(48, true)), cdAt);
      eq(Number(tv.getBigUint64(56 + 8, true)), MAX, "locator → zip64 end record");
      eq(tv.getUint16(76 + 10, true), F16); eq(tv.getUint32(76 + 12, true), F32);
      eq(tv.getUint32(76 + 16, true), cdAt >= F32 ? F32 : cdAt, "only what does not fit is maxed");
    }
  });
  it("三项都写满、三个数都不一样：扩展里的先后照标准（解开的、压过的、位置）", () => {
    const [u, c, o] = [2 ** 40, 2 ** 40 + 5, 2 ** 32 + 9];
    const e: ZipEntryInfo = { path: "x/大.bin", method: 8, crc32: 7, size: u, compressedSize: c, headerAt: o };
    const h = centralHeader(name, e, LIMITS), x = 46 + name.length + 4, hv = dv(h);
    eq(JSON.stringify([hv.getBigUint64(x, true), hv.getBigUint64(x + 8, true), hv.getBigUint64(x + 16, true)].map(Number)), JSON.stringify([u, c, o]));
    eq(JSON.stringify(readCentral(h, 0, 0, new TextDecoder("utf-8", { fatal: true })).e), JSON.stringify(e));
    const l = dv(localHeader(name, 8, 7, c, u, LIMITS)), lx = 30 + name.length + 4;
    eq(JSON.stringify([l.getBigUint64(lx, true), l.getBigUint64(lx + 8, true)].map(Number)), JSON.stringify([u, c]));
  });
  it("装得下的（0xFFFFFFFE、0xFFFE）照老样子写：没有扩展、解开要 2.0、只有 22 字节的结尾", () => {
    const l = dv(localHeader(name, 0, 1, F32 - 1, F32 - 1, LIMITS));
    eq(l.getUint16(4, true), 20); eq(l.getUint16(28, true), 0); eq(l.getUint32(18, true), F32 - 1);
    const h = centralHeader(name, { path: "x", method: 0, crc32: 1, size: F32 - 1, compressedSize: F32 - 1, headerAt: F32 - 1 }, LIMITS);
    eq(h.length, 46 + name.length); eq(dv(h).getUint16(6, true), 20);
    const t = endRecords(F16 - 1, F32 - 1, F32 - 1, LIMITS);
    eq(t.length, 22); eq(dv(t).getUint16(10, true), F16 - 1);
  });
  it("2^53 拒：写不进去，读到也拒", () => {
    let threw = 0;
    for (const f of [
      () => localHeader(name, 8, 0, 2 ** 53, 1, LIMITS),
      () => centralHeader(name, { path: "x", method: 8, crc32: 0, size: 1, compressedSize: 1, headerAt: 2 ** 53 }, LIMITS),
      () => endRecords(1, 1, 2 ** 53, LIMITS),
    ]) { try { f(); } catch (e) { if (/2\^53/.test(String(e))) threw++; } }
    eq(threw, 3);
    const h = centralHeader(name, { path: "x", method: 8, crc32: 0, size: 2 ** 40, compressedSize: 1, headerAt: 0 }, LIMITS);
    dv(h).setBigUint64(46 + name.length + 4, 2n ** 53n, true);
    let msg = "";
    try { readCentral(h, 0, 0, new TextDecoder("utf-8", { fatal: true })); } catch (e) { msg = String(e); }
    assert(/past 2\^53/.test(msg), msg);
  });
  it("名字超过 65535 字节 = 说明白的抛错（以前高位悄悄截掉、写出坏包）；正好 65535 写得进读得回", async () => {
    const sink = memorySink(), w = new ZipWriter(sink, codec);
    let msg = "";
    try { await w.add("n".repeat(65536), runs(3), false); } catch (e) { msg = String(e); }
    assert(/at most 65535/.test(msg), msg);
    const okName = "名".repeat(21845);   // 3 × 21845 = 65535 字节
    await w.add(okName, runs(3), false);
    await w.finish();
    const z = await ZipReader.open(memorySource(sink.bytes()), codec);
    assert(same(await z.read(okName), runs(3)));
  });
  it("测试用的口子只收 1 到真门槛之间的整数", () => {
    let bad = 0;
    for (const lim of [{ entries: 0 }, { size: 1.5 }, { offset: F32 + 1 }, { entries: F16 + 1 }]) {
      try { new ZipWriter(memorySink(), codec, { _zip64: lim }); } catch { bad++; }
    }
    eq(bad, 4);
  });
});

describe("zip64：把门槛调小的那一组（测试用的内部口子）", () => {
  const cases: [string, Partial<Limits>][] = [
    ["只有条目数装不下", { entries: 4 }],
    ["只有大小装不下", { size: 64 }],
    ["只有位置装不下", { offset: 150 }],
    ["三种一起", { entries: 4, size: 64, offset: 150 }],
  ];
  for (const [what, lim] of cases) {
    it(`${what}：形状照规范、读得回、从本地头走得过去`, async () => {
      const items = mixed();
      const { bytes, entries } = await build(items, lim);
      const L: Limits = { ...REAL, ...lim };
      const z = await inspect(memorySource(bytes));
      const s = expectShape(z, entries, L);
      // 这一组真的碰到了它要碰的
      if (lim.entries) assert(s.end64 && z.eocd.entries === F16, "count maxed");
      if (lim.size) assert(s.localsBig >= 3 && s.centralsBig >= 3, `sizes maxed ${s.localsBig}/${s.centralsBig}`);
      if (lim.size) assert(z.central.some((r) => r.u32 === F32 && r.c32 !== F32) && z.central.some((r) => r.c32 === F32 && r.u32 !== F32), "only-one-size cases");
      if (lim.size) assert(z.central.some((r) => r.u32 === F32 && r.c32 === F32 && r.size !== r.compressedSize), "both sizes maxed and different");
      if (lim.offset) assert(s.end64 && z.eocd.cdAt === F32 && z.central.some((r) => r.lo32 === F32), "offsets maxed");
      if (!lim.size) eq(s.localsBig, 0);
      if (!lim.offset && !lim.size) eq(s.centralsBig, 0);
      await readBack(memorySource(bytes), items);
      // 打开还是两次读：末尾 98 字节 + 中央目录
      const src = memorySource(bytes);
      const r = await ZipReader.open(src, codec);
      eq(src.reads.length, 2);
      eq(JSON.stringify(src.reads[0]), JSON.stringify([bytes.length - 98, 98]));
      // 读一个条目也只读一次（本地头多了扩展字段，中央目录知道）
      for (const e of r.entries()) { const k = src.reads.length; await r.read(e.path); eq(src.reads.length, k + 1, `one read for ${e.path}`); }
    });
  }
  it("默认的门槛就是 0xFFFF 个条目、0xFFFFFFFF 字节（≥ 它才用扩展）", () => {
    eq(JSON.stringify(_zipInternals.LIMITS), JSON.stringify({ entries: 0xffff, size: 0xffffffff, offset: 0xffffffff }));
    eq(JSON.stringify(REAL), JSON.stringify(_zipInternals.LIMITS), "the spec-side checker uses the same limits");
  });
  it("装得下的包：一个 zip64 的字节都没有（没有扩展、全是 2.0、结尾只有 22 字节）", async () => {
    const items = mixed();
    const { bytes, entries } = await build(items);
    const s = expectShape(await inspect(memorySource(bytes)), entries, REAL);
    eq(JSON.stringify(s), JSON.stringify({ localsBig: 0, centralsBig: 0, end64: false }));
  });
  it("文件比 98 字节还短（只有空包短得了：有一个条目就至少 100 字节）：末尾读到头", async () => {
    const { bytes } = await build([]);
    eq(bytes.length, 22);
    const src = memorySource(bytes);
    const z = await ZipReader.open(src, codec);
    eq(JSON.stringify(src.reads[0]), JSON.stringify([0, 22]));
    eq(z.entries().length, 0);
  });
});

describe("zip64：同样的内容同样的字节（过了上限的包上也成立）", () => {
  it("全新写的，和「改一处再存、没变的条目原样抄」的，两份一样", async () => {
    const lim = { entries: 4, size: 64, offset: 150 };
    const items = mixed();
    const fresh = await build(items, lim);
    // 先存一份第 3 个不一样的，再「改回来」：没变的原样抄，变了的那个重新写
    const changed = items.map((x, i) => (i === 3 ? { ...x, data: noise(70, 11) } : x));
    const old = await build(changed, lim);
    const from = await ZipReader.open(memorySource(old.bytes), codec);
    const sink = memorySink(), w = new ZipWriter(sink, codec, { _zip64: lim });
    for (const [i, x] of items.entries()) {
      if (i === 3) await w.add(x.path, x.data, x.store);
      else await w.copy(from, x.path);
    }
    await w.finish();
    assert(same(sink.bytes(), fresh.bytes), "copy-and-rewrite = fresh");
  });
});

describe("zip64：弄坏清单（每处都拒）", () => {
  const lim = { entries: 4, size: 64, offset: 150 };
  async function broken(): Promise<{ bytes: Uint8Array; z: Awaited<ReturnType<typeof inspect>> }> {
    const { bytes } = await build(mixed(), lim);
    return { bytes: bytes.slice(), z: await inspect(memorySource(bytes)) };
  }
  const splice = (b: Uint8Array, at: number, n: number): Uint8Array => { const o = new Uint8Array(b.length - n); o.set(b.subarray(0, at)); o.set(b.subarray(at + n), at); return o; };
  it("zip64 的结尾记录截短", async () => {
    const { bytes, z } = await broken();
    await rejects(splice(bytes, z.z64!.at + 48, 8), /locator points to/, "8 bytes cut out of the zip64 end record");
    const b2 = bytes.slice(); dv(b2).setBigUint64(z.z64!.at + 4, 36n, true);
    await rejects(b2, /not 56 bytes/, "record size 36");
  });
  it("定位记录指错", async () => {
    const { bytes, z } = await broken();
    dv(bytes).setBigUint64(z.locator!.at + 8, BigInt(z.z64!.at - 1), true);
    await rejects(bytes, /locator points to/, "locator off by one");
    const { bytes: b2, z: z2 } = await broken();
    dv(b2).setUint32(z2.locator!.at + 16, 2, true);
    await rejects(b2, /single-disk/, "two disks");
  });
  it("条目数对不上", async () => {
    const { bytes, z } = await broken();
    const n = z.central.length;
    dv(bytes).setBigUint64(z.z64!.at + 24, BigInt(n - 1), true); dv(bytes).setBigUint64(z.z64!.at + 32, BigInt(n - 1), true);
    await rejects(bytes, /central directory has \d+ bytes after them/, "one entry fewer");
    const { bytes: b2, z: z2 } = await broken();
    dv(b2).setBigUint64(z2.z64!.at + 24, BigInt(n + 1), true);
    await rejects(b2, /on this disk/, "disk count ≠ total");
    // 老的结尾记录里没写满的条目数要和 zip64 里的一样
    const { bytes: b3 } = await build(mixed(), { offset: 150 });
    const z3 = await inspect(memorySource(b3));
    dv(b3).setUint16(z3.eocd.at + 10, z3.central.length - 1, true);
    await rejects(b3, /disagree on the entry count/, "old count ≠ zip64 count");
  });
  it("扩展字段长度不对", async () => {
    const { bytes, z } = await broken();
    const r = z.central.find((x) => x.extras[0]?.data.length === 24)!;
    assert(r, "a record with three maxed fields");
    // [0x0001, 24][24] → [0x0001, 16][16][0x9999, 4][4]：总长不变
    const x = r.at + 46 + r.nl, v = dv(bytes);
    v.setUint16(x + 2, 16, true); v.setUint16(x + 4 + 16, 0x9999, true); v.setUint16(x + 4 + 18, 4, true);
    await rejects(bytes, /zip64 extra block is 16 bytes, 24 expected/, "short zip64 extra");
  });
  it("该有没有、不该有却有", async () => {
    const { bytes, z } = await broken();
    const r = z.central.find((x) => x.extras.length)!;
    dv(bytes).setUint16(r.at + 46 + r.nl, 0x0002, true);
    await rejects(bytes, /maxed-out field but no zip64 extra block/, "0x0001 renamed");
    const { bytes: b2, z: z2 } = await broken();
    const one = z2.central.find((x) => +(x.u32 === F32) + +(x.c32 === F32) + +(x.lo32 === F32) === 1 && x.lo32 === F32)!;
    assert(one, "a record with only the offset maxed");
    dv(b2).setUint32(one.at + 42, one.headerAt, true);
    await rejects(b2, /zip64 extra block but no field is maxed out/, "extra on a record that fits");
  });
  it("扩展多了：两个 0x0001", async () => {
    const { bytes, z } = await broken();
    const r = z.central.find((x) => x.extras[0]?.data.length === 24)!;
    // [0x0001, 24][24] → [0x0001, 8][8][0x0001, 8][8]：总长不变，0x0001 出现两次
    const x = r.at + 46 + r.nl, v = dv(bytes);
    v.setUint16(x + 2, 8, true); v.setUint16(x + 12, 1, true); v.setUint16(x + 14, 8, true);
    await rejects(bytes, /two zip64 extra blocks/, "two zip64 blocks");
  });
  it("老的结尾记录里没写满的目录大小、位置要和 zip64 里的一样；目录要紧挨着 zip64 的结尾", async () => {
    const { bytes } = await build(mixed(), { entries: 4 });
    const z = await inspect(memorySource(bytes));
    const b1 = bytes.slice(); dv(b1).setUint32(z.eocd.at + 12, z.eocd.cdSize - 1, true);
    await rejects(b1, /disagree on the central directory size/, "old cd size ≠ zip64");
    const b2 = bytes.slice(); dv(b2).setUint32(z.eocd.at + 16, z.eocd.cdAt + 1, true);
    await rejects(b2, /disagree on the central directory offset/, "old cd offset ≠ zip64");
    // 目录和 zip64 的结尾之间多 4 个字节，定位记录跟着挪（别的都对得上）
    const { bytes: b3, z: z3 } = await broken();
    const at = z3.z64!.at, b4 = new Uint8Array(b3.length + 4);
    b4.set(b3.subarray(0, at)); b4.set([1, 2, 3, 4], at); b4.set(b3.subarray(at), at + 4);
    dv(b4).setBigUint64(z3.locator!.at + 4 + 8, BigInt(at + 4), true);
    await rejects(b4, /not right before the zip64 end record/, "gap between the directory and the zip64 end record");
  });
  it("数超过 2^53 − 1", async () => {
    const { bytes, z } = await broken();
    const r = z.central.find((x) => x.extras.length)!;
    dv(bytes).setBigUint64(r.at + 46 + r.nl + 4, 2n ** 53n, true);
    await rejects(bytes, /past 2\^53/, "entry value 2^53");
    const { bytes: b2, z: z2 } = await broken();
    dv(b2).setBigUint64(z2.z64!.at + 40, 2n ** 53n, true);
    await rejects(b2, /past 2\^53/, "central directory size 2^53");
  });
  it("从本地头走：扩展坏了 = 停（null），不猜", async () => {
    const { bytes, z } = await broken();
    const l = z.locals.find((x) => x.extras.length)!;
    const w = async (b: Uint8Array): Promise<unknown> => new ZipWalker(memorySource(b), codec).entryAt(l.at);
    assert((await w(bytes)) !== null, "intact");
    const b1 = bytes.slice(); dv(b1).setUint16(l.at + 30 + l.nl, 0x0002, true);
    eq(await w(b1), null, "extra renamed");
    const b2 = bytes.slice(); dv(b2).setUint32(l.at + 18, 5, true);
    eq(await w(b2), null, "only one size maxed");
    const b3 = bytes.slice(); dv(b3).setBigUint64(l.at + 30 + l.nl + 4, 2n ** 53n, true);
    eq(await w(b3), null, "2^53");
    const b4 = bytes.slice(); dv(b4).setUint32(l.at + 18, l.compressedSize, true); dv(b4).setUint32(l.at + 22, l.size, true);
    eq(await w(b4), null, "extra on a local header whose sizes fit");
  });
  it("装得下的包，最后一个名字的末尾正好长得像定位记录：不去找、照样读得对", async () => {
    // 定位记录 20 字节 = 记号 PK\x06\x07、盘号 0、位置（8 字节，都是 ASCII）、盘数 1；全是合法的 UTF-8
    const fake = "PK\x06\x07\0\0\0\0" + "\x10\0\0\0\0\0\0\0" + "\x01\0\0\0";
    const items: Item[] = [{ path: "a.json", data: enc.encode("{}"), store: false }, { path: "z/" + fake, data: runs(30), store: false }];
    const { bytes } = await build(items);
    const tail = bytes.subarray(bytes.length - 42, bytes.length - 22);
    eq(dv(tail).getUint32(0, true), 0x07064b50, "the locator signature sits where a locator would");
    await readBack(memorySource(bytes), items);
  });
});
