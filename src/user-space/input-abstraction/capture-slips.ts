// src/user-space/input-abstraction/capture-slips.ts —— 输入捕获，和它们向文档那一层递的条子。created 2026-12-17 by Claude Opus 5.5（输入模块施工单第 28 刀）。
// 输入捕获 = 这一刻拿着输入、到放手为止的东西（user 12-17 定名）。它在的时候键盘不看指针指着哪扇窗。
// 默认只拿自己那一层以内的键：文档的键（撤销、重做、存、打开）照样先归文档。要留着自己用 = 在这张表里递条子。条子只许写在这里，
//   而且只要得走文档的键：容器的键（全屏、刷新、开发者工具）要不走，表里也写不出来。守卫 test/keyboard-owner.test.ts。
import type { DocumentKey } from "../../controller/key-names.ts";

/**
 * 正在打字的框 / 弹出的菜单 / 开着的手势 / 填参数的弹窗 / 拖着的一格字段 / 交互内核弹出的那一页（右键页、键叫出来的小菜单）。
 * 前两样输入模块自己看得到；后四样是交互内核的状态，问 InputReceiver.captured()。
 */
export type CaptureKind = "text" | "menu" | "gesture" | "dialog" | "field" | "popup";

export const CAPTURE_SLIPS: Readonly<Record<CaptureKind, readonly DocumentKey[]>> = {
  text: ["undo", "redo"],                       // 框自己的撤销。存、打开照样归文档：打字时 Ctrl+S 会存（user 12-17；没敲回车的字不进文件，以后再谈）
  menu: [],                                     // 菜单关掉、照做（user 12-16）
  gesture: [],
  dialog: ["undo", "redo", "save", "open"],     // 弹窗开着 = 文档里一个开着的手势：回车、Esc 之外的键不接（user 12-16「照现状」）
  field: ["undo", "redo", "save", "open"],      // 一格字段正拖着：同上
  popup: [],                                    // 关掉、照做
};
/** 文档的这个键被哪一个捕获递条子要走了吗。 */
export const heldBack = (key: DocumentKey, captures: readonly (CaptureKind | null)[]): boolean => captures.some((c) => c !== null && CAPTURE_SLIPS[c].includes(key));
