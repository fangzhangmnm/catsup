// src/user-space/ui-adapter/faders.ts —— 推子组（模式工具的推子组 = 大推子，用语规范 H34）：display.toolConfig.faders → 界面小部件 fader-bank.ts。
// created 2026-12-12 by Claude Opus 5.5（绘制工单第 19 刀）。推一下 = ui.set(那一格的配置组, 键, 值)：推子只写工具选项、不改历史（user 12-12）；
//   手势开着时照 set 的规矩（只管这一下），落定之后改那一步走马后炮。哪几根、什么值都由交互内核交；这里留的只有排版的记忆：「…」展没展开（这次会话）。
// 一根 = 预制块「竖推子」（数值的另一块，这个容器换的；UI 预制件工单第 1 刀，2026-12-16 Claude Fable 5.2），经宿主挂：同一根换了值只更新，推着的时候不会被换掉。
// 位置：左栏右边竖着（styles.css .fader-bank）。
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import { mountFaderBank } from "../../app/ui/fader-bank.ts";
import { fieldHost } from "../../app/ui/field-control.ts";
import type { AdapterPart } from "./part.ts";

export function fadersPart(ui: InteractionUiInterface, parent: HTMLElement): AdapterPart {
  const tc = ui.cursor();
  let open = false;
  const host = fieldHost({ set: (f, v, changing) => ui.set(f.group, f.key, v, changing), editPart: () => {} });
  const bank = mountFaderBank(parent, { toggle: (o) => { open = o; push(); } });
  function push(): void {
    const fs = ui.display.toolConfig.faders.filter((f) => f.def.kind === "number" && !f.readOnly);   // 声明的守卫保证都是数值的；只读的（键盘起手的手势里）不上推子
    bank.set({ open, faders: fs.map((f) => ({ key: f.key, el: host.cell(f, { name: "fader" }) })) });
    host.sweep();
  }
  push();
  return {
    sync() { const f = tc.take(); if (f && !f.has("toolConfig")) return; push(); },
    close() { tc.close(); host.clear(); bank.close(); },
  };
}
