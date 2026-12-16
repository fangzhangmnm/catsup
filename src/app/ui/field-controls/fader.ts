// 预制块「竖推子」：数值的另一块，推子组（模式工具的推子组 = 大推子，用语规范 H34）里一根。容器（ui-adapter/faders.ts）换成它。
// created 2026-12-16 by Claude Fable 5.2（画法照原来的 fader-bank.ts：自己画的竖滑条 vslider.ts + 下面一行小字 = 选项的名字；刻度 = fader-scale.ts，照 WeebPaint 的笔粗）。
// 推着的时候这一块自己照手上的值画，外面来的值等松手再照着画。物理量（米）的读数照用户选的单位。
import type { NumberOption } from "../../../controller/tool-options.ts";
import type { FieldControl } from "./contract.ts";
import { mountVSlider, type VSlider } from "../vslider.ts";
import { faderScale, type FaderScale } from "../fader-scale.ts";
import { readout } from "./number-face.ts";

export const fader: FieldControl<"number"> = {
  name: "fader", kind: "number", layout: "block", labeled: true,
  mount(host) {
    const wrap = document.createElement("div"); wrap.className = "fader";
    const label = document.createElement("span"); label.className = "fader-label"; label.setAttribute("aria-hidden", "true");
    wrap.append(label);
    let def!: NumberOption, num = 0, scale!: FaderScale, vs: VSlider | null = null, shape = "", open = false;
    const said = (v: number): string => `${def.label} ${readout(def, v)}`;
    const settle = (): void => { if (!open) return; open = false; host.emit(num, false); };
    return { el: wrap, dispose() {}, update(d, value, state) {
      def = d; label.textContent = state.label;
      const s = JSON.stringify([d.min, d.max, d.step, state.label]);
      if (!vs || s !== shape) {   // 范围、刻度变了 = 换一根
        shape = s; scale = faderScale(d); num = Number(value); vs?.el.remove();
        vs = mountVSlider(wrap, { ariaLabel: state.label, value: () => num, toPos: (v) => scale.toPos(v), fromPos: (p) => scale.fromPos(p), step: (v, dir) => scale.step(v, dir), readout: said,
          onInput: (v) => { if (v === num) return; num = v; open = true; wrap.title = said(num); host.emit(v, true); }, onEnd: settle });
        vs.el.addEventListener("keyup", settle);
        wrap.prepend(vs.el);
      } else if (!vs.dragging()) num = Number(value);
      wrap.title = said(num);
      vs.render();
    } };
  },
};
