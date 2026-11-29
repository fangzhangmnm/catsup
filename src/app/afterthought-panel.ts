// src/app/afterthought-panel.ts —— 落定后改参数的小窗（第四十一刀「底座补齐」第四样；施工单 ai-docs/20261121-big-knife-workorder.md 最后一节）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 样子 = 老页面右下那一块的「刚才：」（src/app/vcb.ts 画参数会话的那一段）：一行标题「刚才：<这一步叫什么>」+ 每个字段一个现成的 field-control 零件。
// 它是下游（user 1.709 / 1.710：界面不「拿东西」）：
//   · 要画什么只看底座状态里的 after（底座落定后问工具一次 afterthought 放进去）；开底座的账，账上有 after 才重画。
//   · 改了一个值 = 交给底座的 changeAfterthought（撤掉刚才那一步、换参数重做一步都是底座的事），自己不存、不碰文档。
// 和工具选项那一条住同一个右下小窗（#vcb）：小窗里的几段全藏着 = 小窗也藏（两段各自按这一条算）。正在就地打字时不重画（照老的 fieldEditing）。
import { fieldControl, fieldEditing } from "./ui/field-control.ts";
import type { UiPart } from "./ui-sync.ts";
import type { ToolBase } from "../interface/tools/base.ts";

export interface AfterthoughtPanelDeps {
  /** 画这一块的地方（index.html 的 #afterStrip）。 */
  readonly root: HTMLElement;
  /** 装它的右下小窗（#vcb）。 */
  readonly panel: HTMLElement;
  readonly base: Pick<ToolBase, "state" | "cursor" | "changeAfterthought">;
}

export function afterthoughtPart(d: AfterthoughtPanelDeps): UiPart {
  const { root, panel, base } = d;
  const tc = base.cursor();
  const render = (): void => {
    const a = base.state.after;
    root.hidden = !a;
    panel.hidden = Array.from(panel.children).every((c) => (c as HTMLElement).hidden);
    if (!a) { root.replaceChildren(); return; }
    if (fieldEditing(root)) return;   // 正在就地打字：不重画
    const head = document.createElement("div");
    head.className = "vcb-params-title";
    head.textContent = `刚才：${a.title}`;
    root.replaceChildren(head);
    for (const f of a.fields) root.appendChild(fieldControl(f.def, a.values[f.key], (v) => base.changeAfterthought(f.key, v)));
  };
  render();
  return {
    sync() { if (tc.take()?.has("after")) render(); },
    close() { tc.close(); },
  };
}
