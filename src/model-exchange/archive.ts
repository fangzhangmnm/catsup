// src/model-exchange/archive.ts —— 读别的软件写的 zip。模型进出工单第 3 刀。created 2026-12-29 by Claude Code。
// 字节库的 ZipReader 只认三维自己写得出来的那种形状，是故意的；外面来的 zip 有注释、有扩展区、大小写在数据后面，照中央目录读就都不碍事。
import { type ZipCodec, crc32 } from "../utilities/binary-layout/index.ts";
import { ExchangeError } from "./scene.ts";

const damaged = (why: string): ExchangeError => new ExchangeError("damagedFile", `zip: ${why}`);

export function looksLikeZip(b: Uint8Array): boolean { return b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5); }

/** 名字 → 要的时候才解开。名字里的反斜杠当斜杠，开头的斜杠去掉。 */
export function openArchive(b: Uint8Array, codec: ZipCodec): ReadonlyMap<string, () => Promise<Uint8Array>> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw damaged("no end of central directory");
  const out = new Map<string, () => Promise<Uint8Array>>(), long = (o: number): number => { if (o + 8 > b.length) throw damaged("a zip64 number runs past the end"); return Number(v.getBigUint64(o, true)); };
  let count = v.getUint16(end + 10, true), at = v.getUint32(end + 16, true);
  if ((count === 0xffff || at === 0xffffffff) && end >= 20 && v.getUint32(end - 20, true) === 0x07064b50) {   // zip64：有的软件不管多小都这么写
    const far = long(end - 12);
    if (far + 56 > b.length || v.getUint32(far, true) !== 0x06064b50) throw damaged("the zip64 end of central directory");
    count = long(far + 32); at = long(far + 48);
  }
  for (let i = 0; i < count; i++) {
    if (at + 46 > b.length || v.getUint32(at, true) !== 0x02014b50) throw damaged(`entry ${i} of the central directory`);
    const flags = v.getUint16(at + 8, true), method = v.getUint16(at + 10, true), crc = v.getUint32(at + 16, true);
    let packed = v.getUint32(at + 20, true), size = v.getUint32(at + 24, true), local = v.getUint32(at + 42, true);
    const nameLength = v.getUint16(at + 28, true), extra = at + 46 + nameLength, extraEnd = extra + v.getUint16(at + 30, true), name = new TextDecoder().decode(b.subarray(at + 46, at + 46 + nameLength)).replace(/\\/g, "/").replace(/^\/+/, "");
    for (let x = extra; x + 4 <= extraEnd; x += 4 + v.getUint16(x + 2, true)) if (v.getUint16(x, true) === 1) {   // 装不下的那几个数照先后放在扩展区里
      let o = x + 4;
      if (size === 0xffffffff) { size = long(o); o += 8; }
      if (packed === 0xffffffff) { packed = long(o); o += 8; }
      if (local === 0xffffffff) local = long(o);
    }
    at = extraEnd + v.getUint16(at + 32, true);
    if (name.endsWith("/")) continue;
    const header = local, length = packed, full = size;
    out.set(name, async () => {
      if (flags & 1) throw new ExchangeError("unsupportedFile", "zip: encrypted");
      if (method !== 0 && method !== 8) throw new ExchangeError("unsupportedFile", `zip: compression method ${method}`);
      if (header + 30 > b.length || v.getUint32(header, true) !== 0x04034b50) throw damaged(`local header of ${name}`);
      const from = header + 30 + v.getUint16(header + 26, true) + v.getUint16(header + 28, true), raw = b.subarray(from, from + length);
      if (raw.length !== length) throw damaged(`${name} is cut short`);
      let data: Uint8Array;
      try { data = method === 0 ? raw.slice() : await codec.inflateRaw(raw, full); } catch (e) { throw damaged(`${name} does not inflate (${String(e)})`); }
      if (data.length !== full || crc32(data) !== crc) throw damaged(`${name} does not match its checksum`);
      return data;
    });
  }
  return out;
}
