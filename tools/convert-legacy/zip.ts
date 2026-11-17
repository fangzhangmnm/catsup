// tools/convert-legacy/zip.ts —— 只给转换工具用的 zip 读写（契约稿 1.1：zip 只负责把文件包在一起；画和图片存着不压，表、包、JSON 用 deflate 压一次）。
// 写出来的字节只由内容决定：时间一律写 1980-01-01 00:00（zip 能表示的最早时刻，和时区无关），不写额外字段，名字按 UTF-8 标记。没有 zip64（单个文件和整包都小于 4 GB）。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单）
// 仓里不装 node 的类型包：照 node-zip-codec.ts 的办法动态 import，只写用到的那几样（第二段乙后一半：测试要拿它当对照，类型检查跟进来了）
interface Zlib {
  deflateRawSync(d: Uint8Array, o: { level: number }): Uint8Array;
  inflateRawSync(d: Uint8Array): Uint8Array;
  crc32(d: Uint8Array): number;
}
const zlib = ((await import("node:zlib" as string)) as { default?: Zlib } & Zlib);

export interface ZipEntry { readonly path: string; readonly data: Uint8Array; /** true = 存着不压（自己带压缩的：图片、ora）。 */ readonly store: boolean }
export interface ZipRead { readonly data: Uint8Array; readonly method: 0 | 8; readonly compressedSize: number }

const DOS_TIME = 0, DOS_DATE = (0 << 9) | (1 << 5) | 1;   // 1980-01-01 00:00:00
const FLAG_UTF8 = 0x0800;
const DEFLATE_LEVEL = 9;

export function writeZip(entries: readonly ZipEntry[]): Uint8Array {
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.path)) throw new Error(`zip: duplicate path ${e.path}`);
    seen.add(e.path);
    const name = new TextEncoder().encode(e.path);
    const body = e.store ? e.data : new Uint8Array(zlib.deflateRawSync(e.data, { level: DEFLATE_LEVEL }));
    const crc = zlib.crc32(e.data) >>> 0, method = e.store ? 0 : 8;
    if (body.length >= 0xffffffff || e.data.length >= 0xffffffff) throw new Error(`zip: ${e.path} too large for a non-zip64 archive`);
    const local = new Uint8Array(30 + name.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, FLAG_UTF8, true); lv.setUint16(8, method, true);
    lv.setUint16(10, DOS_TIME, true); lv.setUint16(12, DOS_DATE, true); lv.setUint32(14, crc, true);
    lv.setUint32(18, body.length, true); lv.setUint32(22, e.data.length, true); lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true);
    local.set(name, 30);
    const cen = new Uint8Array(46 + name.length), cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, FLAG_UTF8, true); cv.setUint16(10, method, true);
    cv.setUint16(12, DOS_TIME, true); cv.setUint16(14, DOS_DATE, true); cv.setUint32(16, crc, true);
    cv.setUint32(20, body.length, true); cv.setUint32(24, e.data.length, true); cv.setUint16(28, name.length, true);
    // 30 extra、32 comment、34 disk、36 internal、38 external 都是 0
    cv.setUint32(42, offset, true);
    cen.set(name, 46);
    parts.push(local, body); central.push(cen);
    offset += local.length + body.length;
  }
  if (entries.length >= 0xffff) throw new Error("zip: too many entries for a non-zip64 archive");
  const cdSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cdSize + 22);
  let at = 0;
  for (const p of [...parts, ...central, end]) { out.set(p, at); at += p.length; }
  return out;
}

/** 读回：只认上面那种写法能写出来的形状（没有注释、没有 zip64、没有加密）；每个文件核 CRC。键的先后 = 中央目录里的先后。 */
export function readZip(bytes: Uint8Array): Map<string, ZipRead> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endAt = bytes.length - 22;
  if (endAt < 0 || dv.getUint32(endAt, true) !== 0x06054b50) throw new Error("zip: no end-of-central-directory record at the end (comments are not supported)");
  const n = dv.getUint16(endAt + 10, true), cdSize = dv.getUint32(endAt + 12, true), cdAt = dv.getUint32(endAt + 16, true);
  if (cdAt + cdSize !== endAt) throw new Error("zip: central directory is not right before the end record");
  const out = new Map<string, ZipRead>();
  let p = cdAt;
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error(`zip: bad central header ${i}`);
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true);
    const csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    if (flags & 1) throw new Error("zip: encrypted entries are not supported");
    if (method !== 0 && method !== 8) throw new Error(`zip: method ${method} not supported`);
    const name = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(p + 46, p + 46 + nl));
    if (dv.getUint32(lo, true) !== 0x04034b50) throw new Error(`zip: bad local header for ${name}`);
    const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
    const raw = bytes.subarray(start, start + csize);
    const data = method === 0 ? raw.slice() : new Uint8Array(zlib.inflateRawSync(raw));
    if (data.length !== usize) throw new Error(`zip: ${name} size ${data.length} ≠ ${usize}`);
    if ((zlib.crc32(data) >>> 0) !== crc) throw new Error(`zip: ${name} CRC mismatch`);
    if (out.has(name)) throw new Error(`zip: duplicate path ${name}`);
    out.set(name, { data, method: method as 0 | 8, compressedSize: csize });
    p += 46 + nl + xl + cl;
  }
  return out;
}
