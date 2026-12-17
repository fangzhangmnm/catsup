// 预制块「横滑条」：滑条 · 数值（点了能打字）· 归零。声明里点名 control: { name: "slider" }（2026-12-15 user：「图层的透明度也应该用滑块」）。
// created 2026-12-16 by Claude Fable 5.2（画法照原来的 field-control.ts）。拖着的时候这一块自己照手上的值画，外面来的值等松手再照着画。
import type { NumberOption } from "../../../controller/tool-options.ts";
import type { FieldControl } from "./contract.ts";
import { createHSlider, type HSlider } from "../hslider.ts";
import { labeledField, numberFace, readout, zeroButton } from "./number-face.ts";

export const slider: FieldControl<"number"> = {
  name: "slider", kind: "number", layout: "row", labeled: true,
  mount(host) {
    const { wrap, label } = labeledField("span", "has-slider");
    const box = document.createElement("span"); box.className = "strip-number";
    let def!: NumberOption, num = 0, hs: HSlider | null = null, shape = "";
    const commit = (v: number): void => host.emit(v, false);
    const face = numberFace({ def: () => def, value: () => num, commit });
    box.append(face.el);
    const zero = zeroButton(box, commit);
    wrap.appendChild(box);
    return { el: wrap, get keyboard() { return hs?.keyboard; }, dispose() {}, update(d, value, state) {
      def = d; label.textContent = state.label;
      const colors = state.choice.colors, s = JSON.stringify([d.min, d.max, d.step, colors ?? null, state.label]);
      if (s !== shape || !hs) {   // 范围、刻度、轨道的颜色变了 = 换一根滑条
        shape = s; num = Number(value);
        const next = createHSlider({ min: d.min, max: d.max, step: d.step, ariaLabel: state.label, value: num, ...(colors ? { colors } : {}), readout: (v) => readout(def, v),
          onInput: (v, changing) => { num = v; face.render(); host.emit(v, changing); } });
        if (hs) hs.el.replaceWith(next.el); else box.prepend(next.el);
        hs = next;
      } else if (!hs.dragging()) { num = Number(value); hs.set(num); }
      face.render(); zero.set(d, num, !!state.choice.zero);
    } };
  },
};
