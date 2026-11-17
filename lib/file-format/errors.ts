// lib/file-format/errors.ts —— 工程文件这一层抛的错（第 2 集刀 3；第二段乙从 cartridge.ts 拆出来，只读的路也用）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 本文件只 import 本目录的 rules.ts（类型）。

import type { ContractIssue } from "./rules.ts";

/** 这份文件（或其中一块）打不开 / 存不了：明说哪一块、为什么。 */
export class FileFormatError extends Error { constructor(message: string) { super(message); this.name = "FileFormatError"; } }

/** 一块的 file 有值，那个条目却不在工程文件里（第 58、65 条）。 */
export class BlockMissingError extends FileFormatError {
  readonly block: string; readonly path: string;
  constructor(block: string, kind: string, path: string) { super(`the ${kind} ${block} is in entry "${path}", which is not in the file`); this.name = "BlockMissingError"; this.block = block; this.path = path; }
}

/** 这一块没整块装进来（第 67、69 条）：不是空的，是不知道。 */
export class NotLoadedError extends FileFormatError {
  readonly block: string;
  constructor(block: string, what: string) { super(`block ${block} is not loaded (${what}); load() it first — not loaded is not empty`); this.name = "NotLoadedError"; this.block = block; }
}

/**
 * 契约的规矩有毛病，这一下做不了：装成能改的（这一块有毛病，第二十八节第 4 条）、开发模式每一步之后、存盘时（这次要重新编码的块，什么都没写）。
 * when = 哪一个时候（报错的开头）。读不因为这个拒（第二十八节第 3 条：毛病进 issues()）。
 */
export class ContractError extends FileFormatError {
  readonly issues: readonly ContractIssue[];
  constructor(issues: readonly ContractIssue[], when?: string) {
    super(`${when ? `${when}: ` : ""}the contract self-check found ${issues.length} problem(s):\n` + issues.slice(0, 20).map((i) => `  [${i.code}] block ${i.block}${i.entity ? ` entity ${i.entity}` : ""}: ${i.detail}`).join("\n") + (issues.length > 20 ? `\n  … ${issues.length - 20} more` : ""));
    this.name = "ContractError"; this.issues = issues;
  }
}

/** adopt 的新来源和回执对不上（第二十二节第 5 条）：点名第一条对不上的条目；旧来源照用。 */
export class AdoptMismatchError extends FileFormatError {
  readonly path: string;
  constructor(path: string, detail: string) { super(`the new source does not match the save receipt at "${path}": ${detail}; the old source is kept`); this.name = "AdoptMismatchError"; this.path = path; }
}
