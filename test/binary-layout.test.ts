// 数据层 src/utilities/binary-layout：按范围读的 zip、一段一段写的 zip、来源 / 去处、I64、垫齐（第 2 集刀 3 第二段乙前一半）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）。提案 ai-docs/20261117-episode2-segment-b-proposal.md 第三节、7.2、7.3、12.2。
// 这一层自己的口子。（工程文件那一层的第 78–84 条原来在 file-format-attacks 里，大刀第零刀跟着上一代的格式库删了。）
import { describe, it, eq, assert } from "./runner.mjs";
import {
  SourceReadError, ZipReader, ZipWriter, blobSource, crc32, memorySink, memorySource, readSafetensors, writeSafetensors,
  type ByteSource, type Tensor, type ZipCodec,
} from "../src/utilities/binary-layout/index.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";

const enc = new TextEncoder();
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
/** 好压的、又不全是一个字节的数据。 */
function text(n: number, seed = 1): Uint8Array {
  const out = new Uint8Array(n);
  let x = seed | 1;
  for (let i = 0; i < n; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; out[i] = 97 + ((x >>> 8) & 7); }
  return out;
}
/** 几乎压不动的数据。 */
function noise(n: number, seed = 7): Uint8Array {
  const out = new Uint8Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; out[i] = x & 255; }
  return out;
}
async function throwsAsync(f: () => Promise<unknown>, test: (e: unknown) => boolean, what: string): Promise<void> {
  let caught: unknown = null;
  try { await f(); } catch (e) { caught = e; }
  assert(caught !== null, `${what}: did not throw`);
  assert(test(caught), `${what}: threw the wrong thing: ${caught instanceof Error ? caught.message : String(caught)}`);
}
const ENTRIES = [
  { path: "manifest.json", data: enc.encode('{"contract":"x"}\n'), store: false },
  { path: "common.safetensors", data: text(50_000), store: false },
  { path: "textures/a.png", data: noise(3000), store: true },
  { path: "empty", data: new Uint8Array(0), store: false },
  { path: "名字/表情🐱.txt", data: enc.encode("中文"), store: false },
];
async function build(codec: ZipCodec = nodeZipCodec): Promise<Uint8Array> {
  const sink = memorySink();
  const w = new ZipWriter(sink, codec);
  for (const e of ENTRIES) await w.add(e.path, e.data, e.store);
  await w.finish();
  return sink.bytes();
}

