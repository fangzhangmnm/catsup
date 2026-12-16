// 预制块「曲线」「色带」（绘制工单第 76 刀）：一块比一行高的编辑器，占满标签和控件两列，自己不带标签（名字给读屏）。编辑器本身 = ../curve-ramp-field.ts（界面零件库的接头）。
// created 2026-12-16 by Claude Fable 5.2（画法照原来的 field-control.ts）。
// 外面来的值：和这一块刚交出去的、现在画着的一样 = 不动；手还按着 = 不照它画（这时来的是这一块前几下交出去的值转了一圈回来；换了编辑器里的数据，手上拖着的那个点就没了）；别的 = 照着换。
// 色带下面一行 = 点着的那个色标的颜色：点色块 = 请宿主用取色面板改值里的这一部分；一个都没点着 = 色块点不动。
import type { FieldControl, FieldControlHost } from "./contract.ts";
import { curveEditor, rampEditor, type EditorCell } from "../curve-ramp-field.ts";
import { readRamp } from "../../../controller/curve-ramp-values.ts";
import { swatchFace } from "./swatch.ts";

/** 一块编辑器的一生：照（名字、样子的记号）建，记号变了重建；值的来回照文件头的规矩。 */
function editorSlot(wrap: HTMLElement, host: FieldControlHost, make: (label: string, value: string, look: string, changed: (changing: boolean) => void) => EditorCell) {
  let cell: EditorCell | null = null, shape = "", sent: string | null = null;
  const changed = (changing: boolean): void => { if (!cell) return; sent = cell.read(); host.emit(sent, changing); };
  return {
    put(label: string, value: string, look: string): void {
      const s = `${label}\u0000${look}`;
      if (!cell || s !== shape) {
        const next = make(label, value, look, changed);
        if (cell) { cell.el.replaceWith(next.el); cell.dispose(); } else wrap.prepend(next.el);
        cell = next; shape = s; sent = null;
        return;
      }
      if (value === sent || value === cell.read() || cell.dragging()) return;
      cell.write(value);
    },
    dispose(): void { cell?.dispose(); cell = null; },
  };
}
const tall = (): HTMLElement => { const w = document.createElement("div"); w.className = "strip-field strip-field-tall"; return w; };

export const curve: FieldControl<"curve"> = {
  name: "curve", kind: "curve", layout: "block", labeled: true,
  mount(host) {
    const wrap = tall(), slot = editorSlot(wrap, host, (label, value, accent, changed) => curveEditor({ label, value, ...(accent ? { accent } : {}), changed }));
    return { el: wrap, dispose: () => slot.dispose(), update(d, value, state) { slot.put(state.label, String(value), d.accent ?? ""); } };
  },
};
export const ramp: FieldControl<"ramp"> = {
  name: "ramp", kind: "ramp", layout: "block", labeled: true,
  mount(host) {
    const wrap = tall(), slot = editorSlot(wrap, host, (label, value, _look, changed) => rampEditor({ label, value, changed }));
    let now = "";
    const stop = swatchFace(() => { const r = readRamp(now); if (r && r.selected >= 0) host.editPart(["stops", r.selected, "color"]); });
    wrap.appendChild(stop.el);
    return { el: wrap, dispose: () => slot.dispose(), update(_d, value, state) {
      now = String(value); slot.put(state.label, now, "");
      const r = readRamp(now); stop.set("色标颜色", r && r.selected >= 0 ? r.stops[r.selected]!.color : null);
    } };
  },
};
