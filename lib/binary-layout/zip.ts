// lib/binary-layout/zip.ts —— 按范围读的 zip、一段一段写的 zip（第 2 集刀 3 第二段乙）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 提案 ai-docs/20261117-episode2-segment-b-proposal.md 第三节、12.2；施工单第二十二节第 7 条、第二十七节。
// 时间一律 1980-01-01 00:00、名字按 UTF-8 标记、不写 extra、不用 zip64。
// 读（ZipReader）：
// · 打开只读文件末尾：最后 22 个字节（目录的结尾）+ 整个中央目录。别的一个字节都不碰。
// · 每个条目的本地头第一次读这个条目时才读，和数据一起一次范围读（本地头的长度先按中央目录的名字、没有 extra 猜；猜错了补读）。
// · read = 整个条目解开、核 CRC；readPrefix = 开头至少 n 个字节（压过的先读 n / 4 个、至少 256 个，解不够就翻倍再读，直到够了或者读完；
//   重复解的那部分加起来不超过一倍）。n 就是整个条目时走 read、核 CRC。
// · 同一个条目同时被要两次只读一次（第 79 条）：读到一半的记在一张表里，后来的拿同一次读的结果（拷一份，各用各的）。
//   读完、读失败都从表里拿掉：失败不留，再要会重新读（第 80 条）。
// · 来源抛了 = SourceReadError：哪个条目、哪一段，原来的错误挂在 cause 上。
// 从本地头走（ZipWalker；第 3 集刀 1b，edited by Claude Opus 5.5 2026-11-18；提案 20261118-definition-graph-proposal.md 2.1 乙）：
// · 不读文件末尾的目录，从第 0 个字节起一个本地头一个本地头往后走——只要包最前面的一段（清单、公共块的头）时用。
// · 只认上面那种写法：本地头里写着 CRC 和两个大小（没有数据描述符）、压法 0 或 8、没加密；不是 = entryAt 给 null，调的人退回去读目录。
// · 一个条目读过的压过的字节记着，往后要更多只补读没读过的那一段。
// 写（ZipWriter）：
// · add = 压好写一段（store = 不压；crc 给了就不再算）；copy = 从另一份 zip 原样抄一个条目压过的那一段，一段一段（chunk，默认 1 MiB），不解开。
// · 写的先后照调的先后；finish 写中央目录。去处抛了就照样抛，这一份不算写成。
// 压缩、解压由调用的人递进来（ZipCodec），同步、异步都行：库里一律 await。
// 本文件只 import ./crc32.ts 和 ./source.ts。

import { crc32 } from "./crc32.ts";
import type { ByteSink, ByteSource } from "./source.ts";

type MaybePromise<T> = T | Promise<T>;

/** 递进来的压缩和解压（都是 raw deflate，没有 zlib / gzip 的头）。同步、异步都行。 */
export interface ZipCodec {
  /** 压一份。同样的输入要给同样的字节（存盘「同样的内容写出同样的字节」靠它）。 */
  deflateRaw(data: Uint8Array): MaybePromise<Uint8Array>;
  /** 整个解开。size = zip 目录里写的解开后的大小（可以拿来一次分配）；解出来多了少了，这一层会再核。 */
  inflateRaw(src: Uint8Array, size: number): MaybePromise<Uint8Array>;
  /** src 是一段压过的流的开头，可能没完：能解出来的都解出来（不够不算错）。 */
  inflateRawPartial(src: Uint8Array): MaybePromise<Uint8Array>;
}

export interface ZipEntryInfo {
  readonly path: string;
  readonly method: 0 | 8;
  readonly crc32: number;
  /** 解开以后多大。 */
  readonly size: number;
  readonly compressedSize: number;
  /** 本地头在整个 zip 里从哪开始。 */
  readonly headerAt: number;
}
/** 读了多少：目录、压过的字节、解出来的字节、原样抄走的字节。 */
export interface ZipReadStats { directoryBytes: number; compressedRead: number; inflated: number; rawCopied: number }

