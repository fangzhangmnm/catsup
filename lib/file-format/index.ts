// lib/file-format —— 懂契约的那一层：工程文件里有什么、是什么意思；存、读、自检（数据层，第 2 集刀 3）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 契约 = ai-docs/20261117-file-contract-draft4.md（刀 5 乙起；第三稿没被它改到的照旧）；对外的样子 = ai-docs/20261117-episode2-segment-b-proposal.md 第十二节。
// 两个入口：read-only.ts（只读，不碰 lib/undo-tables）和这里（加上能改的 ProjectFile、写表的块）。
// 只 import lib/undo-tables 和 lib/binary-layout（守卫 test/file-format-guard.test.ts）。

export * from "./read-only.ts";
export { ProjectFile, blockView, type EmbedContent, type EmbedItem, type EmbedOutcome, type ProjectFileOptions, type ReadRecorder, type Reads, type SaveOptions, type SaveReceipt, type SaveResult } from "./project-file.ts";
export { encodeGeometryBlock, encodeTablesBlock, type EncodeOptions } from "./block-codec.ts";
