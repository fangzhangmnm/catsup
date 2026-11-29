// src/utilities/binary-layout/crc32.ts —— zip 用的 CRC-32（管字节的那一层，第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 写 zip 时每个条目要它，读的时候拿它核。十几行查表，测试里和 node 的 zlib.crc32 对拍。
// 解压、压缩不在这一层写：由调用的人递进来（zip.ts ZipCodec；施工单第十九节第 4 条）。
// 本文件不 import 任何东西。

let TABLE: Uint32Array | null = null;

export function crc32(data: Uint8Array): number {
  if (!TABLE) {
    TABLE = new Uint32Array(256);
    for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; TABLE[i] = c >>> 0; }
  }
  const t = TABLE;
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = t[(c ^ data[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
