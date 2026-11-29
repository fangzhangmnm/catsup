// src/utilities/binary-layout/source.ts —— 按范围读的来源、一段一段写的去处（第 2 集刀 3 第二段乙）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 提案 ai-docs/20261117-episode2-segment-b-proposal.md 第三节、12.2；施工单第二十七节。
// · 来源只有一个口子：给回 [offset, offset + length) 那一段，一份新的、正好这么长；越界 = 拒。读失败由用它的那一层说清是哪一段。
// · 去处只有一个口子：写一段。写失败 = 抛，存盘那一层不出回执。
// · memorySource / memorySink 给测试和工具：记下读过的每一段、写过的每一段多长（第 78、81 条拿它查）。
// · blobSource 给 app：文件的切片（Blob 在浏览器和 Node 里都有）。
// 本文件不 import 任何东西。

/** 按范围读的来源。 */
export interface ByteSource {
  /** 一共多少字节。 */
  readonly size: number;
  /** 给回 [offset, offset + length) 这一段：一份新的、正好这么长。越界 = 拒。 */
  read(offset: number, length: number): Promise<Uint8Array>;
}

/** 一段一段写的去处。 */
export interface ByteSink {
  /** 写一段（调的人写完之前不改这一段）。写不进去 = 抛。 */
  write(chunk: Uint8Array): Promise<void>;
}

function rangeProblem(size: number, offset: number, length: number): string | null {
  if (!Number.isInteger(offset) || !Number.isInteger(length) || offset < 0 || length < 0) return `bad range ${offset}+${length}`;
  if (offset + length > size) return `range ${offset}+${length} is past the end (${size} bytes)`;
  return null;
}

/** 手上整份字节当来源。reads = 读过的每一段 [offset, length]，照先后。 */
export function memorySource(bytes: Uint8Array): ByteSource & { readonly reads: readonly (readonly [number, number])[] } {
  const reads: [number, number][] = [];
  return {
    size: bytes.length,
    reads,
    read(offset: number, length: number): Promise<Uint8Array> {
      const bad = rangeProblem(bytes.length, offset, length);
      if (bad) return Promise.reject(new RangeError(`memorySource: ${bad}`));
      reads.push([offset, length]);
      return Promise.resolve(bytes.slice(offset, offset + length));
    },
  };
}

/** 一个 Blob（浏览器里选的文件、Node 的 Blob）当来源：每次读切一片。 */
export function blobSource(blob: Blob): ByteSource {
  return {
    size: blob.size,
    async read(offset: number, length: number): Promise<Uint8Array> {
      const bad = rangeProblem(blob.size, offset, length);
      if (bad) throw new RangeError(`blobSource: ${bad}`);
      const b = new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer());
      if (b.length !== length) throw new Error(`blobSource: asked for ${length} bytes at ${offset}, got ${b.length}`);
      return b;
    },
  };
}

/** 写进内存。bytes() = 到现在写的全部拼起来；writes = 每次写了多长。 */
export function memorySink(): ByteSink & { bytes(): Uint8Array; readonly writes: readonly number[] } {
  const parts: Uint8Array[] = [], writes: number[] = [];
  return {
    writes,
    write(chunk: Uint8Array): Promise<void> {
      parts.push(chunk.slice());
      writes.push(chunk.length);
      return Promise.resolve();
    },
    bytes(): Uint8Array {
      const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
      let at = 0;
      for (const p of parts) { out.set(p, at); at += p.length; }
      return out;
    },
  };
}
