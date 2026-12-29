// 开关的三块预制块：「开关钮」（一颗亮 / 灭的钮，字 = 选项名；开关默认的那一块）、「勾选框」（窗里一行一个）、「图标开关」（字段条上带图标的开关）。
// created 2026-12-16 by Claude Fable 5.2（画法照原来的 field-control.ts、section-pane.ts 的 checkbox、field-strip.ts 的 iconToggle）。
import { uiText } from "../../../controller/ui-language.ts";
import type { FieldControl } from "./contract.ts";
import { iconHtml } from "../icon.ts";

const button = (cls: string): HTMLButtonElement => { const b = document.createElement("button"); b.type = "button"; b.className = cls; return b; };

/** 一颗钮：字 = 选项名、亮 = 开（以前「标签 + 开 / 关钮」两格；user 10-30「空间利用率有问题」）。 */
export const toggle: FieldControl<"bool"> = {
  name: "toggle", kind: "bool", layout: "row", labeled: true,
  mount(host) {
    const b = button("strip-toggle"); let on = false;
    b.addEventListener("click", () => host.emit(!on, false));
    return { el: b, dispose() {}, update(_d, value, state) {
      on = !!value; b.classList.toggle("on", on); b.textContent = state.label; b.setAttribute("aria-pressed", on ? "true" : "false"); b.title = `${state.label}：${on ? "开着（点一下关）" : "关着（点一下开）"}`;
    } };
  },
};
/** 勾选框：一个小方块，勾着 = 实心带勾。名字由容器写在旁边。 */
export const checkbox: FieldControl<"bool"> = {
  name: "checkbox", kind: "bool", layout: "row", labeled: false,
  mount(host) {
    const b = button("inspector-check"); let on: boolean | null = null;
    b.setAttribute("role", "checkbox");
    b.addEventListener("click", (e) => { e.stopPropagation(); host.emit(!on, false); });
    return { el: b, dispose() {}, update(_d, value, state) {
      const now = value === true;
      if (now !== on) { on = now; b.classList.toggle("is-on", on); b.innerHTML = on ? iconHtml("check") : ""; }
      b.setAttribute("aria-checked", String(on)); b.setAttribute("aria-label", state.label); b.title = `${state.label}：${on ? uiText("开着", "On") : uiText("关着", "Off")}`;
    } };
  },
};
/** 图标开关：声明带图标的开关在字段条上的样子（拾取 点 / 边 / 面，user 10-28 夜「最好换成icon」）；名字进提示。 */
export const iconToggle: FieldControl<"bool"> = {
  name: "icon_toggle", kind: "bool", layout: "row", labeled: true,
  mount(host) {
    const b = button("strip-icon-toggle"); let on = false, icon = "";
    b.addEventListener("click", () => host.emit(!on, false));
    return { el: b, dispose() {}, update(d, value, state) {
      on = value === true; b.classList.toggle("on", on); b.title = `${state.label}：${on ? uiText("开着", "On") : uiText("关着", "Off")}`; b.setAttribute("aria-pressed", on ? "true" : "false");
      if ((d.icon ?? "") !== icon) { icon = d.icon ?? ""; b.innerHTML = icon ? iconHtml(icon) : ""; }
    } };
  },
};
