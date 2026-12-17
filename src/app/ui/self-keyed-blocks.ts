// src/app/ui/self-keyed-blocks.ts —— 过渡：自己在元素上听键盘的编辑器块。created 2026-12-17 by Claude Opus 5.5（输入模块施工单第 27 刀）。
// 按过之后浏览器的焦点一律摘掉（input-devices/browser-focus.ts），可是滑条、曲线、色带、色相环、一直铺着的分类列表现在还靠焦点收自己的键（方向键、Delete）。
// 在浮窗里按过它们，焦点先留着，管到指针离开这扇窗。常驻的条（快捷栏、推子、工具仪表盘）不拿键，条上的照摘。
// **退场条件：第 30 刀做完（块把要的键声明在合同里）就删掉这个文件**和 attachInput 的 keepsFocus。
import { inputGate } from "../../user-space/input-abstraction/index.ts";

const SELF_KEYED = ".hslider, .vslider, .wbe-cw-hue, .wbe-curve-editor, .wbe-ramp-editor, .wbe-tree-select, .category-list";
export const keepsFocus = (el: Element): boolean => inputGate.keyboardWindow() !== null && !!el.closest(".float-win") && !!el.closest(SELF_KEYED);
