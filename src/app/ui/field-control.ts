// field-control.ts —— 一个参数的控件（枚举 → 下拉标准件；数值 → − 值 +；开关 → 一颗亮 / 灭的钮，字 = 选项名；颜色 → 一块色块，点了交给宿主开取色面板）。底部选项条（context-bar.ts）和参数小窗（vcb.ts）共用，
// 两处画法一致、不各抄一份。触屏友好：数值用 − / + 不弹软键盘；要精确就点数值就地打字（2026-10-28 起，带单位也行）。created 2026-10-25 by Claude Opus 5.5（从 context-bar.ts 抽出）
import { createSelectField } from "./select-field.ts";
/** 带分类、能展开收起的下拉（界面零件库 0.9.2 的 select-field；视图设置的「画风」「模拟屏幕」两格用；2026-12-14 user：「因为屏幕和画风解耦所以屏也需要category……做一个深模块」）。
 *  弹层的一生（挂 body、点外面关、Esc、钳视口）归库的 popup-menu：它不在三维的「开着的菜单的名册」（open-menus.ts）里，点画布关弹层的那一下画布照样收到。 */
export { createSelectField as createTreeSelectField, type SelectItem as TreeSelectItem } from "@internal/workbench-elements";
import type { FieldDef as ParamFieldDef, OptionValue as ParamValue } from "../../controller/tool-options.ts";   // 11-26 小刀「改工具选项的那一条界面」：这一份进了新的线，类型和单位改从新的线里那一份拿（统筹定，Claude Opus 5.5）
import { formatQuantity, nudgeQuantity, parseQuantity, readoutQuantity } from "../../controller/units.ts";
import { showNotice } from "./notice.ts";
import { createHSlider, DRAGGING_CLASS } from "./hslider.ts";
import { curveControl, EDITOR_DRAGGING, rampControl } from "./curve-ramp-field.ts";
import { stopColorOf } from "../../controller/curve-ramp-values.ts";

/** 这一片里有字段正在打字，滑条、曲线、色带正在拖（宿主重画前问一下：重画会把输入框换掉、打到一半的字就没了）。 */
export const fieldEditing = (root: HTMLElement): boolean => !!root.querySelector(`.strip-input, .strip-text:focus, .hslider.${DRAGGING_CLASS}, ${EDITOR_DRAGGING}`);   // 文字框（.strip-text）常驻，有焦点才算正在打字

/** 返回一个 `<label class="strip-field">`：标签 + 控件；值变了调 onChange（受控：宿主改完值重画）。
 *  opts.zero = 数值那格在 + 后面多一颗「0」= 一键归零（马后炮用；2026-12-03 user「马后炮除了+-之外还有一个一键归零按钮」）；0 不在这一格的范围里 = 不出。
 *  opts.pickColor = 颜色那格的色块被点了（绘制工单第 24 刀，2026-12-12）：这一格自己不改值，宿主去开取色面板、让它指着这一格；没给 = 色块点不动。 */
