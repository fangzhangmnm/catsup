// src/document-model/catsup-file/files.ts —— 包里的文件按路径读（FileSource）；zip 的两个小函数（大刀第五刀第 3 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段）。
import { ZipReader, ZipWriter, type ByteSink, type ByteSource, type ZipCodec } from "../../utilities/binary-layout/index.ts";

/** 包里的文件，按路径读。用它的人不假设全在内存里。 */
export interface FileSource {
  /** 全部路径（只是名字）。 */
  paths(): Iterable<string>;
  /** 整个文件。没有这个路径、读不出来 = rejected。 */
  read(path: string): Promise<Uint8Array>;
}

export function memoryFiles(files: ReadonlyMap<string, Uint8Array>): FileSource {
  if (!(files instanceof Map)) throw new Error("memoryFiles: files is a Map from path to bytes");
  return Object.freeze({
    paths: () => [...files.keys()],
    read: (path: string) => (files.has(path) ? Promise.resolve(files.get(path)!) : Promise.reject(new Error(`no file ${path}`))),
  });
}

export async function zipFiles(source: ByteSource, codec: ZipCodec): Promise<FileSource> {
  const z = await ZipReader.open(source, codec);
  return Object.freeze({
    paths: () => z.entries().map((e) => e.path),
    read: (path: string) => (z.has(path) ? z.read(path) : Promise.reject(new Error(`no file ${path}`))),
  });
}

/** 照路径的字典序一个一个写进去（都压）。 */
export async function writeZip(files: ReadonlyMap<string, Uint8Array>, sink: ByteSink, codec: ZipCodec): Promise<void> {
  const w = new ZipWriter(sink, codec);
  for (const p of [...files.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) await w.add(p, files.get(p)!, false);
  await w.finish();
}
