// 预制块「步进」：− 值 +（数值默认的那一块）。触屏友好：不弹软键盘；要精确就点数值就地打字。created 2026-12-16 by Claude Fable 5.2（画法照原来的 field-control.ts）
import type { NumberOption } from "../../../controller/tool-options.ts";
import type { FieldControl } from "./contract.ts";
import { labeledField, nudged, numberFace, zeroButton } from "./number-face.ts";

export const stepper: FieldControl<"number"> = {
  name: "stepper", kind: "number", layout: "row", labeled: true,
  mount(host) {
    const { wrap, label } = labeledField("span");   // 里面有三颗钮 + 就地输入框：不用 <label>（点标签会去按第一颗钮）
    const box = document.createElement("span"); box.className = "strip-number";
    let def!: NumberOption, num = 0;
    const commit = (v: number): void => host.emit(v, false);
    const face = numberFace({ def: () => def, value: () => num, commit });
    const mk = (t: string, d: 1 | -1): HTMLButtonElement => { const b = document.createElement("button"); b.type = "button"; b.className = "strip-step"; b.textContent = t; b.addEventListener("click", () => commit(nudged(def, num, d))); return b; };
    box.append(mk("−", -1), face.el, mk("+", 1));
    const zero = zeroButton(box, commit);
    wrap.appendChild(box);
    return { el: wrap, dispose() {}, update(d, value, state) { def = d; num = Number(value); label.textContent = state.label; face.render(); zero.set(d, num, !!state.choice.zero); } };
  },
};
