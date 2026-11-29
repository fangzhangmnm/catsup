// test/binary-layout/zip64-kit.ts —— zip64 测试用的工具（不是测试；施工单第三十七节）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of 2026-11-18（foundation-1，第三十七节；稀疏文件和造大包的挪去一次性的验收脚本，不进仓）
// · inspect：照 APPNOTE 自己写的拆包器，不用 src/utilities/binary-layout/zip.ts 的代码：老的结尾记录、zip64 的定位和结尾记录、中央目录每一项（原样的 32 位字段 + extra 块 + 照规范解出来的值）、
//   每个本地头。拿它对「写出来的形状是不是我们说的那样」。
// · expectShape：给定写的时候的条目和门槛，每一份记录该长什么样（哪几项写满、扩展里带哪几个、解开要哪一版、有没有 zip64 的结尾），和 inspect 的对。
import type { ByteSource, ZipEntryInfo } from "../../src/utilities/binary-layout/index.ts";

const F16 = 0xffff, F32 = 0xffffffff;
const dv = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);
function n64(v: DataView, at: number): number {
  const x = v.getBigUint64(at, true);
  if (x > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`inspect: ${x} past 2^53 − 1`);
  return Number(x);
}

// ───────────── 照规范的拆包器 ─────────────

export interface ExtraBlock { id: number; data: Uint8Array }
export interface CentralRec {
  /** 这一项在文件里的位置。 */
  at: number;
  name: string; made: number; needed: number; flags: number; method: number; crc: number;
  c32: number; u32: number; lo32: number; nl: number; xl: number; cl: number;
  extras: ExtraBlock[];
  /** 照规范解出来的：写满 = 从 0x0001 里按 解开的大小、压过的大小、本地头的位置 的先后取。 */
  size: number; compressedSize: number; headerAt: number;
}
export interface LocalRec {
  at: number; version: number; flags: number; method: number; crc: number; c32: number; u32: number; nl: number; xl: number;
  extras: ExtraBlock[]; size: number; compressedSize: number; dataAt: number;
}
export interface Inspected {
  size: number;
  eocd: { at: number; diskEntries: number; entries: number; cdSize: number; cdAt: number };
  z64: { at: number; recordSize: number; made: number; needed: number; disk: number; cdDisk: number; diskEntries: number; entries: number; cdSize: number; cdAt: number } | null;
  locator: { at: number; disk: number; z64At: number; disks: number } | null;
  central: CentralRec[];
  locals: LocalRec[];
}

function extrasOf(b: Uint8Array, from: number, to: number): ExtraBlock[] {
  const v = dv(b), out: ExtraBlock[] = [];
  for (let p = from; p < to;) {
    if (p + 4 > to) throw new Error("inspect: extra area ends inside a block header");
    const id = v.getUint16(p, true), len = v.getUint16(p + 2, true);
    if (p + 4 + len > to) throw new Error("inspect: extra block runs past the area");
    out.push({ id, data: b.slice(p + 4, p + 4 + len) });
    p += 4 + len;
  }
  return out;
}
/** 照规范：maxed 里是 true 的那几项依次从 0x0001 里取 8 字节。 */
function fromZip64(extras: ExtraBlock[], maxed: boolean[]): number[] {
  const z = extras.find((x) => x.id === 1);
  const out: number[] = [];
  let q = 0;
  for (const m of maxed) {
    if (!m) { out.push(-1); continue; }
    if (!z || q + 8 > z.data.length) throw new Error("inspect: maxed field without a value in the zip64 extra");
    out.push(n64(dv(z.data), q)); q += 8;
  }
  return out;
}

