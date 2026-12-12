// src/user-space/ui-adapter/toolbar.ts —— 左栏：把 display.rail、display.shortcutTool 翻成界面小部件「工具栏」（src/app/ui/tool-rail.ts）的输入；点了一项 = act(项的 id)。
// created 2026-12-02 by Claude Fable 5.2（UX 表第 34 件）。同日改成只做翻译：哪一格露着、用过才长出来、「…」、小三角都归界面小部件
//   （user 12-02：「用完才长出来就是这个控件的核心逻辑」）；这里知道的只有接口上的词怎么对到控件的词：
//   手上的模式工具（held）= 实心，进着的快捷工具（shortcut）= 空心，项的 children = 一格装一组；进着的快捷工具放在末尾固定的一格（UX 表第 40 件）。
// 屏幕上的 Shift 钮（2026-12-11；user：「可以在工具栏上面加一个钮，正好左手大拇指在上面，可以当作shift键」「也只有在工具支持的时候才有，上面的语义要跟着工具的shift的语义换」）：
//   display.shiftKey 有 = 栏最下面露一格「按住才算」的钮，小字 = 这一刻 Shift 的意思；按住、松开交给 holdKey（壳接到输入模块的屏幕上的修饰键），不经交互内核。
import type { InteractionActionItem, InteractionUiInterface } from "../interaction/ui-interface.ts";
import { mountToolRail, type ToolRailItem } from "../../app/ui/tool-rail.ts";
import type { AdapterPart } from "./part.ts";

const itemOf = (it: InteractionActionItem, withKey = true): ToolRailItem => ({
  id: it.id, label: it.label,
  ...(it.icon ? { icon: it.icon } : {}),
  ...(withKey && it.hint ? { key: it.hint } : {}),   // 左栏的项的 hint = 同一个工具类型的键（交互内核从键表查的）
  ...(it.state === "held" ? { look: "solid" as const } : it.state === "shortcut" ? { look: "hollow" as const } : {}),
  ...(it.disabled ? { disabled: it.disabled } : {}),
  ...(it.children ? { members: it.children.map((c) => itemOf(c)) } : {}),
});

/** 屏幕上的 Shift 钮那一格的 id（交回 holdKey 时认它）。 */
const SHIFT_HOLD = "hold.shift";

export function toolbarPart(ui: InteractionUiInterface, el: HTMLElement, holdKey?: (key: "shift", down: boolean) => void): AdapterPart {
  const tc = ui.cursor();
  const rail = mountToolRail(el, (id) => ui.act(id), undefined, (id, down) => { if (id === SHIFT_HOLD) holdKey?.("shift", down); });
  const push = (): void => {
    const shortcut = ui.display.shortcutTool;
    rail.set({
      groups: ui.display.rail.map((g) => ({ id: g.id, pinned: g.pinned.map((x) => itemOf(x)), pool: g.pool.map((x) => itemOf(x)), budget: g.budget, room: g.room, fill: g.fill })),
      // user 11-30：「如果在临时快捷工具的时候，左栏下面会有一个图标显示是哪个快捷工具。可以用文字。但是要方块，和图标一样大。这样永远有一个高亮。也可以点左栏取消退出快捷工具」
      // 12-02 改：没进快捷工具时这一格不画、不占位（user「剩下的空也修，有了快捷工具才长出来」）
      ...(shortcut ? { tail: { ...itemOf(shortcut, false), look: "hollow" as const, title: `快捷工具：${shortcut.label}（点一下 = 退出）` } } : {}),
      ...(holdKey && ui.display.shiftKey ? { hold: { id: SHIFT_HOLD, label: ui.display.shiftKey.does, icon: "key-shift", title: `按住 = Shift：${ui.display.shiftKey.does}` } } : {}),
    });
  };
  push();
  return {
    sync() {
      const f = tc.take();
      if (f && !f.has("rail") && !f.has("shortcutTool") && !f.has("shiftKey")) return;
      push();
    },
    close() { tc.close(); rail.close(); },
  };
}
