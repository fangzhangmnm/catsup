// src/user-space/tools/index.ts —— 底座登记的工具（大刀第四十刀，统筹 11-26：加一把工具 = 工具模块 + 几张表各一行，src/app/boot.ts 不用动）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。从 boot.ts 搬来。
// 一行一把工具模块。图标和名字在 src/controller/tool-faces.ts，左柱哪一格在 src/controller/placement.ts，键在 src/controller/keymap.ts。
// 左柱只露登记了的工具（没登记的格子不出）。
// 自由建模自己的工具（删除、拉出）在 src/freeform/tools/，经模块入口的 FREEFORM.tools 交出来，boot 接在这一串后面（大刀第四十七刀第 ④ 步）。
import type { ToolClass } from "./tool.ts";
import { SELECT_TOOL } from "./select.ts";

export const TOOLS: readonly ToolClass[] = [SELECT_TOOL];   // 挪 / 转 / 缩 第四十七刀搬进自由建模的模块（FREEFORM.tools）
