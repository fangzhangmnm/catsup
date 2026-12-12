// input-dom.ts —— 全 app 唯一的输入闸实例（面的名册）。created 2026-11-05 by Claude Opus 5.5
// 规则都在 controller/input-gate.ts（node 能测）。设计 = ai-docs/20261105-input-gate-design.md。
// 2026-12-11（输入模块施工单第 19 刀，Claude Opus 5.5）：老程序的门口（window 捕获阶段「事件 → 问闸 → 吞不吞」）搬进了老程序 src/app/main.ts——
//   新程序没装过它（新程序里问闸的是输入模块 attachInput 的 gate），从 src/app/boot.ts 走得到的代码不在 window、document、画布上听输入（守卫 test/input-listen-guard.test.ts）。
import { createInputGate } from "../controller/input-gate.ts";

export const inputGate = createInputGate();