/** 来源读不出来：哪个条目（目录 = "(end record)" / "(central directory)"）、哪一段。原来的错误在 cause。 */
export class SourceReadError extends Error {
  readonly path: string;
  readonly offset: number;
  readonly length: number;
  constructor(path: string, offset: number, length: number, cause: unknown) {
    super(`zip: reading ${path} (${length} bytes at ${offset}) failed: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = "SourceReadError";
    this.path = path;
    this.offset = offset;
    this.length = length;
  }
}

const DOS_TIME = 0, DOS_DATE = (0 << 9) | (1 << 5) | 1;   // 1980-01-01 00:00:00
const FLAG_UTF8 = 0x0800;
/** readPrefix 第一次读多少压过的字节：要的字节数的四分之一（压缩的数据很少小于四倍），至少这么多。第二段乙后一半：以前固定 4 KiB，只要一个 4 KiB 的头时解出来 20 多 KiB（第 70 条）。 */
const PREFIX_MIN = 256;

async function readSpan(src: ByteSource, path: string, offset: number, length: number): Promise<Uint8Array> {
  let b: Uint8Array;
  try { b = await src.read(offset, length); } catch (e) { throw new SourceReadError(path, offset, length, e); }
  if (b.length !== length) throw new SourceReadError(path, offset, length, new Error(`the source gave ${b.length} bytes`));
  return b;
}
function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (!a.length) return b;
  const out = new Uint8Array(a.length + b.length);
  out.set(a); out.set(b, a.length);
  return out;
}

/** 读 zip：只认上面那种写法能写出来的形状（没有注释、没有 zip64、没有加密）。 */
export class ZipReader {
  readonly source: ByteSource;
  readonly stats: ZipReadStats = { directoryBytes: 0, compressedRead: 0, inflated: 0, rawCopied: 0 };
  private readonly _codec: ZipCodec;
  private readonly _entries: Map<string, ZipEntryInfo>;
  private readonly _nameLen: Map<string, number>;
  /** 中央目录从哪开始（数据不许越过它）。 */
  private readonly _cdAt: number;
  /** 读过本地头的条目：数据从哪开始。 */
  private readonly _dataAt = new Map<string, number>();
  private readonly _inflight = new Map<string, Promise<Uint8Array>>();

  private constructor(source: ByteSource, codec: ZipCodec, entries: Map<string, ZipEntryInfo>, nameLen: Map<string, number>, cdAt: number, dirBytes: number) {
    this.source = source;
    this._codec = codec;
    this._entries = entries;
    this._nameLen = nameLen;
    this._cdAt = cdAt;
    this.stats.directoryBytes = dirBytes;
  }

  /** 只读文件末尾：目录的结尾 + 中央目录。 */
  static async open(source: ByteSource, codec: ZipCodec): Promise<ZipReader> {
    const size = source.size;
    const endAt = size - 22;
    if (endAt < 0) throw new Error("zip: shorter than an end-of-central-directory record (not a zip)");
    const end = await readSpan(source, "(end record)", endAt, 22);
    const ev = new DataView(end.buffer, end.byteOffset, end.byteLength);
    if (ev.getUint32(0, true) !== 0x06054b50) throw new Error("zip: no end-of-central-directory record at the end (not a zip, or it has a comment)");
    const n = ev.getUint16(10, true), cdSize = ev.getUint32(12, true), cdAt = ev.getUint32(16, true);
    if (cdAt + cdSize !== endAt) throw new Error("zip: central directory is not right before the end record");
    const cd = await readSpan(source, "(central directory)", cdAt, cdSize);
    const dv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
    const dec = new TextDecoder("utf-8", { fatal: true });
    const entries = new Map<string, ZipEntryInfo>(), nameLen = new Map<string, number>();
    let p = 0;
    for (let i = 0; i < n; i++) {
      if (p + 46 > cdSize || dv.getUint32(p, true) !== 0x02014b50) throw new Error(`zip: bad central header ${i}`);
      const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true);
      const csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      if (p + 46 + nl > cdSize) throw new Error(`zip: central header ${i} runs past the directory`);
      if (flags & 1) throw new Error("zip: encrypted entries are not supported");
      if (method !== 0 && method !== 8) throw new Error(`zip: compression method ${method} is not supported`);
      let path: string;
      try { path = dec.decode(cd.subarray(p + 46, p + 46 + nl)); } catch { throw new Error(`zip: central header ${i} name is not UTF-8`); }
      if (lo + 30 + csize > cdAt) throw new Error(`zip: ${path} runs past the central directory`);
      if (method === 0 && csize !== usize) throw new Error(`zip: stored entry ${path} has different sizes`);
      if (entries.has(path)) throw new Error(`zip: duplicate path ${path}`);
      entries.set(path, { path, method: method as 0 | 8, crc32: crc, size: usize, compressedSize: csize, headerAt: lo });
      nameLen.set(path, nl);
      p += 46 + nl + xl + cl;
    }
    return new ZipReader(source, codec, entries, nameLen, cdAt, cdSize + 22);
  }

  /** 中央目录里的先后。 */
  entries(): readonly ZipEntryInfo[] { return [...this._entries.values()]; }
  has(path: string): boolean { return this._entries.has(path); }
  info(path: string): ZipEntryInfo {
    const e = this._entries.get(path);
    if (!e) throw new Error(`zip: no entry ${path}`);
    return e;
  }

  /**
   * 库里用（ZipWriter.copy 也用；不算对外的口子）：这个条目压过的那一段的 [from, from + length)（相对数据开头）。
   * 第一次碰这个条目时连本地头一起读。不记读了多少（调的人记）。
   */
  async _compressed(path: string, from: number, length: number): Promise<Uint8Array> {
    const e = this.info(path);
    const known = this._dataAt.get(path);
    if (known !== undefined) return length ? readSpan(this.source, path, known + from, length) : new Uint8Array(0);
    // 本地头 + 要的那一段一次读：头多长先按中央目录的名字长、没有 extra 猜
    const guess = 30 + this._nameLen.get(path)!;
    const head = await readSpan(this.source, path, e.headerAt, guess + from + length);
    const hv = new DataView(head.buffer, head.byteOffset, head.byteLength);
    if (hv.getUint32(0, true) !== 0x04034b50) throw new Error(`zip: bad local header for ${path}`);
    const dataAt = e.headerAt + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
    if (dataAt + e.compressedSize > this._cdAt) throw new Error(`zip: ${path} runs past the central directory`);
    this._dataAt.set(path, dataAt);
    if (dataAt === e.headerAt + guess) return head.slice(guess + from);
    return length ? readSpan(this.source, path, dataAt + from, length) : new Uint8Array(0);
  }

  /** 整个条目解开，核 CRC。同一个条目同时被要两次只读一次（后来的拿一份拷贝）。 */
  read(path: string): Promise<Uint8Array> {
    const going = this._inflight.get(path);
    if (going) return going.then((d) => d.slice());
    const p = this._readWhole(path).finally(() => this._inflight.delete(path));
    this._inflight.set(path, p);
    return p;
  }
  private async _readWhole(path: string): Promise<Uint8Array> {
    const e = this.info(path);
    const src = await this._compressed(path, 0, e.compressedSize);
    this.stats.compressedRead += e.compressedSize;
    const data = e.method === 0 ? src : await this._codec.inflateRaw(src, e.size);
    this.stats.inflated += data.length;
    if (data.length !== e.size) throw new Error(`zip: ${path} is ${data.length} bytes, the directory says ${e.size}`);
    if (crc32(data) !== e.crc32) throw new Error(`zip: ${path} CRC mismatch (the file is damaged)`);
    return data;
  }

  /** 开头至少 n 个字节（n ≥ 整个条目 = read，核 CRC；不然解到够了就停，不核 CRC——没解完核不了）。 */
  readPrefix(path: string, n: number): Promise<Uint8Array> {
    const e = this.info(path);
    const want = Math.min(n, e.size);
    if (want === e.size) return this.read(path);
    const key = `${path}\u0000${want}`;
    const going = this._inflight.get(key);
    if (going) return going.then((d) => d.slice());
    const p = this._readPrefix(path, want).finally(() => this._inflight.delete(key));
    this._inflight.set(key, p);
    return p;
  }
  private async _readPrefix(path: string, want: number): Promise<Uint8Array> {
    const e = this.info(path);
    if (e.method === 0) {
      const d = await this._compressed(path, 0, want);
      this.stats.compressedRead += want; this.stats.inflated += want;
      return d;
    }
    let k = Math.min(e.compressedSize, Math.max(PREFIX_MIN, Math.ceil(want / 4)));
    let buf = await this._compressed(path, 0, k);
    for (;;) {
      const out = await this._codec.inflateRawPartial(buf);
      if (out.length >= want || k >= e.compressedSize) {
        this.stats.compressedRead += k; this.stats.inflated += out.length;
        if (out.length < want) throw new Error(`zip: ${path} ends after ${out.length} bytes, the directory says ${e.size}`);
        return out.slice(0, want);
      }
      const next = Math.min(e.compressedSize, k * 2);
      buf = concat(buf, await this._compressed(path, k, next - k));
      k = next;
    }
  }
}

/** 从本地头读到的一个条目：目录里那几样（照本地头写的）+ 数据从哪开始、下一个本地头从哪开始。 */
export interface ZipLocalEntry extends ZipEntryInfo {
  readonly dataAt: number;
  readonly next: number;
}

/** 从本地头一个一个往后走（文件头注释「从本地头走」）。不碰中央目录。 */
export class ZipWalker {
  readonly source: ByteSource;
  readonly stats: ZipReadStats = { directoryBytes: 0, compressedRead: 0, inflated: 0, rawCopied: 0 };
  private readonly _codec: ZipCodec;
  /** 每个条目（按本地头的位置）已经读到手的压过的字节，从数据开头起。 */
  private readonly _have = new Map<number, Uint8Array>();
  constructor(source: ByteSource, codec: ZipCodec) { this.source = source; this._codec = codec; }

  /**
   * at 处的本地头。顺手把数据的开头多读 lead 个字节（少一次来回）。
   * 不是本地头、用了数据描述符或加密、压法不认识、名字不是 UTF-8、数据越过文件末尾 = null。来源读不出来照样抛（SourceReadError）。
   */
  async entryAt(at: number, lead = PREFIX_MIN): Promise<ZipLocalEntry | null> {
    const size = this.source.size;
    if (!Number.isInteger(at) || at < 0 || at + 30 > size) return null;
    let b = await readSpan(this.source, "(local header)", at, Math.min(size - at, 30 + 64 + Math.max(0, lead)));
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (v.getUint32(0, true) !== 0x04034b50) return null;
    const flags = v.getUint16(6, true), method = v.getUint16(8, true), crc = v.getUint32(14, true);
    const csize = v.getUint32(18, true), usize = v.getUint32(22, true), nl = v.getUint16(26, true), xl = v.getUint16(28, true);
    if (flags & 0x0009 || (method !== 0 && method !== 8) || (method === 0 && csize !== usize)) return null;
    const dataAt = at + 30 + nl + xl;
    if (dataAt + csize > size) return null;
    if (b.length < 30 + nl) b = concat(b, await readSpan(this.source, "(local header)", at + b.length, 30 + nl - b.length));
    let path: string;
    try { path = new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(30, 30 + nl)); } catch { return null; }
    this.stats.directoryBytes += 30 + nl + xl;
    const from = 30 + nl + xl;
    if (b.length > from) {
      const lead0 = b.slice(from, Math.min(b.length, from + csize));
      this._have.set(at, lead0);
      this.stats.compressedRead += lead0.length;
    }
    return { path, method: method as 0 | 8, crc32: crc, size: usize, compressedSize: csize, headerAt: at, dataAt, next: dataAt + csize };
  }

  /** 这个条目压过的前 k 个字节：读过的不再读，只补读后面那一段。 */
  private async _upTo(e: ZipLocalEntry, k: number): Promise<Uint8Array> {
    let have = this._have.get(e.headerAt) ?? new Uint8Array(0);
    if (have.length < k) {
      const more = await readSpan(this.source, e.path, e.dataAt + have.length, k - have.length);
      this.stats.compressedRead += more.length;
      have = concat(have, more);
      this._have.set(e.headerAt, have);
    }
    return have.length > k ? have.subarray(0, k) : have;
  }

  /** 整个条目解开，核大小和 CRC。 */
  async read(e: ZipLocalEntry): Promise<Uint8Array> {
    const src = await this._upTo(e, e.compressedSize);
    const data = e.method === 0 ? src.slice() : await this._codec.inflateRaw(src, e.size);
    this.stats.inflated += data.length;
    this._have.delete(e.headerAt);
    if (data.length !== e.size) throw new Error(`zip: ${e.path} is ${data.length} bytes, the local header says ${e.size}`);
    if (crc32(data) !== e.crc32) throw new Error(`zip: ${e.path} CRC mismatch (the file is damaged)`);
    return data;
  }

  /** 开头至少 n 个字节（n ≥ 整个条目 = read，核 CRC；不然解到够了就停，不核 CRC）。压过的一段不够就翻倍补读。 */
  async readPrefix(e: ZipLocalEntry, n: number): Promise<Uint8Array> {
    const want = Math.min(n, e.size);
    if (want === e.size) return this.read(e);
    if (e.method === 0) { const d = (await this._upTo(e, want)).slice(0, want); this.stats.inflated += d.length; return d; }
    let k = Math.min(e.compressedSize, Math.max(PREFIX_MIN, Math.ceil(want / 4), this._have.get(e.headerAt)?.length ?? 0));
    for (;;) {
      const out = await this._codec.inflateRawPartial(await this._upTo(e, k));
      if (out.length >= want) { this.stats.inflated += out.length; return out.slice(0, want); }
      if (k >= e.compressedSize) throw new Error(`zip: ${e.path} ends after ${out.length} bytes, the local header says ${e.size}`);
      k = Math.min(e.compressedSize, k * 2);
    }
  }
}

function localHeader(name: Uint8Array, method: 0 | 8, crc: number, csize: number, usize: number): Uint8Array {
  const local = new Uint8Array(30 + name.length), lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, FLAG_UTF8, true); lv.setUint16(8, method, true);
  lv.setUint16(10, DOS_TIME, true); lv.setUint16(12, DOS_DATE, true); lv.setUint32(14, crc, true);
  lv.setUint32(18, csize, true); lv.setUint32(22, usize, true); lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true);
  local.set(name, 30);
  return local;
}
function centralHeader(name: Uint8Array, e: ZipEntryInfo): Uint8Array {
  const cen = new Uint8Array(46 + name.length), cv = new DataView(cen.buffer);
  cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, FLAG_UTF8, true); cv.setUint16(10, e.method, true);
  cv.setUint16(12, DOS_TIME, true); cv.setUint16(14, DOS_DATE, true); cv.setUint32(16, e.crc32, true);
  cv.setUint32(20, e.compressedSize, true); cv.setUint32(24, e.size, true); cv.setUint16(28, name.length, true);
  cv.setUint32(42, e.headerAt, true);
  cen.set(name, 46);
  return cen;
}

/** 一段一段写 zip。条目的先后照调的先后；同一个路径两次 = 抛。 */
export class ZipWriter {
  private readonly _sink: ByteSink;
  private readonly _codec: ZipCodec;
  private readonly _chunk: number;
  private readonly _entries: ZipEntryInfo[] = [];
  private readonly _names: Uint8Array[] = [];
  private readonly _seen = new Set<string>();
  private _offset = 0;
  private _finished = false;
  private _busy = false;
  private readonly _enc = new TextEncoder();

  /** chunk = 抄压过的字节时每段多大（默认 1 MiB）。 */
  constructor(sink: ByteSink, codec: ZipCodec, opts?: { readonly chunk?: number }) {
    this._sink = sink;
    this._codec = codec;
    const c = opts?.chunk ?? 1 << 20;
    if (!Number.isInteger(c) || c < 1) throw new Error(`zip: chunk ${c} is not a positive integer`);
    this._chunk = c;
  }

  private _begin(path: string): Uint8Array {
    if (this._finished) throw new Error("zip: the writer is finished");
    if (this._busy) throw new Error("zip: one entry at a time (await the previous add / copy)");
    if (this._seen.has(path)) throw new Error(`zip: duplicate path ${path}`);
    if (this._entries.length >= 0xffff - 1) throw new Error("zip: too many entries for a non-zip64 archive");
    return this._enc.encode(path);
  }
  private async _write(b: Uint8Array): Promise<void> {
    await this._sink.write(b);
    this._offset += b.length;
  }
  private _done(path: string, name: Uint8Array, e: ZipEntryInfo): ZipEntryInfo {
    if (this._offset >= 0xffffffff) throw new Error("zip: archive too large for non-zip64");
    this._seen.add(path); this._entries.push(e); this._names.push(name);
    return e;
  }

  /** 压好写一段（store = 不压）。crc 给了就不再算。 */
  async add(path: string, data: Uint8Array, store: boolean, crc?: number): Promise<ZipEntryInfo> {
    const name = this._begin(path);
    this._busy = true;
    try {
      const c = crc ?? crc32(data);
      const compressed = store ? data : await this._codec.deflateRaw(data);
      if (compressed.length >= 0xffffffff || data.length >= 0xffffffff) throw new Error(`zip: ${path} too large for a non-zip64 archive`);
      const e: ZipEntryInfo = { path, method: store ? 0 : 8, crc32: c, size: data.length, compressedSize: compressed.length, headerAt: this._offset };
      await this._write(localHeader(name, e.method, e.crc32, e.compressedSize, e.size));
      await this._write(compressed);
      return this._done(path, name, e);
    } finally { this._busy = false; }
  }

  /** 从另一份 zip 原样抄一个条目压过的那一段，一段一段，不解开、不核 CRC（as = 换个路径）。 */
  async copy(from: ZipReader, path: string, as?: string): Promise<ZipEntryInfo> {
    const src = from.info(path);
    const out = as ?? path;
    const name = this._begin(out);
    this._busy = true;
    try {
      const e: ZipEntryInfo = { path: out, method: src.method, crc32: src.crc32, size: src.size, compressedSize: src.compressedSize, headerAt: this._offset };
      await this._write(localHeader(name, e.method, e.crc32, e.compressedSize, e.size));
      for (let at = 0; at < src.compressedSize; at += this._chunk) {
        const len = Math.min(this._chunk, src.compressedSize - at);
        await this._write(await from._compressed(path, at, len));
        from.stats.rawCopied += len;
      }
      return this._done(out, name, e);
    } finally { this._busy = false; }
  }

  /** 写中央目录和目录的结尾。之后不能再写。 */
  async finish(): Promise<{ readonly entries: readonly ZipEntryInfo[]; readonly size: number }> {
    if (this._finished) throw new Error("zip: the writer is finished");
    if (this._busy) throw new Error("zip: one entry at a time (await the previous add / copy)");
    this._finished = true;
    const cdAt = this._offset;
    let cdSize = 0;
    for (let i = 0; i < this._entries.length; i++) {
      const c = centralHeader(this._names[i], this._entries[i]);
      await this._write(c);
      cdSize += c.length;
    }
    const end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, this._entries.length, true); ev.setUint16(10, this._entries.length, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, cdAt, true);
    await this._write(end);
    return { entries: this._entries.slice(), size: this._offset };
  }
}
