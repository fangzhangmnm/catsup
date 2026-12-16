// 预制块「曲线」「色带」（绘制工单第 76 刀）：一块比一行高的编辑器，占满标签和控件两列，自己不带标签（名字给读屏）。编辑器本身 = ../curve-ramp-field.ts（界面零件库的接头）。
// created 2026-12-16 by Claude Fable 5.2（画法照原来的 field-control.ts）。
// 外面来的值：和这一块刚交出去的、现在画着的一样 = 不动；手还按着 = 不照它画（这时来的是这一块前几下交出去的值转了一圈回来；换了编辑器里的数据，手上拖着的那个点就没了）；别的 = 照着换。
// 色带下面一行 = 点着的那个色标的颜色：点色块 = 请宿主用取色面板改值里的这一部分；一个都没点着 = 色块点不动。
// 点着哪个点、哪个色标住在这里（库的编辑器拿着），不在值里（UI 预制件工单第 3 刀，2026-12-16 Claude Opus 5.5）。点着的色标换了 = 跟宿主说一声（editPart 的 follow），取色面板指着这条色带的话就跟过去；挂上的时候也说（上一次指着的号不作数）。
import type { RampOption } from "../../../controller/tool-options.ts";
import type { FieldControl, FieldControlHost } from "./contract.ts";
import { curveEditor, rampEditor, type EditorCell } from "../curve-ramp-field.ts";
import { partOf } from "../../../controller/field-parts.ts";
import { swatchFace } from "./swatch.ts";

/** 一块编辑器的一生：照（名字、样子的记号）建，记号变了重建；值的来回照文件头的规矩。 */
function editorSlot<C extends EditorCell>(wrap: HTMLElement, host: FieldControlHost, make: (label: string, value: string, look: string, changed: (changing: boolean) => void) => C) {
  let cell: C | null = null, shape = "", sent: string | null = null;
  const changed = (changing: boolean): void => { if (!cell) return; sent = cell.read(); host.emit(sent, changing); };
  return {
    get cell(): C | null { return cell; },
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
    const path = (): readonly (string | number)[] | null => { const i = slot.cell?.selected() ?? -1; return i < 0 ? null : ["stops", i, "color"]; };
    const wrap = tall(), slot = editorSlot(wrap, host, (label, value, _look, changed) => rampEditor({ label, value, changed, onSelect: () => { face(); host.editPart(path(), true); } }));
    const stop = swatchFace(() => { const p = path(); if (p) host.editPart(p); });
    let def: RampOption | null = null;
    const face = (): void => { const p = path(), c = p && def ? partOf(def, slot.cell!.read(), p) : null; stop.set("色标颜色", c ? String(c.value) : null); };   // 照编辑器里现在的样子，不照外面的值：拖着的时候外面的慢一拍
    wrap.appendChild(stop.el);
    return { el: wrap, dispose: () => slot.dispose(), update(d, value, state) {
      const before = slot.cell;
      def = d; slot.put(state.label, String(value), ""); face();
      if (slot.cell !== before) host.editPart(path(), true);
    } };
  },
};