/** 拆一份包（我们写的形状：没有注释）。 */
export async function inspect(src: ByteSource): Promise<Inspected> {
  const size = src.size;
  const e = dv(await src.read(size - 22, 22));
  if (e.getUint32(0, true) !== 0x06054b50) throw new Error("inspect: no end record");
  const eocd = { at: size - 22, diskEntries: e.getUint16(8, true), entries: e.getUint16(10, true), cdSize: e.getUint32(12, true), cdAt: e.getUint32(16, true) };
  let locator: Inspected["locator"] = null, z64: Inspected["z64"] = null;
  if (size >= 22 + 20 + 56) {
    const l = dv(await src.read(size - 42, 20));
    if (l.getUint32(0, true) === 0x07064b50) {
      locator = { at: size - 42, disk: l.getUint32(4, true), z64At: n64(l, 8), disks: l.getUint32(16, true) };
      const z = dv(await src.read(locator.z64At, 56));
      if (z.getUint32(0, true) !== 0x06064b50) throw new Error("inspect: locator does not point at a zip64 end record");
      z64 = {
        at: locator.z64At, recordSize: n64(z, 4), made: z.getUint16(12, true), needed: z.getUint16(14, true), disk: z.getUint32(16, true), cdDisk: z.getUint32(20, true),
        diskEntries: n64(z, 24), entries: n64(z, 32), cdSize: n64(z, 40), cdAt: n64(z, 48),
      };
    }
  }
  const n = eocd.entries === F16 && z64 ? z64.entries : eocd.entries;
  const cdSize = eocd.cdSize === F32 && z64 ? z64.cdSize : eocd.cdSize;
  const cdAt = eocd.cdAt === F32 && z64 ? z64.cdAt : eocd.cdAt;
  const cd = await src.read(cdAt, cdSize), c = dv(cd), dec = new TextDecoder();
  const central: CentralRec[] = [];
  let p = 0;
  for (let i = 0; i < n; i++) {
    if (c.getUint32(p, true) !== 0x02014b50) throw new Error(`inspect: bad central header ${i}`);
    const nl = c.getUint16(p + 28, true), xl = c.getUint16(p + 30, true), cl = c.getUint16(p + 32, true);
    const c32 = c.getUint32(p + 20, true), u32 = c.getUint32(p + 24, true), lo32 = c.getUint32(p + 42, true);
    const extras = extrasOf(cd, p + 46 + nl, p + 46 + nl + xl);
    const [u, cs, lo] = fromZip64(extras, [u32 === F32, c32 === F32, lo32 === F32]);
    central.push({
      at: cdAt + p, name: dec.decode(cd.subarray(p + 46, p + 46 + nl)), made: c.getUint16(p + 4, true), needed: c.getUint16(p + 6, true), flags: c.getUint16(p + 8, true),
      method: c.getUint16(p + 10, true), crc: c.getUint32(p + 16, true), c32, u32, lo32, nl, xl, cl, extras,
      size: u32 === F32 ? u : u32, compressedSize: c32 === F32 ? cs : c32, headerAt: lo32 === F32 ? lo : lo32,
    });
    p += 46 + nl + xl + cl;
  }
  const locals: LocalRec[] = [];
  for (const r of central) {
    const h = await src.read(r.headerAt, 30), hv = dv(h);
    if (hv.getUint32(0, true) !== 0x04034b50) throw new Error(`inspect: no local header at ${r.headerAt}`);
    const nl = hv.getUint16(26, true), xl = hv.getUint16(28, true);
    const rest = await src.read(r.headerAt + 30, nl + xl);
    const extras = extrasOf(rest, nl, nl + xl);
    const c32 = hv.getUint32(18, true), u32 = hv.getUint32(22, true);
    const [u, cs] = fromZip64(extras, [u32 === F32, c32 === F32]);
    locals.push({
      at: r.headerAt, version: hv.getUint16(4, true), flags: hv.getUint16(6, true), method: hv.getUint16(8, true), crc: hv.getUint32(14, true), c32, u32, nl, xl, extras,
      size: u32 === F32 ? u : u32, compressedSize: c32 === F32 ? cs : c32, dataAt: r.headerAt + 30 + nl + xl,
    });
  }
  return { size, eocd, z64, locator, central, locals };
}

// ───────────── 该长什么样 ─────────────

export interface Limits { readonly entries: number; readonly size: number; readonly offset: number }
export const REAL: Limits = { entries: F16, size: F32, offset: F32 };

