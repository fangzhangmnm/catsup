// src/user-space/ui-adapter/tool-config.ts —— 工具仪表盘（toolConfig；右下角那一条，UX 表第 43 件）：display.toolConfig → 一条带「…」的字段条。
// created 2026-12-02 by Claude Opus 5.5。改一格 = ui.set(那一格的配置组, 键, 值)；露哪几格、哪几格上条、值是实心还是空心都由交互内核交出来。
// 这里留的只有排版的记忆：「…」展没展开（这次会话；换了主人照旧）。摆法归界面小部件 field-strip.ts。
import { uiText } from "../../controller/ui-language.ts";
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import { createFieldStrip } from "../../app/ui/field-strip.ts";
import { pointColorPanel } from "./color-panel.ts";
import type { AdapterPart } from "./part.ts";

export function toolConfigPart(ui: InteractionUiInterface, root: HTMLElement): AdapterPart {
  const tc = ui.cursor(), el = document.createElement("div");
  el.className = "hud fstrip fstrip-tool-config"; el.setAttribute("aria-label", uiText("工具仪表盘", "Tool options"));
  root.appendChild(el);
  let open = false, dirty = true;
  const strip = createFieldStrip(el);
  const draw = (): void => {
    const d = ui.display.toolConfig;
    dirty = !strip.render({ title: d.title, titleOnce: d.shortcut, bar: d.bar, more: d.more, open }, {
      onChange: (f, v, changing) => { const g = d.bar.concat(d.more).find((x) => x.key === f.key)!; ui.set(g.group, g.key, v, changing); },
      onPickColor: (f, path, follow) => { const g = d.bar.concat(d.more).find((x) => x.key === f.key)!; pointColorPanel(ui, g, path, follow); },
      onToggle: (o) => { open = o; draw(); },
    });
  };
  const off = new AbortController();
  addEventListener("resize", () => draw(), { signal: off.signal });   // 宽度变了：条上在哪里断要重排（field-strip.ts → line-break.ts）
  return {
    sync() { const f = tc.take(); if (f === null || f.has("toolConfig") || dirty) draw(); },
    close() { tc.close(); off.abort(); strip.close(); el.remove(); },
  };
}
