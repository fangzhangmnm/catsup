// 预制块「下拉」（几选一默认的那一块）和「图标下拉」（只露图标的下拉：名字进提示、不写在旁边；点开 = 一横排图标格子。声明里点名 control: { name: "icon_select" }）。
// created 2026-12-16 by Claude Fable 5.2（画法照原来的 field-control.ts；2026-12-02 UX 表第 43 件 user「框和自动换成下拉的icons」，12-03「太宽了，能不能一横排icon」）。
import type { EnumOption } from "../../../controller/tool-options.ts";
import type { FieldControl } from "./contract.ts";
import { createSelectField } from "../select-field.ts";
import { labeledField } from "./number-face.ts";

export const select: FieldControl<"enum"> = {
  name: "select", kind: "enum", layout: "row", labeled: true,
  mount(host) {
    const { wrap, label } = labeledField("label");
    let def: EnumOption | null = null, cur = "";   // 下拉挂上那一下就来问档位，声明要等第一次 update 才有
    const sel = createSelectField({ className: "strip-select", items: () => (def?.values ?? []).map((v) => ({ value: v.id, label: v.label, ...(v.group ? { group: v.group } : {}), ...(v.disabled ? { hint: v.disabled, disabled: true } : v.hint ? { hint: v.hint } : {}) })),
      value: () => cur, onChange: (v) => host.emit(v, false) });
    wrap.appendChild(sel.el);
    return { el: wrap, dispose: () => sel.dispose(), update(d, value, state) { def = d; cur = String(value); label.textContent = state.label; sel.el.setAttribute("aria-label", state.label); sel.refresh(); } };
  },
};
export const iconSelect: FieldControl<"enum"> = {
  name: "icon_select", kind: "enum", layout: "row", labeled: false,
  mount(host) {
    let def: EnumOption | null = null, cur = "";
    const sel = createSelectField({ className: "strip-select icons-only", popup: "iconRow", value: () => cur, onChange: (v) => host.emit(v, false),
      items: () => (def?.values ?? []).map((v) => ({ value: v.id, label: v.label, ...(v.icon ? { icon: v.icon } : {}), hint: `${def!.label}：${v.label}${v.hint ? `——${v.hint}` : ""}`, ...(v.disabled ? { disabled: true } : {}) })) });
    return { el: sel.el, dispose: () => sel.dispose(), update(d, value, state) { def = d; cur = String(value); sel.el.setAttribute("aria-label", state.label); sel.refresh(); } };
  },
};