/** 给定写的时候的条目和门槛，每一份记录该长什么样；对不上 = 抛，说哪里。交回用了 zip64 的有几处（给测试报数）。 */
export function expectShape(z: Inspected, entries: readonly ZipEntryInfo[], L: Limits): { localsBig: number; centralsBig: number; end64: boolean } {
  const fail = (m: string): never => { throw new Error(`shape: ${m}`); };
  if (z.central.length !== entries.length) fail(`${z.central.length} central records, ${entries.length} entries`);
  let localsBig = 0, centralsBig = 0;
  let cdEnd = 0;
  entries.forEach((e, i) => {
    const r = z.central[i], l = z.locals[i];
    if (r.name !== e.path) fail(`central ${i} is ${r.name}, wrote ${e.path}`);
    if (r.size !== e.size || r.compressedSize !== e.compressedSize || r.headerAt !== e.headerAt) fail(`central ${e.path}: ${r.size}/${r.compressedSize}/${r.headerAt} ≠ ${e.size}/${e.compressedSize}/${e.headerAt}`);
    if (r.crc !== e.crc32 || r.method !== e.method || r.flags !== 0x0800) fail(`central ${e.path}: crc / method / flags`);
    const mu = e.size >= L.size, mc = e.compressedSize >= L.size, mo = e.headerAt >= L.offset, k = +mu + +mc + +mo;
    if ((r.u32 === F32) !== mu || (r.c32 === F32) !== mc || (r.lo32 === F32) !== mo) fail(`central ${e.path}: maxed fields ${[r.u32 === F32, r.c32 === F32, r.lo32 === F32]} ≠ ${[mu, mc, mo]}`);
    if (!mu && r.u32 !== e.size) fail(`central ${e.path}: size field`);
    if (!mc && r.c32 !== e.compressedSize) fail(`central ${e.path}: compressed size field`);
    if (!mo && r.lo32 !== e.headerAt) fail(`central ${e.path}: offset field`);
    if (k) {
      if (r.extras.length !== 1 || r.extras[0].id !== 1 || r.extras[0].data.length !== 8 * k) fail(`central ${e.path}: extras ${JSON.stringify(r.extras.map((x) => [x.id, x.data.length]))}, want one 0x0001 of ${8 * k}`);
    } else if (r.xl !== 0) fail(`central ${e.path}: extra field on a record that fits`);
    if (r.made !== 20 || r.needed !== (k ? 45 : 20) || r.cl !== 0) fail(`central ${e.path}: made ${r.made} needed ${r.needed} comment ${r.cl}`);
    if (k) centralsBig++;
    // 本地头
    const big = mu || mc;
    if (l.size !== e.size || l.compressedSize !== e.compressedSize) fail(`local ${e.path}: sizes ${l.size}/${l.compressedSize}`);
    if (big) {
      if (l.u32 !== F32 || l.c32 !== F32) fail(`local ${e.path}: both sizes must be maxed`);
      if (l.extras.length !== 1 || l.extras[0].id !== 1 || l.extras[0].data.length !== 16) fail(`local ${e.path}: want one 0x0001 of 16`);
      localsBig++;
    } else if (l.xl !== 0 || l.u32 !== e.size || l.c32 !== e.compressedSize) fail(`local ${e.path}: a local header that fits has extra / wrong sizes`);
    if (l.version !== (big ? 45 : 20) || l.flags !== 0x0800 || l.crc !== e.crc32 || l.method !== e.method) fail(`local ${e.path}: version ${l.version} / flags / crc / method`);
    if (l.nl !== new TextEncoder().encode(e.path).length) fail(`local ${e.path}: name length`);
    cdEnd = Math.max(cdEnd, l.dataAt + e.compressedSize);
  });
  // 结尾
  const n = entries.length;
  const cdAt = z.eocd.cdAt === F32 ? z.z64?.cdAt ?? -1 : z.eocd.cdAt;
  const cdSize = z.eocd.cdSize === F32 ? z.z64?.cdSize ?? -1 : z.eocd.cdSize;
  if (cdAt !== cdEnd) fail(`central directory at ${cdAt}, the last entry ends at ${cdEnd}`);
  const bn = n >= L.entries, bs = cdSize >= L.offset, ba = cdAt >= L.offset, end64 = bn || bs || ba;
  if ((z.eocd.entries === F16) !== bn || (z.eocd.diskEntries === F16) !== bn) fail(`end record count maxed ${z.eocd.entries === F16}, want ${bn}`);
  if ((z.eocd.cdSize === F32) !== bs) fail(`end record cd size maxed ${z.eocd.cdSize === F32}, want ${bs}`);
  if ((z.eocd.cdAt === F32) !== ba) fail(`end record cd offset maxed ${z.eocd.cdAt === F32}, want ${ba}`);
  if (!bn && z.eocd.entries !== n) fail("end record count");
  if (end64) {
    const y = z.z64, L4 = z.locator;
    if (!y || !L4) return fail("no zip64 end records");
    if (y.recordSize !== 44 || y.made !== 45 || y.needed !== 45 || y.disk !== 0 || y.cdDisk !== 0) fail("zip64 end record header");
    if (y.entries !== n || y.diskEntries !== n || y.cdSize !== cdSize || y.cdAt !== cdAt) fail("zip64 end record values");
    if (y.at !== cdAt + cdSize || L4.at !== y.at + 56 || z.eocd.at !== L4.at + 20 || L4.z64At !== y.at || L4.disk !== 0 || L4.disks !== 1) fail("zip64 record positions");
  } else {
    if (z.z64 || z.locator) fail("zip64 end records on an archive that fits");
    if (z.eocd.at !== cdAt + cdSize) fail("end record not right after the central directory");
  }
  if (z.size !== z.eocd.at + 22) fail("bytes after the end record");
  return { localsBig, centralsBig, end64 };
}
