// src/app/ui/field-controls/number-face.ts —— 数值的两块预制块（步进、横滑条）共用的三样：读数那颗钮（点了就地打字）、夹和挪一格的算术、归零钮。
// created 2026-12-16 by Claude Fable 5.2（从 field-control.ts 的数值那一支拆出来，画法不变）。
// 物理量（def.quantity）：值存 SI，显示 / − + / 打字全走 units.ts（user 10-28「都单位和用户选择单位对齐」「你可以输入其他单位文本框能接住」）。
import type { NumberOption } from "../../../controller/tool-options.ts";
import { formatQuantity, nudgeQuantity, parseQuantity, readoutQuantity } from "../../../controller/units.ts";
import { showNotice } from "../notice.ts";

const clampSI = (d: NumberOption, x: number): number => Math.min(d.max, Math.max(d.min, x));
const clampStep = (d: NumberOption, x: number): number => clampSI(d, +x.toFixed((String(d.step).split(".")[1] ?? "").length));
/** 往上 / 往下一格。 */
export const nudged = (d: NumberOption, num: number, dir: 1 | -1): number => (d.quantity ? clampSI(d, nudgeQuantity(num, dir, d.quantity, d.step)) : clampStep(d, num + dir * d.step));
/** 精确值（点开打字的框里）。 */
const exact = (d: NumberOption, num: number): string => (d.quantity ? formatQuantity(num, d.quantity) : `${num}${d.unit ?? ""}`);
/** 读数（取整过的前面带「~」，照 SketchUp；2026-12-02 user「无理数就用~，不要一堆小数点」）。 */
export const readout = (d: NumberOption, num: number): string => (d.quantity ? readoutQuantity(num, d.quantity) : `${num}${d.unit ?? ""}`);

export interface NumberFace { readonly el: HTMLElement; /** 照现在的声明和值重写钮面（正在打字 = 框不动，定了之后钮面是新的）。 */ render(): void }
/** 读数那颗钮：钮面 = 读数；点了 = 就地打字（回车 / 点别处 = 定；Esc = 不改），什么单位都接，看不懂 = 提示一句、留着让人改。 */
export function numberFace(o: { def(): NumberOption; value(): number; commit(v: number): void }): NumberFace {
  const val = document.createElement("button"); val.type = "button"; val.className = "strip-value";
  const render = (): void => { const d = o.def(), n = o.value(); val.textContent = readout(d, n); val.title = `${exact(d, n)}（点一下输入，可以带单位）`; };
  val.addEventListener("click", (ev) => {
    ev.preventDefault();
    const d = o.def(), q = d.quantity, shown = exact(d, o.value());
    const inp = document.createElement("input");
    inp.type = "text"; inp.className = "strip-input"; inp.value = shown; inp.setAttribute("inputmode", "decimal"); inp.setAttribute("enterkeyhint", "done"); inp.autocomplete = "off"; inp.spellcheck = false;
    inp.setAttribute("aria-label", d.label);
    let done = false;
    const finish = (commit: boolean): void => {
      if (done) return;
      if (commit && inp.value.trim() !== shown) {
        const t = inp.value.trim(), r = q ? parseQuantity(t, q) : Number(t.replace(d.unit ?? "", "").trim());
        const v = typeof r === "number" ? r : NaN;
        if (!Number.isFinite(v)) { showNotice({ id: "field-entry", text: typeof r === "object" ? r.error : `看不懂「${t}」`, level: "warning" }); inp.classList.add("bad"); inp.select(); return; }
        done = true; inp.replaceWith(val); o.commit(q ? clampSI(d, v) : clampStep(d, v)); return;
      }
      done = true; inp.replaceWith(val);
    };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); } });
    inp.addEventListener("blur", () => finish(true));
    val.replaceWith(inp); inp.focus(); inp.select();
  });
  return { el: val, render };
}

/** 归零钮（2026-12-03 user「马后炮除了+-之外还有一个一键归零按钮」）：容器要了、0 在这一格的范围里才在 box 里。 */
export function zeroButton(box: HTMLElement, commit: (v: number) => void): { set(d: NumberOption, num: number, wanted: boolean): void } {
  const z = document.createElement("button"); z.type = "button"; z.className = "strip-step strip-zero"; z.textContent = "0";
  z.addEventListener("click", () => commit(0));
  return { set(d, num, wanted) {
    const on = wanted && d.min <= 0 && d.max >= 0;
    if (on && z.parentElement !== box) box.appendChild(z); else if (!on) z.remove();
    z.title = `${d.label}归零`; z.disabled = num === 0;
  } };
}
/** 标签 + 一格控件的壳（.strip-field）。 */
export function labeledField(tag: "span" | "label", cls = ""): { readonly wrap: HTMLElement; readonly label: HTMLElement } {
  const wrap = document.createElement(tag); wrap.className = `strip-field${cls ? ` ${cls}` : ""}`;
  const label = document.createElement("span"); label.className = "strip-label"; wrap.appendChild(label);
  return { wrap, label };
}