describe("src/utilities/binary-layout · 按范围读、一段一段写的 zip", () => {
  it("CRC-32 的公开标准校验值：\"123456789\" → CBF43926；空 → 0（第三十五节：不靠外部工具）", () => {
    eq(crc32(enc.encode("123456789")).toString(16), "cbf43926");
    eq(crc32(new Uint8Array(0)), 0);
  });
  it("写出来的再读回来逐字节一样；同样的输入写两次字节一样", async () => {
    // 第二段丙（11-17）：转换工具自己那份 zip 删了（全仓只留这一份读写，施工单第十六节第 3 条），这里不再拿它对照；
    // 和别的实现对照原来交给转换工具里的 check-official.py（Python 自带的 zipfile + 官方 safetensors 库；大刀第零刀跟着转换工具删了）。
    const bytes = await build();
    assert(sameBytes(bytes, await build()), "same input, same bytes");
    const z = await ZipReader.open(memorySource(bytes), nodeZipCodec);
    for (const e of ENTRIES) assert(sameBytes(await z.read(e.path), e.data), e.path);
  });

  it("打开只读末尾：最后 98 字节（目录的结尾 + 放得下 zip64 的两份记录）+ 中央目录，一共两次读；条目照写的先后", async () => {
    const bytes = await build();
    const src = memorySource(bytes);
    const z = await ZipReader.open(src, nodeZipCodec);
    eq(src.reads.length, 2);
    eq(JSON.stringify(src.reads[0]), JSON.stringify([bytes.length - 98, 98]));   // 第三十七节：22 → 98（edited by Claude Opus 5.5 2026-11-18）
    const [cdAt, cdLen] = src.reads[1];
    eq(cdAt + cdLen, bytes.length - 22, "the directory sits right before the end record");
    eq(z.stats.directoryBytes, cdLen + 98);
    eq(z.entries().map((e) => e.path).join("|"), ENTRIES.map((e) => e.path).join("|"));
    eq(z.info("textures/a.png").method, 0); eq(z.info("common.safetensors").method, 8);
  });

  it("读一个条目 = 一次范围读（本地头 + 数据），不碰别的条目；读出来的和写进去的一样", async () => {
    const bytes = await build();
    const src = memorySource(bytes);
    const z = await ZipReader.open(src, nodeZipCodec);
    for (const e of ENTRIES) {
      const before = src.reads.length;
      const got = await z.read(e.path);
      assert(sameBytes(got, e.data), e.path);
      eq(src.reads.length - before, 1, `${e.path}: one read`);
      const [at, len] = src.reads[src.reads.length - 1];
      const info = z.info(e.path);
      eq(at, info.headerAt, `${e.path}: starts at its local header`);
      eq(len, 30 + enc.encode(e.path).length + info.compressedSize, `${e.path}: header + data, nothing more`);
    }
    // 第二次读同一个：本地头记着了，只读数据
    const before = src.reads.length;
    await z.read("common.safetensors");
    const [at] = src.reads[before];
    eq(at, z.info("common.safetensors").headerAt + 30 + "common.safetensors".length);
  });

  it("同一个条目同时要两次只读一次，各拿一份（改一份不影响另一份）", async () => {
    const bytes = await build();
    const src = memorySource(bytes);
    const z = await ZipReader.open(src, nodeZipCodec);
    const n0 = src.reads.length;
    const [a, b, c] = await Promise.all([z.read("common.safetensors"), z.read("common.safetensors"), z.read("manifest.json")]);
    eq(src.reads.length - n0, 2, "common once, manifest once");
    assert(sameBytes(a, b) && a !== b && a.buffer !== b.buffer, "two copies");
    a[0] ^= 0xff;
    assert(sameBytes(b, ENTRIES[1].data), "a scribble on one copy does not reach the other");
    assert(sameBytes(c, ENTRIES[0].data), "manifest");
    eq(z.stats.compressedRead, z.info("common.safetensors").compressedSize + z.info("manifest.json").compressedSize, "the joiner is not counted twice");
  });

  it("来源读失败 = SourceReadError（哪个条目、哪一段、原来的错误）；失败不记着，再读会重读", async () => {
    const bytes = await build();
    const inner = memorySource(bytes);
    let failNext = false;
    const src: ByteSource = { size: inner.size, read: (o, l) => (failNext ? (failNext = false, Promise.reject(new Error("disk gone"))) : inner.read(o, l)) };
    const z = await ZipReader.open(src, nodeZipCodec);
    failNext = true;
    const info = z.info("common.safetensors");
    await throwsAsync(() => z.read("common.safetensors"), (e) => e instanceof SourceReadError && e.path === "common.safetensors" && e.offset === info.headerAt && e.length > 0 && (e.cause as Error).message === "disk gone", "first read");
    assert(sameBytes(await z.read("common.safetensors"), ENTRIES[1].data), "second read works");
    // 打开时读不出目录
    const dead: ByteSource = { size: bytes.length, read: () => Promise.reject(new Error("no")) };
    await throwsAsync(() => ZipReader.open(dead, nodeZipCodec), (e) => e instanceof SourceReadError && e.path === "(end record)", "open");
  });

  it("只解开头：压过的从 4 KiB 读起、不够才翻倍，比整个条目读得少；n ≥ 整个条目 = 整个读、核 CRC", async () => {
    const big = text(400_000, 3);
    const sink = memorySink();
    const w = new ZipWriter(sink, nodeZipCodec);
    await w.add("big", big, false);
    await w.add("stored", big.subarray(0, 9000), true);
    await w.finish();
    const src = memorySource(sink.bytes());
    const z = await ZipReader.open(src, nodeZipCodec);
    const csize = z.info("big").compressedSize;
    assert(csize > 4096 * 4, `compressed size ${csize} is big enough to show the doubling`);
    const head = await z.readPrefix("big", 100);
    assert(sameBytes(head, big.subarray(0, 100)), "first 100 bytes");
    assert(z.stats.compressedRead <= 4096, `read ${z.stats.compressedRead} compressed bytes for 100`);
    const z2 = await ZipReader.open(memorySource(sink.bytes()), nodeZipCodec);
    const mid = await z2.readPrefix("big", 200_000);
    assert(sameBytes(mid, big.subarray(0, 200_000)), "first half");
    assert(z2.stats.compressedRead < csize, `half needs less than the whole (${z2.stats.compressedRead} of ${csize})`);
    const z3 = await ZipReader.open(memorySource(sink.bytes()), nodeZipCodec);
    assert(sameBytes(await z3.readPrefix("big", 10_000_000), big), "n past the end = whole entry");
    eq(z3.stats.compressedRead, csize);
    const s0 = (await ZipReader.open(memorySource(sink.bytes()), nodeZipCodec));
    assert(sameBytes(await s0.readPrefix("stored", 50), big.subarray(0, 50)), "stored prefix");
    eq(s0.stats.compressedRead, 50, "a stored prefix reads only those bytes");
  });

  it("文件坏了：存着不压的条目改一个字节 = 读的时候说 CRC 不对；数据越过中央目录 = 打开就拒", async () => {
    const bytes = await build();
    const z0 = await ZipReader.open(memorySource(bytes), nodeZipCodec);
    const i = z0.info("textures/a.png");
    const bad = bytes.slice();
    bad[i.headerAt + 30 + "textures/a.png".length + 5] ^= 1;
    const z = await ZipReader.open(memorySource(bad), nodeZipCodec);
    await throwsAsync(() => z.read("textures/a.png"), (e) => e instanceof Error && /CRC mismatch/.test(e.message), "crc");
    await throwsAsync(() => ZipReader.open(memorySource(bytes.slice(0, bytes.length - 1)), nodeZipCodec), (e) => e instanceof Error && /not a zip|end-of-central/.test(e.message), "cut short");
  });

  it("原样抄：一段一段（chunk）、不解开、字节和原来的条目一样；读了多少记进来源的 rawCopied", async () => {
    const bytes = await build();
    let inflates = 0;
    const spy: ZipCodec = { ...nodeZipCodec, inflateRaw: (s, n) => { inflates++; return nodeZipCodec.inflateRaw(s, n); }, inflateRawPartial: (s) => { inflates++; return nodeZipCodec.inflateRawPartial(s); } };
    const z = await ZipReader.open(memorySource(bytes), spy);
    const sink = memorySink();
    const w = new ZipWriter(sink, spy, { chunk: 1000 });
    for (const e of ENTRIES) await w.copy(z, e.path);
    await w.add("extra", enc.encode("x"), false);
    await w.copy(z, "manifest.json", "renamed.json");
    const done = await w.finish();
    eq(inflates, 0, "copy never inflates");
    const total = ENTRIES.reduce((a, e) => a + z.info(e.path).compressedSize, 0) + z.info("manifest.json").compressedSize;
    eq(z.stats.rawCopied, total);
    const csize = z.info("common.safetensors").compressedSize;
    assert(sink.writes.filter((n) => n === 1000).length >= Math.floor(csize / 1000), "the big entry went in 1000-byte pieces");
    eq(done.size, sink.bytes().length);
    const back = await ZipReader.open(memorySource(sink.bytes()), nodeZipCodec);
    for (const e of ENTRIES) {
      assert(sameBytes(await back.read(e.path), e.data), e.path);
      eq(back.info(e.path).crc32, z.info(e.path).crc32); eq(back.info(e.path).compressedSize, z.info(e.path).compressedSize);
    }
    assert(sameBytes(await back.read("renamed.json"), ENTRIES[0].data), "copied under another path");
  });

  it("写的规矩：同一个路径两次 = 抛；finish 之后不能再写；一次一个条目；去处抛了就照样抛", async () => {
    const w = new ZipWriter(memorySink(), nodeZipCodec);
    await w.add("a", enc.encode("1"), false);
    await throwsAsync(() => w.add("a", enc.encode("2"), false), (e) => e instanceof Error && /duplicate/.test(e.message), "duplicate");
    const p = w.add("b", text(10_000), false);
    await throwsAsync(() => w.add("c", enc.encode("3"), false), (e) => e instanceof Error && /one entry at a time/.test(e.message), "two at once");
    await p;
    await w.finish();
    await throwsAsync(() => w.add("d", enc.encode("4"), false), (e) => e instanceof Error && /finished/.test(e.message), "after finish");
    let n = 0;
    const broken = { write: (): Promise<void> => (++n === 2 ? Promise.reject(new Error("disk full")) : Promise.resolve()) };
    const w2 = new ZipWriter(broken, nodeZipCodec);
    await throwsAsync(() => w2.add("a", enc.encode("1"), false), (e) => e instanceof Error && e.message === "disk full", "sink failure");
  });

  it("压缩、解压递进来的可以是异步的；给了 crc 就不再算", async () => {
    const slow: ZipCodec = {
      deflateRaw: async (d) => { await Promise.resolve(); return nodeZipCodec.deflateRaw(d); },
      inflateRaw: async (s, n) => { await Promise.resolve(); return nodeZipCodec.inflateRaw(s, n); },
      inflateRawPartial: async (s) => { await Promise.resolve(); return nodeZipCodec.inflateRawPartial(s); },
    };
    const bytes = await build(slow);
    assert(sameBytes(bytes, await build()), "same bytes either way");
    const z = await ZipReader.open(memorySource(bytes), slow);
    assert(sameBytes(await z.read("common.safetensors"), ENTRIES[1].data), "async inflate");
    const sink = memorySink();
    const w = new ZipWriter(sink, nodeZipCodec);
    const e = await w.add("x", enc.encode("hello"), true, 0x12345678);
    eq(e.crc32, 0x12345678, "the given crc is written as is (the reader catches a wrong one)");
  });

  it("来源：memorySource 越界 = 拒、给的是拷贝；blobSource 读切片", async () => {
    const bytes = await build();
    const src = memorySource(bytes);
    await throwsAsync(() => src.read(bytes.length - 2, 3), (e) => e instanceof RangeError, "past the end");
    await throwsAsync(() => src.read(-1, 1), (e) => e instanceof RangeError, "negative");
    const piece = await src.read(0, 4);
    piece[0] = 0;
    eq(bytes[0], 0x50, "a copy");
    const z = await ZipReader.open(blobSource(new Blob([bytes])), nodeZipCodec);
    assert(sameBytes(await z.read("common.safetensors"), ENTRIES[1].data), "blob");
  });
});

