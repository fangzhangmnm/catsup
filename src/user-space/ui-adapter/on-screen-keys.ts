// src/user-space/ui-adapter/on-screen-keys.ts —— ☰ 下面那一行屏幕上的键：把 display.shiftKey 翻成界面小部件「屏幕上的键」（src/app/ui/on-screen-key-row.ts）的输入。
// created 2026-12-11 by Claude Opus 5.5。user 12-11：「shift右边再加一个...键，用来弹右键菜单，这个和shift都是只有触屏的时候才会有的」
//   「啊，shift和右键不是在工具条里面，而是汉堡下面挂这两个钮」。Shift 钮以前在 toolbar.ts（左栏最下面一格），这次搬过来。
// · Shift 钮：display.shiftKey 有才露（user 12-11「也只有在工具支持的时候才有，上面的语义要跟着工具的shift的语义换」），小字 = 这一刻 Shift 的意思；
//   按住、松开交给 holdKey，不经交互内核。
// · 「…」钮：右键音位（golden 输入模块的定义第六节，右键的昵称就是【...】），哪把工具里都有意思，给了 tapKey 就常露；点了交给 tapKey，不经交互内核的 act。
// · 给不给 holdKey、tapKey 由壳照「这台设备有没有触屏」定（硬件驱动层的 hasTouchScreen），这里不认设备。两个都没给 = 这一行一直藏着。
import type { InteractionUiInterface } from "../interaction/ui-interface.ts";
import { mountOnScreenKeyRow } from "../../app/ui/on-screen-key-row.ts";
import type { AdapterPart } from "./part.ts";

const SHIFT = "shift", MENU = "menu";

export function onScreenKeysPart(ui: InteractionUiInterface, el: HTMLElement, holdKey?: (key: "shift", down: boolean) => void, tapKey?: (key: "menu") => void): AdapterPart {
  const tc = ui.cursor();
  // 按着的时候钮不藏（界面小部件的规矩：松开只来自手指）；这一刻 Shift 没有意思（起了一个不读 Shift 的手势）= 钮上只写键名，不留上一刻的意思（2026-12-11）。
  let held = false;
  const row = mountOnScreenKeyRow(el, { hold: (id, down) => { if (id !== SHIFT) return; held = down; holdKey?.("shift", down); push(); }, tap: (id) => { if (id === MENU) tapKey?.("menu"); } });
  function push(): void {
    const s = ui.display.shiftKey;
    row.set({
      ...(holdKey && s ? { hold: { id: SHIFT, label: s.does, icon: "key-shift", title: `按住 = Shift：${s.does}` } }
        : holdKey && held ? { hold: { id: SHIFT, label: "Shift", icon: "key-shift", title: "按着 Shift：这一下里 Shift 没有意思，松开之后照工具藏起来" } } : {}),
      ...(tapKey ? { tap: { id: MENU, label: "右键", icon: "more", title: "点一下 = 右键（在最后点过的地方弹菜单；手势里和右键一样）" } } : {}),
    });
  }
  push();
  return {
    sync() { const f = tc.take(); if (f && !f.has("shiftKey")) return; push(); },
    close() { tc.close(); row.close(); },
  };
}
