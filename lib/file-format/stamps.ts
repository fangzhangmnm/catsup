// lib/file-format/stamps.ts —— 文件的戳：块、块里一列、一张表的行的记号（第 2 集刀 3 第二段乙）。created 2026-11-17 by Claude Opus 5.5（Catsup小弟）
// 提案 ai-docs/20261117-episode2-segment-b-proposal.md 8.1：块 = `z:<crc32 十六进制>:<长度>`（crc 和长度是那个条目解开以后的字节的，zip 目录里本来就有）；
// 块里一列 = `<块的戳>/<表>.<列>`；一张表的行 = `<块的戳>/<表>#rows`。装进来（load）和只读地取（take）都用这里，两边说法一样。
// 同记号 ⇒ 同内容：同一份字节解出来的东西一样。CRC32 有 2^-32 的机会让同长度、不同内容的两份撞上（问题 7：只影响派生数据的缓存）。
// 只读的路也用（不许碰 lib/undo-tables）：记号的类型在这里自己写一份——就是字符串，和 lib/undo-tables 的 Token 结构上一样。
// 本文件只 import lib/binary-layout。

import { crc32 } from "../binary-layout/index.ts";

/** 记号：只能比相等，不解释。同记号 ⇒ 同内容。 */
export type Token = string;

/** 一个条目的戳：crc32 + 解开以后的长度。 */
export function stampOf(crc: number, size: number): Token { return `z:${(crc >>> 0).toString(16).padStart(8, "0")}:${size}`; }
/** 手上一份字节的戳（加、换整块字节的块时算一次）。 */
export function stampOfBytes(bytes: Uint8Array): Token { return stampOf(crc32(bytes), bytes.length); }
/** 块里一列的戳。 */
export function columnStamp(block: Token, table: string, column: string): Token { return `${block}/${table}.${column}`; }
/** 块里一张表的行的戳。 */
export function rowsStamp(block: Token, table: string): Token { return `${block}/${table}#rows`; }
/** 块的戳拆回 crc 和长度（整块字节的块，记号就是它的字节的戳：存盘时校验码直接用，不再算一遍）。不是块的戳 = null。 */
export function parseStamp(t: Token): { readonly crc: number; readonly size: number } | null {
  const m = /^z:([0-9a-f]{8}):(\d+)$/.exec(t);
  return m ? { crc: parseInt(m[1], 16), size: Number(m[2]) } : null;
}
