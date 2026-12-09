// src/app/zip-codec.ts —— 产品里递给字节库的压缩和解压：平台自带的 CompressionStream / DecompressionStream（raw deflate）。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 132 件）。字节库（src/utilities/binary-layout）不自己压，由调的人递进来（ZipCodec）；
//   测试里递的是 node 的 zlib（test/node-zip-codec.ts），产品里递这一份。浏览器和 node 都有这两个流，不带第三方代码。
import type { ZipCodec } from "../systems/document-lifecycle/document-file.ts";   // 字节库的类型经接文件库的那个模块转手（字节库只有文件库直接 import）

type Format = "deflate-raw";
interface Streams {
  CompressionStream: new (f: Format) => { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> };
  DecompressionStream: new (f: Format) => { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> };
}
const S = globalThis as unknown as Streams;

function join(chunks: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
/** 喂一份进去、把出来的全读完。tolerant = 流中途报错（数据没完）不算错，交回到那时为止解出来的。 */
async function through(t: { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> }, data: Uint8Array, tolerant: boolean): Promise<Uint8Array> {
  const w = t.writable.getWriter();
  const fed = w.write(data).then(() => w.close());
  fed.catch(() => {});   // 写的那一头的错在读的那一头报
  const chunks: Uint8Array[] = [], r = t.readable.getReader();
  try { for (;;) { const { done, value } = await r.read(); if (done) break; chunks.push(value); } }
  catch (e) { if (!tolerant) throw e; }
  if (!tolerant) await fed;
  return join(chunks);
}

export const streamZipCodec: ZipCodec = {
  deflateRaw: (data) => through(new S.CompressionStream("deflate-raw"), data, false),
  inflateRaw: (src) => through(new S.DecompressionStream("deflate-raw"), src, false),
  inflateRawPartial: (src) => through(new S.DecompressionStream("deflate-raw"), src, true),
};
