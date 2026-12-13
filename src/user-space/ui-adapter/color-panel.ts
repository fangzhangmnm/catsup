// src/user-space/ui-adapter/color-panel.ts —— 取色面板那扇窗（display.colorPanel ↔ 一扇浮窗 + 色轮）。
// created 2026-12-12 by Claude Fable 5.2（绘制工单第 24 刀）。照物件设置窗口（./object-window.ts）的做法：只做翻译。
//   display.colorPanel 变了 → 开 / 关窗，标题 = 指着的那个字段的名字，色轮上的颜色 = 它的值；
//   人在色轮上改了颜色 → ui.set(那个字段的 group, key, "#rrggbb")；点窗上的 × → ui.act(COLOR_WINDOW)；
//   人挪了窗 → ui.set(WINDOW_PLACE_GROUP, …)；窗开的时候照 display.places 摆。窗开没开以 display 为准，这里不另记。
// 点了一格颜色的色块（各处的字段控件）→ pointColorPanel：取色面板指着那一格。指着谁、那一格不在了怎么办在交互那一侧（src/user-space/interaction/color-panel.ts）。
// 浮窗整页只有一扇，换一份文档接着用。弹窗开着时和别的浮窗一样先藏起。
import { COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, COLOR_WINDOW, WINDOW_PLACE_GROUP, colorTarget, windowPlaceKey, type InteractionUiInterface } from "../interaction/ui-interface.ts";
import { createFloatWin, type FloatWin } from "../../app/ui/menu-window.ts";
import { mountColorWheel, type ColorWheelHandle } from "../../app/ui/color-wheel.ts";
import type { AdapterPart } from "./part.ts";

/** 点了一格颜色的色块：取色面板指着这一格（开着就换成指它，没开就开）。 */
export function pointColorPanel(host: { set(group: string, key: string, value: string | number | boolean): void }, f: { readonly group: string; readonly key: string }): void {
  host.set(COLOR_PANEL_GROUP, COLOR_PANEL_TARGET_KEY, colorTarget(f.group, f.key));
}

type Pos = Parameters<Parameters<typeof createFloatWin>[0]["store"]["set"]>[1];
/** 现在接着的那一份适配器。 */
interface Current { pick(hex: string): void; place(): Pos | null; moved(p: Pos): void }
let win: { readonly fw: FloatWin; readonly wheel: ColorWheelHandle; readonly none: HTMLElement; cur: Current | null; onClosed: (() => void) | null } | null = null;
function windowOnce(): NonNullable<typeof win> {
  if (win) return win;
  const fw = createFloatWin({ id: "color", title: "颜色", bodyClass: "color-panel-body", winClass: "color-panel-win",
    store: { get: () => win?.cur?.place() ?? null, set: (_id, p) => win?.cur?.moved(p) }, onOpenChange: (o) => { if (!o) win?.onClosed?.(); } });
  const wheel = mountColorWheel(fw.body, { getColor: () => "#000000", onPick: (hex) => win?.cur?.pick(hex) });
  const none = document.createElement("div"); none.className = "color-panel-none"; none.textContent = "现在没有可以改的颜色"; none.hidden = true;
  fw.body.append(none);
  win = { fw, wheel, none, cur: null, onClosed: null };
  return win;
}

/** beside = 第一次打开时窗摆在谁的左边（右上角那一列）；人拖过之后照拖到的位置。 */
export function colorPanelPart(d: { readonly ui: InteractionUiInterface; readonly beside: HTMLElement }): AdapterPart {
  const { ui } = d, tc = ui.cursor();
  /** 正在照 display 开关窗：这时窗报的「关了」不是人点的。 */
  let syncing = false;
  const cur: Current = {
    pick: (hex) => { const f = ui.display.colorPanel?.field; if (f) ui.set(f.group, f.key, hex); },
    place: () => ui.display.places[COLOR_WINDOW] ?? null,
    moved: (p) => { ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(COLOR_WINDOW, "left"), p.left); ui.set(WINDOW_PLACE_GROUP, windowPlaceKey(COLOR_WINDOW, "top"), p.top); },
  };
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("colorPanel")) return;
      const o = ui.display.colorPanel;
      if (!o) {
        if (win?.fw.isOpen() && win.cur === cur) { syncing = true; win.fw.close(); syncing = false; }
        return;
      }
      const w = windowOnce();
      w.cur = cur; w.onClosed = () => { if (!syncing && ui.display.colorPanel) ui.act(COLOR_WINDOW); };   // 人点了窗上的 × = 交回开关这扇窗的动作
      w.fw.setTitle(o.field ? o.field.def.label : "颜色");
      w.fw.body.classList.toggle("is-empty", o.field === null);
      w.none.hidden = o.field !== null;
      if (o.field) w.wheel.setColor(String(o.field.value));
      if (!w.fw.isOpen()) { syncing = true; w.fw.open(d.beside, "beside"); syncing = false; }
      w.fw.clamp();
    },
    close() {
      tc.close();
      if (win && win.cur === cur) { win.cur = null; win.onClosed = null; if (win.fw.isOpen()) win.fw.close(); }
    },
  };
}
