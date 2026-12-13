// src/user-space/ui-adapter/faders.ts —— 推子组（模式工具的推子组 = 大推子，用语规范 H34）：display.toolConfig.faders → 界面小部件 fader-bank.ts。
// created 2026-12-12 by Claude Opus 5.5（绘制工单第 19 刀）。推一下 = ui.set(那一格的配置组, 键, 值)：推子只写工具选项、不改历史（user 12-12）；
//   手势开着时照 set 的规矩（只管这一下），落定之后改那一步走马后炮。哪几根、什么值都由交互内核交；这里留的只有排版的记忆：「…」展没展开（这次会话）。
// 位置：左栏右边竖着（styles.css .fader-bank）。
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import { mountFaderBank } from "../../app/ui/fader-bank.ts";
import type { NumberOption } from "../../controller/tool-options.ts";
import type { AdapterPart } from "./part.ts";

export function fadersPart(ui: InteractionUiInterface, parent: HTMLElement): AdapterPart {
  const tc = ui.cursor();
  let open = false;
  const bank = mountFaderBank(parent, {
    change: (key, v) => { const f = ui.display.toolConfig.faders.find((x) => x.key === key); if (f) ui.set(f.group, f.key, v); },
    toggle: (o) => { open = o; push(); },
  });
  function push(): void {
    const fs = ui.display.toolConfig.faders.filter((f) => f.def.kind === "number" && !f.readOnly);   // 声明的守卫保证都是数值的；只读的（键盘起手的手势里）不上推子
    bank.set({ open, faders: fs.map((f) => ({ key: f.key, def: f.def as NumberOption, value: Number(f.value), ...(f.once ? { once: true } : {}) })) });
  }
  push();
  return {
    sync() { const f = tc.take(); if (f && !f.has("toolConfig")) return; push(); },
    close() { tc.close(); bank.close(); },
  };
}
