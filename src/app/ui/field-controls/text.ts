// 预制块「文字」：一个常驻的框；回车 / 点别处 = 定（和原来不一样才交），Esc = 不改。2026-12-07，物件设置窗口的名字。
// created 2026-12-16 by Claude Fable 5.2（画法照原来的 field-control.ts）。正在打字的时候外面来的值不盖框里的字。
import type { FieldControl } from "./contract.ts";
import { labeledField } from "./number-face.ts";

export const text: FieldControl<"text"> = {
  name: "text", kind: "text", layout: "row", labeled: true,
  mount(host) {
    const { wrap, label } = labeledField("label", "strip-field-text");
    const inp = document.createElement("input"); let was = "";
    inp.type = "text"; inp.className = "strip-text"; inp.autocomplete = "off"; inp.spellcheck = false; inp.setAttribute("enterkeyhint", "done");
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); inp.value = was; inp.blur(); } });
    inp.addEventListener("blur", () => { if (inp.value !== was) host.emit(inp.value, false); });
    wrap.appendChild(inp);
    return { el: wrap, dispose() {}, update(d, value, state) {
      was = String(value); label.textContent = state.label; inp.setAttribute("aria-label", state.label); inp.placeholder = d.placeholder ?? "";
      if (document.activeElement !== inp) inp.value = was;
    } };
  },
};
