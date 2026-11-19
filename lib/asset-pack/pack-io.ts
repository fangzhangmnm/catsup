// lib/asset-pack/pack-io.ts —— 存储的下层：很窄的口，就是那一份文件（定义第三稿第七节第 1 条）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，筑基第一刀）
// 不懂 asset、不懂 JSON、不懂浏览器。现在只接 zip（定义第二节第 9 条：以后可以是裸的文件夹、按 GUID 取的服务器，换这一层就行）。
// 文件只有一份（补刀第 1 条，edited by Claude Opus 5.5 2026-11-19）：取 = 从它里面读；存 = 先写好新的，再整个换掉，换不成就还是原来那份；换完之后再取，读到的就是新的。
// 写的时候：没动过的条目原样抄压过的字节（不解开），动过的才重新写。
import { ZipReader, ZipWriter, memorySink, memorySource, type ByteSink, type ByteSource, type ZipCodec } from "../binary-layout/index.ts";

/** 那一份文件：列全部路径，按路径取字节，整份换成新的。 */
export interface PackFile {
  paths(): readonly string[];
  read(path: string): Promise<Uint8Array>;
  /** changed 里给了字节的换掉 / 加上，给 null 的删掉，别的原样抄。先写好新的再整个换掉；抛错 = 还是原来那份。 */
  replace(changed: ReadonlyMap<string, Uint8Array | null>): Promise<void>;
}

/** 放文件字节的地方（浏览器里是 OPFS / 云的库，测试里是内存）：现在那份、和「写好新的再整个换掉」。没有文件 = null。 */
export interface FileSlot {
  current(): ByteSource | null;
  swap(write: (sink: ByteSink) => Promise<void>): Promise<void>;
}

/** 内存里的一份假文件（测试用；行为和真的一样：写一半抛了，原来那份不动）。 */
export class MemorySlot implements FileSlot {
  private bytes: Uint8Array | null;
  constructor(bytes: Uint8Array | null = null) { this.bytes = bytes; }
  current(): ByteSource | null { return this.bytes ? memorySource(this.bytes) : null; }
  async swap(write: (sink: ByteSink) => Promise<void>): Promise<void> {
    const sink = memorySink();
    await write(sink);
    this.bytes = sink.bytes();
  }
  /** 现在那份的字节（测试拿来解开看）。 */
  get value(): Uint8Array | null { return this.bytes; }
}

/** zip 的那一份文件。路径按字典序写，同样的内容写出同样的字节。 */
export class ZipFile implements PackFile {
  private zip: ZipReader | null;
  private readonly slot: FileSlot;
  private readonly codec: ZipCodec;
  private constructor(slot: FileSlot, codec: ZipCodec, zip: ZipReader | null) { this.slot = slot; this.codec = codec; this.zip = zip; }
  static async open(slot: FileSlot, codec: ZipCodec): Promise<ZipFile> {
    const src = slot.current();
    return new ZipFile(slot, codec, src ? await ZipReader.open(src, codec) : null);
  }
  paths(): readonly string[] { return this.zip ? this.zip.entries().map((e) => e.path) : []; }
  read(path: string): Promise<Uint8Array> {
    if (!this.zip) return Promise.reject(new Error(`no file ${path}`));
    return this.zip.read(path);
  }
  async replace(changed: ReadonlyMap<string, Uint8Array | null>): Promise<void> {
    const base = this.zip;
    await this.slot.swap(async (sink) => {
      const w = new ZipWriter(sink, this.codec);
      const all = new Set<string>(base ? base.entries().map((e) => e.path) : []);
      for (const p of changed.keys()) all.add(p);
      for (const p of [...all].sort()) {
        const c = changed.get(p);
        if (c === null) continue;
        if (c !== undefined) await w.add(p, c, false);
        else await w.copy(base!, p);
      }
      await w.finish();
    });
    this.zip = await ZipReader.open(this.slot.current()!, this.codec);
  }
}
