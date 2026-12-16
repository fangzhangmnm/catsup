// src/look/ux/index.ts —— 画风和 UX 之间的接口，那一处的门牌。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 3 刀）。
// 四个文件：words.ts（词表的类型，UX 只 import 它）· facts.ts（画风的几样事实，只有它读画风的值）· answer.ts（画风的函数）· to-engine.ts（翻成渲染引擎现在收的样子）。
// 总接线从这里拿；UX 的文件不从这里拿（守卫 test/look-ux-guard.test.ts）。
export type { UxItem, UxWord, UxWhich, UxState, UxTone } from "./words.ts";
export { lookFacts, engineLook, type LookFacts, type SelectionSet } from "./facts.ts";
export { uxLookOf, type UxLook, type UxAnswer, type UxQuery, type UxPreferences, type DeviceSelection } from "./answer.ts";
export { translateUx, enginePointLooks, engineSoftEdgeLook, engineEditLineLook, engineAccent } from "./to-engine.ts";
