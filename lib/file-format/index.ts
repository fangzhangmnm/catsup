// lib/file-format —— 懂契约的那一层：工程文件里有什么、是什么意思；存、读、自检（数据层，第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 契约 = ai-docs/20261117-file-contract-draft3.md；对外的样子 = ai-docs/20261117-base-interface-proposal.md「lib/file-format」一节。
// 只 import lib/undo-tables 和 lib/binary-layout（守卫 test/file-format-guard.test.ts）。

export { BLOCK_TABLES, COMPONENT_TABLES, CONTRACT, CONVENTIONS, ENTITY_TABLE, GEOMETRY_KINDS, NAMES_FIRST, RESOURCE_COMPONENTS, TREE_COMPONENTS, type BlockKind } from "./decls.ts";
export { BlockFormatError, decodeTablesBlock, encodeGeometryBlock, encodeTablesBlock, geometryNamesFirst, guidBytes, guidText, ignoredInHeader, type DecodedBlock } from "./block-codec.ts";
export { fillOmitted, omittedText, parseOmitted, type Omitted } from "./omitted.ts";
export { checkGeometryPackage, CURVE_HAS_GROUP, type GeometryIssue } from "./geometry-check.ts";
export { checkBlock, pathProblem, type BlockLinks, type ContractIssue } from "./check.ts";
export { columnStamp, rowsStamp, stampOf, stampOfBytes } from "./stamps.ts";
export { BlockMissingError, Cartridge, ContractError, FileFormatError, NotLoadedError, type BlockInfo, type CartridgeOptions, type Directory, type ReadStats, type SaveOptions, type SaveResult, type UsersAnswer } from "./cartridge.ts";