export function fieldControl(def: ParamFieldDef, value: ParamValue, onChange: (v: ParamValue) => void, opts: { readonly zero?: boolean; readonly pickColor?: () => void } = {}): HTMLElement {
  if (def.kind === "color") {   // 颜色 = 标签 + 一块色块（照现在的值涂）；点色块 = 交给宿主（取色面板指着这一格）
    const wrap = document.createElement("span"); wrap.className = "strip-field strip-field-color";
    const lab = document.createElement("span"); lab.className = "strip-label"; lab.textContent = def.label;
    const b = document.createElement("button"); b.type = "button"; b.className = "strip-color-swatch"; b.style.background = String(value); b.dataset.color = String(value);
    b.title = `${def.label}：${String(value)}${opts.pickColor ? "（点一下在取色面板里改）" : ""}`; b.setAttribute("aria-label", `${def.label}：${String(value)}`);
    if (opts.pickColor) { const pick = opts.pickColor; b.addEventListener("click", () => pick()); } else b.disabled = true;
    wrap.append(lab, b);
    return wrap;
  }
  if (def.kind === "curve" || def.kind === "ramp") {   // 曲线、色带（绘制工单第 76 刀）：一块比一行高的编辑器，占满标签和控件两列，自己不带标签（名字给读屏）
    const wrap = document.createElement("div"); wrap.className = "strip-field strip-field-tall";
    if (def.kind === "curve") { wrap.append(curveControl(def.label, String(value), onChange, def.accent)); return wrap; }
    // 点着的那个色标的颜色 = 一格颜色；一个都没点着 = 色块点不动
    const color = stopColorOf(value);
    wrap.append(rampControl(def.label, String(value), onChange), fieldControl({ kind: "color", label: "色标颜色", def: "#000000", scope: "session" }, color ?? "transparent", () => {}, color !== null && opts.pickColor ? { pickColor: opts.pickColor } : {}));
    return wrap;
  }
  if (def.kind === "text") {   // 文字（2026-12-07，物件设置窗口的名字）：一个常驻的框；回车 / 点别处 = 定（和原来不一样才交回），Esc = 不改
    const wrap = document.createElement("label"); wrap.className = "strip-field strip-field-text";
    const lab = document.createElement("span"); lab.className = "strip-label"; lab.textContent = def.label;
    const inp = document.createElement("input"), was = String(value);
    inp.type = "text"; inp.className = "strip-text"; inp.value = was; inp.autocomplete = "off"; inp.spellcheck = false; inp.setAttribute("enterkeyhint", "done"); inp.setAttribute("aria-label", def.label);
    if (def.placeholder) inp.placeholder = def.placeholder;
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); inp.value = was; inp.blur(); } });
    inp.addEventListener("blur", () => { if (inp.value !== was) onChange(inp.value); });
    wrap.append(lab, inp);
    return wrap;
  }
  if (def.kind === "bool") {   // 开关 = 一颗钮：字 = 选项名、亮 = 开（以前「标签 + 开 / 关钮」两格；user 10-30「空间利用率有问题」）
    const on = !!value, b = document.createElement("button");
    b.type = "button"; b.className = "strip-toggle" + (on ? " on" : ""); b.textContent = def.label; b.setAttribute("aria-pressed", on ? "true" : "false"); b.title = `${def.label}：${on ? "开着（点一下关）" : "关着（点一下开）"}`;
    b.addEventListener("click", () => onChange(!on));
    return b;
  }
  // 每一档都有图标的几选一（2026-12-02 UX 表第 43 件，user「框和自动换成下拉的icons」）：只露图标的下拉，名字进提示、不写在旁边
  if (def.kind === "enum" && def.values.every((v) => v.icon)) {
    const cur = String(value), sel = createSelectField({ className: "strip-select icons-only", ariaLabel: def.label, items: () => def.values.map((v) => ({ value: v.id, label: v.label, icon: v.icon!, hint: `${def.label}：${v.label}${v.hint ? `——${v.hint}` : ""}`, ...(v.disabled ? { disabled: true } : {}) })), value: () => cur, onChange: (v) => onChange(v), popup: "iconRow" });   // 点开 = 一横排图标格子（2026-12-03 user「太宽了，能不能一横排icon」）
    return sel.el;
  }
  const wrap = document.createElement(def.kind === "number" ? "span" : "label");   // 数值那格里有三颗钮 + 就地输入框：不用 <label>（点标签会去按第一颗钮）
  wrap.className = "strip-field";
  const lab = document.createElement("span"); lab.className = "strip-label"; lab.textContent = def.label; wrap.appendChild(lab);
  switch (def.kind) {
    case "enum": {
      const cur = String(value);
      const sel = createSelectField({ className: "strip-select", ariaLabel: def.label, items: () => def.values.map((v) => ({ value: v.id, label: v.label, ...(v.group ? { group: v.group } : {}), ...(v.disabled ? { hint: v.disabled, disabled: true } : v.hint ? { hint: v.hint } : {}) })), value: () => cur, onChange: (v) => onChange(v) });
      wrap.appendChild(sel.el);
      break;
    }
    case "number": {
      // 物理量（def.quantity）：值存 SI，显示 / − + / 打字全走 units.ts（user 10-28「都单位和用户选择单位对齐」「你可以输入其他单位文本框能接住」）
      const box = document.createElement("span"); box.className = "strip-number";
      const num = Number(value), q = def.quantity;
      const decimals = (String(def.step).split(".")[1] ?? "").length;
      const clampSI = (x: number): number => Math.min(def.max, Math.max(def.min, x));
      const clamp = (x: number): number => clampSI(+x.toFixed(decimals));
      const next = (d: 1 | -1): number => (q ? clampSI(nudgeQuantity(num, d, q, def.step)) : clamp(num + d * def.step));
      const mk = (t: string, d: 1 | -1): HTMLButtonElement => { const b = document.createElement("button"); b.type = "button"; b.className = "strip-step"; b.textContent = t; b.addEventListener("click", () => onChange(next(d))); return b; };
      // 钮面 = 读数（取整过的前面带「~」，照 SketchUp；units.ts readoutQuantity，2026-12-02 user「无理数就用~，不要一堆小数点」）；点开打字的框里 = 精确值
      const shown = q ? formatQuantity(num, q) : `${num}${def.unit ?? ""}`, face = q ? readoutQuantity(num, q) : shown;
      // 点数值 = 就地打字（回车 / 点别处 = 定；Esc = 不改）：什么单位都接，看不懂 = 提示一句、留着让人改
      const val = document.createElement("button"); val.type = "button"; val.className = "strip-value"; val.textContent = face; val.title = `${shown}（点一下输入，可以带单位）`;
      val.addEventListener("click", (ev) => {
        ev.preventDefault();
        const inp = document.createElement("input");
        inp.type = "text"; inp.className = "strip-input"; inp.value = shown; inp.setAttribute("inputmode", "decimal"); inp.setAttribute("enterkeyhint", "done"); inp.autocomplete = "off"; inp.spellcheck = false;
        inp.setAttribute("aria-label", def.label);
        let done = false;
        const finish = (commit: boolean): void => {
          if (done) return;
          if (commit && inp.value.trim() !== shown) {
            const t = inp.value.trim(), r = q ? parseQuantity(t, q) : Number(t.replace(def.unit ?? "", "").trim());
            const v = typeof r === "number" ? r : NaN;
            if (!Number.isFinite(v)) { showNotice({ id: "field-entry", text: typeof r === "object" ? r.error : `看不懂「${t}」`, level: "warning" }); inp.classList.add("bad"); inp.select(); return; }
            done = true; inp.replaceWith(val); onChange(q ? clampSI(v) : clamp(v)); return;
          }
          done = true; inp.replaceWith(val);
        };
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); } });
        inp.addEventListener("blur", () => finish(true));
        val.replaceWith(inp); inp.focus(); inp.select();
      });
      if (def.slider) {   // 横滑条 · 数值（照旧点了打字）：拖着时这一格自己改数字，宿主等松手再重画
        wrap.classList.add("has-slider");
        const face2 = (v: number): string => (q ? readoutQuantity(v, q) : `${v}${def.unit ?? ""}`);
        box.append(createHSlider({ min: def.min, max: def.max, step: def.step, ariaLabel: def.label, value: num, ...(def.slider.colors ? { colors: def.slider.colors } : {}), readout: face2, onMove: (v) => { val.textContent = face2(v); }, onInput: onChange }), val);
      } else box.append(mk("−", -1), val, mk("+", 1));
      if (opts.zero && def.min <= 0 && def.max >= 0) {
        const z = document.createElement("button"); z.type = "button"; z.className = "strip-step strip-zero"; z.textContent = "0"; z.title = `${def.label}归零`;
        z.disabled = num === 0; z.addEventListener("click", () => onChange(0));
        box.appendChild(z);
      }
      wrap.appendChild(box);
      break;
    }
  }
  return wrap;
}
