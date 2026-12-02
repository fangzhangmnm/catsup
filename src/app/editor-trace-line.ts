// editor-trace-line.ts —— 老编辑器记账面包屑 → 黑匣子的一行。老程序的文件（import 老编辑器），新程序不 import。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 130 件：从 src/app/debug-lines.ts 原样切出来；原文 2026-09-20 Claude Fable 5.1、2026-11-03 Claude Opus 5.5）
//   op 只记动词 + 条数 + 大致字节数，不序列化 payload。describeOp 个别动词带一个样本坐标（move 的 Δ、meshMove 的目标点）：过 noCoords 抹掉。
import { describeOp } from "../editor/ops.ts";
import type { EditorTrace } from "../editor/editor.ts";
import { noCoords } from "./debug-lines.ts";

/** 粗估 op 的大小（数字按 8 字节算），只为看出「这笔有多大」；不拼字符串。 */
function approxBytes(v: unknown): number {
  if (typeof v === "number") return 8;
  if (typeof v === "string") return v.length;
  if (Array.isArray(v)) { let n = 0; for (const x of v) n += approxBytes(x); return n; }
  if (v && typeof v === "object") { let n = 0; for (const x of Object.values(v)) n += approxBytes(x); return n; }
  return 1;
}
function opShape(op: Parameters<typeof describeOp>[0]): string {
  try { return `${noCoords(describeOp(op))} ~${approxBytes(op)}B`; } catch { return "?"; }   // 失败行本身不许再炸（op 可能正是坏的）
}

/** 编辑器记账面包屑 → 一行。op 行 = 摘要 + 事件数 + 耗时 + 历史位置；失败行 = 哪里 + 文案 + op 的形状（不带坐标）。复现钥匙留在内存的 repro 盒里，不落盘。 */
export function traceLine(e: EditorTrace): string {
  switch (e.kind) {
    case "op": return `${noCoords(describeOp(e.op))} → ${e.events}ev ${e.ms.toFixed(1)}ms #${e.position}`;
    case "undo": case "redo": return `${e.kind} → #${e.position}/${e.depth}`;
    case "step": return `step ${e.label} ops=${e.ops}${e.session ? " +sel" : ""}`;
    case "load": return `load ${e.label}`;
    case "drift": return `DRIFT 工作台「${e.mode}」管不了「${e.body}」（${e.where} 时查到，已纠正）`;
    case "fail": return `FAIL ${e.where}: ${noCoords(e.message)} op=${e.op ? opShape(e.op) : "-"}`;
  }
}
