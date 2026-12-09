// src/catsup-file/index.ts —— 文件库的出口。包（zip 容器的清单 manifest.json + 三维内核 workpiece/ + 容器转租出去的别的客户 + 带着的东西）和一批普通数据之间来回；不带状态，不 import 元婴。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段）。施工单 ai-docs/20261121-big-knife-workorder.md 第五刀。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 116 件）：造工件、改没改过、钉和回话都搬走了；读 = readPackage，写 = snapshot。
// edited 2026-12-03 by Claude Fable 5.2（上岸表第 165 件）：包换成文件协议大局图的样子；整数的契约号没有了。
// 每个客户是谁、现在的号、类型在包里怎么放在 types.ts；zip 容器在 container.ts；三维内核和它的租客在 kernel.ts；单个文件的写法在 format.ts；这一边的形状在 shapes.ts。
export { CONTAINER, KERNEL, TYPES, UNKNOWN_GEOMETRY_TYPE, folderOf, hasType, type FileType } from "./types.ts";
export { memoryFiles, writeZip, zipFiles, type FileSource } from "./files.ts";
export { type ByteSink, type ByteSource, type ZipCodec, blobSource, memorySink, memorySource } from "../utilities/binary-layout/index.ts";
export type { AssetSource, ColumnDeclaration, ColumnType, Json, MainDoc, Manifest, ReadAsset, ReadColumn, TableSource } from "./shapes.ts";
export { DirectoryClient, MANIFEST, readThumbnail, type ContainerTenant, type Files, type Thumbnail, type ThumbnailType } from "./container.ts";
export { KERNEL_HEADER } from "./kernel.ts";
export { readPackage, type NotReadAsset, type PackageFormat, type PackageRead, type Problem } from "./read.ts";
export { snapshot, type Snapshot, type WritePlan } from "./write.ts";
export { CannotWriteError, formatObject } from "./format.ts";
