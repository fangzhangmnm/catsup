// lib/file-format/read-only.ts —— 只读地看一份工程文件的入口（第 2 集刀 3 第二段乙；施工单第二十八节）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 给只看不改的人（缩略图、预览、导出、别的进程）：从这里 import 的东西一路走下去碰不到 lib/undo-tables（连 import type 也不碰；守卫 test/file-format-guard.test.ts）。
// 规矩的检查和能改的那条路是同一份（rules.ts、geometry-check.ts）。要改就用 index.ts 的 ProjectFile。

export { ProjectReader, NOT_LOADED, manifestBytes, topLevelEntries, type BlockInfo, type CustomListing, type Directory, type FileEvent, type ManifestKey, type ReadStats, type ReaderOptions, type ScanStats, type Taken, type TakenRaw, type UsersAnswer } from "./reader.ts";
export { BlockMissingError, ContractError, FileFormatError, NotLoadedError, AdoptMismatchError } from "./errors.ts";
export { BlockFormatError, COMMON_FIRST, HEAD_KINDS, HEAD_TABLES, guidBytes, guidText, type PlainColumn, type PlainTable } from "./table-arrays.ts";
export { readHead, type AlienKind, type Head, type ImportRow, type TakeMode } from "./head.ts";
export { decodeTablesBlock, geometryCustomItems, NO_CUSTOM, sourceOrder, type BlockCustom, type CarryItem, type CustomColumnMeta, type CustomItem, type CustomKind, type DecodedBlock } from "./custom.ts";
export { BREP_MARKS, CUSTOM_META, ENTITY_HOOK, GEOMETRY_ARRAYS, MESH_MARKS, declaredCustom, isDeclaredCustom, isReservedGeometryArray, isReservedTableArray } from "./names.ts";
export { checkBlock, decodedView, blockLinks, findCycles, findOrphans, underOf, DuplicateGuidError, type BlockLinks, type BlockView, type ContractIssue, type OrphanAnswer, type RefGroup } from "./rules.ts";
export { frozenIndexOf, type DecodedTables, type FrozenIndex } from "./frozen-index.ts";
export { checkGeometryBlock, CURVE_HAS_GROUP, type GeometryIssue } from "./geometry-check.ts";
export { fillOmitted, omittedText, parseOmitted, type Omitted } from "./omitted.ts";
export { columnStamp, parseStamp, rowsStamp, stampOf, stampOfBytes, type Token } from "./stamps.ts";
export { BLOCK_OWNERS, COMMON_BLOCK, COMMON_PATH, blockId, blockKindOf, blockOwner, CONTRACT, CONVENTIONS, DERIVED_DIR, IMPORTS_DIR, MANIFEST_PATH, NAMES_FIRST, PADDING, THUMBNAIL_PATH, WORKBENCH_DIR, WORKPIECE_DIR, defaultBlockPath, externalPathProblem, isDeskPath, isDerivedPath, pathProblem, type BlockFolder, type BlockId, type BlockKind } from "./paths.ts";
export { BLOCK_TABLES, PROPERTY_TABLES, LISTING_TABLES, SLOT_TABLES, DEFINITION_KINDS, ALIEN_AS, EMBED_TABLES, ENTITY_TABLE, GEOMETRY_KINDS, NEW_POSITION_GRID, ON_DEFINITION_ONLY, ON_GEOMETRY_ONLY, PART_TABLES, REF_TARGETS, RESOURCE_TABLES, TAKE_MODES, cellSize, makeGrid, type SchemaColumn, type SchemaGrid, type SchemaTable } from "./schema.ts";
