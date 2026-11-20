// lib/workpiece —— 内存里的工件（定义第四稿第三、四节）。created 2026-11-19 by Claude Opus 5.5（Catsup小弟，刀一（工件））
// 只 import lib/undo-tables 和 lib/binary-layout。不碰时钟、随机数、界面。
export { JsonProps, type AssetJson, type Json, type PropChange } from "./props.ts";
export { RULES, type Rule, type RuleCtx, type RuleProblem } from "./rules.ts";
export { TYPES, Workpiece, WpStep, RuleRefusedError, readWorkpiece, writeWorkpiece, parseFolder, type FlipCommand, type Problem, type WorkpieceOptions, type WpChanges, type WpCommand } from "./workpiece.ts";
