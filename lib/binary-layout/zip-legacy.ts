// lib/binary-layout/zip-legacy.ts —— 同步的 zip 读写（第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 第二段乙前一半（edited by Claude Opus 5.5 2026-11-17）：整份字节在手上的那一套挪到这里，名字后面加了 Sync / Legacy。
// 按范围读的 ZipReader、一段一段写的 ZipWriter 在 zip.ts。后一半 Cartridge 换成异步的 ProjectFile 时，这个文件整个删掉
// （提案 12.2：ZipFile、writeZip、packEntry、ZipRaw、ZipEntryIn 退役）。只有 Cartridge 和它的测试还在用它。
// 从 tools/convert-legacy/zip.ts 搬来（写法不变）：时间一律 1980-01-01 00:00、名字按 UTF-8 标记、不写 extra、不用 zip64。
// 这次加的（施工单第十六节第 1 条）：
// · 每个条目单独说存着还是压；能收「已经压好的」条目原样放进去（没变的块用上次的字节；没装进来的块从原文件抄）。
// · 读：先只读中央目录，不解开任何数据；要哪个条目解哪个；可以只解开一个条目的开头一段（读 safetensors 的头）。
// · 读了多少字节记在 stats 里（第 70 条拿它验「目录不读数据」）。
// · 压缩、解压都由调用的人递进来（ZipCodec；施工单第十九节第 4 条）：这一层不挑实现。测试和工具递 node 的 zlib
//   （tools/convert-legacy/node-zip-codec.ts）；app 用哪个到接整线的那一集定（仓里有 vendor/zip-js、画画内核带的 fflate）。
//   同一个压缩函数 + 同样的输入 = 同样的字节。
// 本文件只 import ./crc32.ts。

import { crc32 } from "./crc32.ts";

/** 同步的压缩和解压（都是 raw deflate，没有 zlib / gzip 的头）。后一半退役。 */
export interface SyncZipCodec {
  /** 压一份。同样的输入要给同样的字节（存盘「同样的内容写出同样的字节」靠它）。 */
  deflateRaw(data: Uint8Array): Uint8Array;
  /** 整个解开。size = zip 目录里写的解开后的大小（可以拿来一次分配）；解出来多了少了，这一层会再核。 */
  inflateRaw(src: Uint8Array, size: number): Uint8Array;
  /**
   * 只要开头 want 个字节：解到够了就停（读一块的目录只要 safetensors 的头，不解开后面的数据；第 70 条）。
   * data 至少 want 个（流先完了就是全部）；read = 为此读了多少个压过的字节（只读开头时报数用）。
   */
  inflateRawPrefix(src: Uint8Array, want: number): { readonly data: Uint8Array; readonly read: number };
}

/** 一个条目压好的样子：原样写回去就是同一个条目。 */
export interface ZipRaw {
  readonly method: 0 | 8;
  readonly crc32: number;
  /** 解开以后多大。 */
  readonly size: number;
  /** 文件里的那一段（method 0 = 原字节；8 = 压过的）。 */
  readonly compressed: Uint8Array;
}
export type ZipEntryIn =
  | { readonly path: string; readonly data: Uint8Array; /** true = 存着不压（自己带压缩的：图片、ora）。 */ readonly store: boolean }
  | { readonly path: string; readonly raw: ZipRaw };

const DOS_TIME = 0, DOS_DATE = (0 << 9) | (1 << 5) | 1;   // 1980-01-01 00:00:00
const FLAG_UTF8 = 0x0800;

/** 把一份字节做成一个条目压好的样子（存盘时算一次，留着下次原样用）。 */
export function packEntry(data: Uint8Array, store: boolean, codec: SyncZipCodec): ZipRaw {
  const compressed = store ? data : codec.deflateRaw(data);
  return { method: store ? 0 : 8, crc32: crc32(data), size: data.length, compressed };
}

/** 写 zip：条目的先后照给的先后。同一个路径两次 = 抛。 */
export function writeZip(entries: readonly ZipEntryIn[], codec: SyncZipCodec): Uint8Array {
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  const seen = new Set<string>();
  const enc = new TextEncoder();
  for (const e of entries) {
    if (seen.has(e.path)) throw new Error(`zip: duplicate path ${e.path}`);
    seen.add(e.path);
    const r = "raw" in e ? e.raw : packEntry(e.data, e.store, codec);
    const name = enc.encode(e.path);
    if (r.compressed.length >= 0xffffffff || r.size >= 0xffffffff) throw new Error(`zip: ${e.path} too large for a non-zip64 archive`);
    const local = new Uint8Array(30 + name.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, FLAG_UTF8, true); lv.setUint16(8, r.method, true);
    lv.setUint16(10, DOS_TIME, true); lv.setUint16(12, DOS_DATE, true); lv.setUint32(14, r.crc32, true);
    lv.setUint32(18, r.compressed.length, true); lv.setUint32(22, r.size, true); lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true);
    local.set(name, 30);
    const cen = new Uint8Array(46 + name.length), cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, FLAG_UTF8, true); cv.setUint16(10, r.method, true);
    cv.setUint16(12, DOS_TIME, true); cv.setUint16(14, DOS_DATE, true); cv.setUint32(16, r.crc32, true);
    cv.setUint32(20, r.compressed.length, true); cv.setUint32(24, r.size, true); cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cen.set(name, 46);
    parts.push(local, r.compressed); central.push(cen);
    offset += local.length + r.compressed.length;
  }
  if (entries.length >= 0xffff) throw new Error("zip: too many entries for a non-zip64 archive");
  if (offset >= 0xffffffff) throw new Error("zip: archive too large for non-zip64");
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cdSize + 22);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  for (const p of central) { out.set(p, at); at += p.length; }
  out.set(end, at);
  return out;
}

