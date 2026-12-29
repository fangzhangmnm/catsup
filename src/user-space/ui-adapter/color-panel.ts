// src/user-space/ui-adapter/color-panel.ts —— 取色面板那扇窗（display.colorPanel ↔ 一扇浮窗 + 色轮）。
// created 2026-12-12 by Claude Fable 5.2（绘制工单第 24 刀）。照物件设置窗口（./object-window.ts）的做法：只做翻译。
//   display.colorPanel 变了 → 开 / 关窗，标题 = 指着的那个字段的名字，色轮上的颜色 = 它的值；
//   指着的是值里的一部分（色带的一个色标；display.colorPanel.part）→ 标题和颜色照那一部分，写回 = 把换过这一部分的整个值交给那个字段（src/controller/field-parts.ts）；
//   人在色轮上改了颜色 → ui.set(那个字段的 group, key, "#rrggbb", 手还没松)：拖一次 = 那个字段的一步；点窗上的 × → ui.act(COLOR_WINDOW)；
//   人挪了窗 → ui.set(WINDOW_PLACE_GROUP, …)；窗开的时候照 display.places 摆。窗开没开以 display 为准，这里不另记。
// 点了一格颜色的色块（各处的字段控件）→ pointColorPanel：取色面板指着那一格。指着谁、那一格不在了怎么办在交互那一侧（src/user-space/interaction/color-panel.ts）。
// 浮窗整页只有一扇，换一份文档接着用。弹窗开着时留着（keepDuringDialog）：开不开照旧只看 display.colorPanel——指着弹窗里的一格颜色才有，别的时候交互内核交 null（绘制工单第 76 刀）。
import { uiText } from "../../controller/ui-language.ts";
import { COLOR_PANEL_FOLLOW_KEY, COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, COLOR_WINDOW, WINDOW_PLACE_GROUP, colorTarget, windowPlaceKey, type InteractionUiInterface } from "../interaction/ui-interface.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import { mountColorWheel } from "../../app/ui/color-wheel.ts";
import { withPart, type PartPath } from "../../controller/field-parts.ts";
import type { AdapterPart } from "./part.ts";

/** 点了一格颜色的色块：取色面板指着这一格（开着就换成指它，没开就开）。path = 值里的哪一部分（空 = 整个值）。
 *  follow = 不开：本来就指着这一格的话，改指它值里的这一部分（null = 那一格里现在没有点着的）。 */
export function pointColorPanel(host: { set(group: string, key: string, value: string | number | boolean): void }, f: { readonly group: string; readonly key: string }, path: PartPath | null = [], follow = false): void {
  host.set(COLOR_PANEL_GROUP, follow ? COLOR_PANEL_FOLLOW_KEY : COLOR_PANEL_TARGET_KEY, colorTarget(f.group, f.key, path));
}

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
/** 现在接着的那一份适配器。 */
interface Current { pick(hex: string, changing: boolean): void; place(): Pos | null; moved(p: Pos): void }
let win: { readonly fw: FloatWin; readonly wheel: ReturnType<typeof mountColorWheel>; readonly none: HTMLElement; cur: Current | null; onClosed: (() => void) | null } | null = null;
function windowOnce(): NonNullable<typeof win> {
  if (win) return win;
  const fw = createFloatWin({ id: "color", title: uiText("颜色", "Color"), bodyClass: "color-panel-body", winClass: "color-panel-win", keepDuringDialog: true,
    store: { get: () => win?.cur?.place() ?? null, set: (_id, p) => win?.cur?.moved(p) }, onUserClose: () => win?.onClosed?.() });
  const wheel = mountColorWheel({ value: "#000000", emit: (hex, changing) => win?.cur?.pick(hex, changing) });
  const none = document.createElement("div"); none.className = "color-panel-none"; none.textContent = "现在没有可以改的颜色"; none.hidden = true;
  fw.body.append(wheel.el, none);
  win = { fw, wheel, none, cur: null, onClosed: null };
  return win;
}

/** beside = 第一次打开时窗摆在谁的左边（右上角那一列）；人拖过之后照拖到的位置。 */
export function colorPanelPart(d: { readonly ui: InteractionUiInterface; readonly beside: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  const cur: Current = {
    pick: (hex, changing) => { const o = ui.display.colorPanel, f = o?.field; if (!f) return; const v = o.part ? withPart(f.def, f.value, o.part.path, hex) : hex; if (v !== null) ui.set(f.group, f.key, v, changing); },
    place: () => ui.display.places[COLOR_WINDOW] ?? null,
    moved: (p) => { ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(COLOR_WINDOW, "left"), p.left); ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(COLOR_WINDOW, "top"), p.top); },
  };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("colorPanel")) return;
      const o = ui.display.colorPanel;
      if (!o) {
        if (win && win.cur === cur) win.fw.setWanted(false);
        return;
      }
      const w = windowOnce();
      w.cur = cur; w.onClosed = () => { if (ui.display.colorPanel) ui.act(COLOR_WINDOW); };   // 人点了窗上的 × = 交回开关这扇窗的动作
      w.fw.setTitle(o.part?.label ?? o.field?.def.label ?? uiText("颜色", "Color"));
      w.fw.body.classList.toggle("is-empty", o.field === null);
      w.none.hidden = o.field !== null;
      if (o.field) w.wheel.update(o.part?.value ?? String(o.field.value));
      w.fw.setWanted(true, d.beside, "beside");
      w.fw.clamp();
    },
    close() {
      tc.close();
      if (win && win.cur === cur) { win.cur = null; win.onClosed = null; win.fw.setWanted(false); }
    },
  };
}
