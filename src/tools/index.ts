// src/tools/index.ts —— 底座登记的工具（大刀第四十刀，统筹 11-26：加一把工具 = 工具模块 + 几张表各一行，src/app/boot.ts 不用动）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。从 boot.ts 搬来。
// 一行一把工具模块。图标和名字在 src/controller/tool-faces.ts，左柱哪一格在 src/controller/placement.ts，键在 src/controller/keymap.ts。
// 左柱只露这里登记了的工具（没登记的格子不出）。
import type { Tool } from "./tool.ts";
import { SELECT_TOOL } from "./select.ts";
import { MOVE_TOOL, ROTATE_TOOL, SCALE_TOOL } from "./transform.ts";
import { ERASE_TOOL } from "./erase.ts";
import { CREATE_TOOL } from "./create.ts";

export const TOOLS: readonly Tool[] = [SELECT_TOOL, MOVE_TOOL, ROTATE_TOOL, SCALE_TOOL, ERASE_TOOL, CREATE_TOOL];