export interface LegacyZipEntryInfo {
  readonly path: string;
  readonly method: 0 | 8;
  readonly crc32: number;
  readonly size: number;
  readonly compressedSize: number;
  /** 本地头在整个 zip 里从哪开始。 */
  readonly headerAt: number;
  /** 数据在整个 zip 里从哪开始。 */
  readonly dataAt: number;
}
/** 读了多少：目录、压过的字节、解出来的字节、原样抄走的字节。 */
export interface ZipReadStats { directoryBytes: number; compressedRead: number; inflated: number; rawCopied: number }

/** 读 zip：只认上面那种写法能写出来的形状（没有注释、没有 zip64、没有加密）。打开只读中央目录。 */
export class ZipFile {
  readonly bytes: Uint8Array;
  private readonly _codec: SyncZipCodec;
  readonly stats: ZipReadStats = { directoryBytes: 0, compressedRead: 0, inflated: 0, rawCopied: 0 };
  private readonly _entries = new Map<string, LegacyZipEntryInfo>();

  constructor(bytes: Uint8Array, codec: SyncZipCodec) {
    this.bytes = bytes;
    this._codec = codec;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const endAt = bytes.length - 22;
    if (endAt < 0 || dv.getUint32(endAt, true) !== 0x06054b50) throw new Error("zip: no end-of-central-directory record at the end (not a zip, or it has a comment)");
    const n = dv.getUint16(endAt + 10, true), cdSize = dv.getUint32(endAt + 12, true), cdAt = dv.getUint32(endAt + 16, true);
    if (cdAt + cdSize !== endAt) throw new Error("zip: central directory is not right before the end record");
    const dec = new TextDecoder("utf-8", { fatal: true });
    let p = cdAt;
    for (let i = 0; i < n; i++) {
      if (p + 46 > endAt || dv.getUint32(p, true) !== 0x02014b50) throw new Error(`zip: bad central header ${i}`);
      const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true);
      const csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      if (flags & 1) throw new Error("zip: encrypted entries are not supported");
      if (method !== 0 && method !== 8) throw new Error(`zip: compression method ${method} is not supported`);
      const path = dec.decode(bytes.subarray(p + 46, p + 46 + nl));
      if (lo + 30 > cdAt || dv.getUint32(lo, true) !== 0x04034b50) throw new Error(`zip: bad local header for ${path}`);
      const dataAt = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      if (dataAt + csize > cdAt) throw new Error(`zip: ${path} runs past the central directory`);
      if (method === 0 && csize !== usize) throw new Error(`zip: stored entry ${path} has different sizes`);
      if (this._entries.has(path)) throw new Error(`zip: duplicate path ${path}`);
      this._entries.set(path, { path, method: method as 0 | 8, crc32: crc, size: usize, compressedSize: csize, headerAt: lo, dataAt });
      p += 46 + nl + xl + cl;
    }
    this.stats.directoryBytes = cdSize + 22;
  }

  /** 中央目录里的先后。 */
  entries(): readonly LegacyZipEntryInfo[] { return [...this._entries.values()]; }
  has(path: string): boolean { return this._entries.has(path); }
  info(path: string): LegacyZipEntryInfo {
    const e = this._entries.get(path);
    if (!e) throw new Error(`zip: no entry ${path}`);
    return e;
  }
  /** 压好的那一段，原样（存盘时抄过去）。不解开、不核 CRC。 */
  raw(path: string): ZipRaw {
    const e = this.info(path);
    this.stats.rawCopied += e.compressedSize;
    return { method: e.method, crc32: e.crc32, size: e.size, compressed: this.bytes.subarray(e.dataAt, e.dataAt + e.compressedSize) };
  }
  /** 整个条目解开，核 CRC。返回的是一份新的（不和整个 zip 共用底层）。 */
  read(path: string): Uint8Array {
    const e = this.info(path);
    const src = this.bytes.subarray(e.dataAt, e.dataAt + e.compressedSize);
    this.stats.compressedRead += e.compressedSize;
    const data = e.method === 0 ? src.slice() : this._codec.inflateRaw(src, e.size);
    this.stats.inflated += data.length;
    if (data.length !== e.size) throw new Error(`zip: ${path} is ${data.length} bytes, the directory says ${e.size}`);
    if (crc32(data) !== e.crc32) throw new Error(`zip: ${path} CRC mismatch (the file is damaged)`);
    return data;
  }
  /** 只要开头 n 个字节。要的就是整个条目 = 整个读（核 CRC）；不然解到够了就停，不核 CRC（没解完核不了）。 */
  readPrefix(path: string, n: number): Uint8Array {
    const e = this.info(path);
    const want = Math.min(n, e.size);
    if (want === e.size) return this.read(path);
    if (e.method === 0) { this.stats.compressedRead += want; this.stats.inflated += want; return this.bytes.slice(e.dataAt, e.dataAt + want); }
    const r = this._codec.inflateRawPrefix(this.bytes.subarray(e.dataAt, e.dataAt + e.compressedSize), want);
    this.stats.compressedRead += r.read;
    this.stats.inflated += r.data.length;
    if (r.data.length < want) throw new Error(`zip: ${path} ends after ${r.data.length} bytes, the directory says ${e.size}`);
    return r.data.slice(0, want);
  }
}