describe("src/utilities/binary-layout · safetensors 的 I64 和垫齐", () => {
  it("I64 存得进读得回（BigInt64Array）；排在 F64 前面（官方库的排法）", () => {
    const t = new Map<string, Tensor>([
      ["a.f", { dtype: "F64", shape: [2], data: new Float64Array([1.5, -2]) }],
      ["b.i", { dtype: "I64", shape: [3], data: new BigInt64Array([0n, -(2n ** 53n), 2n ** 53n]) }],
      ["c.u", { dtype: "U8", shape: [1], data: new Uint8Array([9]) }],
    ]);
    const f = readSafetensors(writeSafetensors(t, {}));
    eq([...f.header.arrays.values()].sort((x, y) => x.begin - y.begin).map((a) => a.name).join(","), "b.i,a.f,c.u");
    const back = f.tensors.get("b.i")!;
    eq(back.dtype, "I64");
    assert(back.data instanceof BigInt64Array, "BigInt64Array");
    eq([...(back.data as BigInt64Array)].map(String).join(","), ["0", String(-(2n ** 53n)), String(2n ** 53n)].join(","));
  });

  it("padAfterFirst：排前面的那几个之后放一个全零的 U8，把后面的垫到 8 的倍数；用不着就不放；名字撞了 = 抛", () => {
    const names = (n: number): Tensor => ({ dtype: "U8", shape: [n, 16], data: new Uint8Array(n * 16) });
    const mk = (absent: number): Map<string, Tensor> => new Map<string, Tensor>([
      ["entity.guid", names(3)],
      ["entity.absent", { dtype: "BOOL", shape: [absent], data: new Uint8Array(absent) }],
      ["x.f", { dtype: "F64", shape: [2], data: new Float64Array([1, 2]) }],
      ["y.i", { dtype: "I32", shape: [1], data: new Int32Array([5]) }],
    ]);
    const first = ["entity.guid", "entity.absent"];
    const odd = readSafetensors(writeSafetensors(mk(3), {}, { first, padAfterFirst: "padding" })).header;
    const order = [...odd.arrays.values()].sort((x, y) => x.begin - y.begin);
    eq(order.map((a) => a.name).join(","), "entity.guid,entity.absent,padding,x.f,y.i");
    const pad = odd.arrays.get("padding")!;
    eq(pad.dtype, "U8"); eq(pad.end - pad.begin, 5, "48 + 3 bytes → 5 bytes of padding");
    for (const a of order) if (a.dtype === "F64" || a.dtype === "I32") eq(a.begin % (a.dtype === "F64" ? 8 : 4), 0, `${a.name} aligned`);
    eq((odd.headerBytes) % 8, 0, "the header itself is padded to 8 (official rule), so data offsets are file offsets mod 8");
    const even = readSafetensors(writeSafetensors(mk(8), {}, { first, padAfterFirst: "padding" })).header;
    assert(!even.arrays.has("padding"), "48 + 8 bytes is already a multiple of 8");
    let threw = false;
    try { writeSafetensors(new Map([...mk(3), ["padding", names(1)]]), {}, { first, padAfterFirst: "padding" }); } catch { threw = true; }
    assert(threw, "a real array called padding");
  });
});
