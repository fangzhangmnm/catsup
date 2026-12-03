// src/catsup-file/index.ts —— 文件库的出口。包（manifest.json + workpiece/<类型>/<GUID>/… + workbench/<模块>.json + 注册的目录）和一批普通数据之间来回；不带状态，不 import 元婴。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段）。施工单 ai-docs/20261121-big-knife-workorder.md 第五刀。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 116 件）：造工件、改没改过、钉和回话都搬走了；读 = readPackage，写 = snapshot。
// 契约号和类型在包里怎么放在 types.ts；单个文件的写法在 format.ts；这一边的形状在 shapes.ts。
export { CONTRACT, TYPES, checkRegisteredDirectories, folderOf, hasType, type FileType } from "./types.ts";
export { memoryFiles, writeZip, zipFiles, type FileSource } from "./files.ts";
export { type ByteSink, type ByteSource, type ZipCodec, blobSource, memorySink, memorySource } from "../utilities/binary-layout/index.ts";
export type { AssetSource, ColumnDeclaration, ColumnType, Json, MainDoc, Manifest, ReadAsset, ReadColumn, TableSource } from "./shapes.ts";
export { readPackage, type PackageRead, type Problem, type ReadOptions } from "./read.ts";
export { applySnapshot, snapshot, type RegisteredFiles, type Snapshot, type WritePlan } from "./write.ts";
export { CannotWriteError } from "./format.ts";
