// lib/asset-pack/pack-io.ts —— 存储的下层：很窄的口，按路径取、列、写字节（定义第三稿第七节第 1 条）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，筑基第一刀）
// 不懂 asset、不懂 JSON、不懂浏览器。现在只接 zip（定义第二节第 9 条：以后可以是裸的文件夹、按 GUID 取的服务器，换这一层就行）。
// 写的时候：没动过的条目原样抄压过的字节（不解开），动过的才重新写。
import { ZipReader, ZipWriter, type ByteSink, type ByteSource, type ZipCodec } from "../binary-layout/index.ts";

/** 读一份包：列出全部路径，按路径取字节。 */
export interface PackReader {
  paths(): readonly string[];
  read(path: string): Promise<Uint8Array>;
}

/** 写一份新包：照这份旧包，changed 里给了字节的换掉 / 加上，给 null 的删掉，别的原样抄。 */
export interface PackWriter {
  write(base: PackReader | null, changed: ReadonlyMap<string, Uint8Array | null>, sink: ByteSink): Promise<void>;
}

/** zip 的读。 */
export class ZipPack implements PackReader {
  readonly zip: ZipReader;
  private constructor(zip: ZipReader) { this.zip = zip; }
  static async open(source: ByteSource, codec: ZipCodec): Promise<ZipPack> { return new ZipPack(await ZipReader.open(source, codec)); }
  paths(): readonly string[] { return this.zip.entries().map((e) => e.path); }
  read(path: string): Promise<Uint8Array> { return this.zip.read(path); }
}

/** zip 的写。路径按字典序写，同样的内容写出同样的字节。 */
export class ZipPackWriter implements PackWriter {
  private readonly codec: ZipCodec;
  constructor(codec: ZipCodec) { this.codec = codec; }
  async write(base: PackReader | null, changed: ReadonlyMap<string, Uint8Array | null>, sink: ByteSink): Promise<void> {
    const w = new ZipWriter(sink, this.codec);
    const all = new Set<string>(base ? base.paths() : []);
    for (const p of changed.keys()) all.add(p);
    for (const p of [...all].sort()) {
      const c = changed.get(p);
      if (c === null) continue;
      if (c !== undefined) await w.add(p, c, false);
      else if (base instanceof ZipPack) await w.copy(base.zip, p);
      else await w.add(p, await base!.read(p), false);
    }
    await w.finish();
  }
}
