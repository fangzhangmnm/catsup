// src/document-model/catsup-file/index.ts —— 文件库的出口（大刀第五刀第 3 节）：包里的文件 ↔ 三维的工件。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段）。
// 只 import src/document-model/undo/index.ts、src/document-model/asset-workpiece/index.ts、src/utilities/binary-layout/index.ts 和自己目录里的文件（守卫）。
export { CONTRACT, TYPES, type FileType } from "./types.ts";
export { memoryFiles, writeZip, zipFiles, type FileSource } from "./files.ts";
export { type ByteSink, type ByteSource, type ZipCodec, blobSource, memorySink, memorySource } from "../../utilities/binary-layout/index.ts";
export type { FileOptions } from "./options.ts";
export { OpenRefusedError, inspect, type Door, type Problem } from "./door.ts";
export { CatsupFile, applySnapshot, create, type Difference, type Snapshot } from "./file.ts";
