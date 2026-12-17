// keyed-block.ts —— 一个编辑器块登记进输入闸：浮窗里最后按下的那一块先拿它声明的键。created 2026-12-17 by Claude Opus 5.5（输入模块施工单第 30 刀）。
// 预制块由它们的宿主（field-controls/host.ts）统一叫，写预制块的人不用想；不经宿主的块（取色面板的色轮）由挂它的那一处叫。块自己不在元素上听键盘、不要浏览器的焦点。
// 归谁、什么时候放手都在输入闸里（src/user-space/input-abstraction/input-gate.ts ④）。键先归它时元素带类 has-keys。
import { inputGate, type BlockKeys } from "../../user-space/input-abstraction/index.ts";

/** 交回退名册。keyboard 每次现问；undefined = 现在不要键。 */
export const joinKeyedBlock = (el: HTMLElement, keyboard: () => BlockKeys | undefined): (() => void) =>
  inputGate.block({ contains: (where) => Array.isArray(where) && where.includes(el), keyboard, light: (on) => el.classList.toggle("has-keys", on) });
