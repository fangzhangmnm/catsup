// src/controller/ids.ts —— 控制器那几张表用到的名字（类型）：工作台、工具、选区怎么并、放置面。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十八刀：src/controller 整个进新的线）。
// 照老的 src/editor/mode.ts、tool-ids.ts、tools.ts、commands/action.ts 原样抄（只是字面量的并集，不带别的）；老文件一个字不动，
//   控制器不再 import 它们（import type 也会把老编辑器整个拉进类型检查）。老程序清掉时这里是唯一一份。
export type ModeId = "object" | "geometry" | "surface" | "freeform" | "verify" | "paint";   // paint = 画画工作台（网格体；modes/paint.ts，贴图主线 1-7）   // verify = 验证工作台（步行 / 以后摆关卡、丢猫娘；modes/verify.ts，2026-10-28）   // freeform = 自由建模工作台（网格体；modes/freeform.ts，2026-10-27 接缝）
export type Tool = "select" | "line" | "rect" | "rrect" | "circle" | "arc" | "move" | "rotate" | "scale" | "transform" | "pp" | "offset" | "followme" | "paint" | "erase" | "weldErase" | "softErase" | "eraseFace" | "tape" | "axes" | "protractor" | "compass" | "knife" | "crect" | "shrink" | "walk" | "create" | "brushGrab" | "brushDraw" | "brushSmooth" | "brushFlatten" | "paintPen" | "paintEraser" | "eyedrop" | "paintBucket" | "copy" | "polyBuild" | "loopCut" | "bevel" | "edgeMark" | "bridge" | "loft";   // shrink = 自由建模的沿法线移动（Blender Shrink / Fatten，Alt+S / Alt+W；不进左柱）   // knife = 自由建模的刀（2026-10-27 Opus 5.5）   // copy / polyBuild（面）/ loopCut（环切）/ bevel（倒角）/ edgeMark（边标注）/ bridge（桥接）/ loft（放样）= 自由建模左栏的占位格（2026-11-30），工具还没做
export type SelMode = "replace" | "add" | "remove" | "toggle";
export type Surface = "contextBar" | "objectWindow" | "objectMaterials" | "objectMenu" | "repairWindow" | "repairPanel" | "hamburger" | "contextMenu" | "radial" | "viewMenu" | "toolStrip" | "wristPanel" | "search" | "api";
