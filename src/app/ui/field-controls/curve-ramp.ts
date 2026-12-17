// 预制块「曲线」「色带」（绘制工单第 76 刀）：一块比一行高的编辑器，占满标签和控件两列，自己不带标签（名字给读屏）。编辑器本身 = ../curve-ramp-field.ts（界面零件库的接头）。
// created 2026-12-16 by Claude Fable 5.2（画法照原来的 field-control.ts）。
// 外面来的值原样递给编辑器：一样的不动、手还按着时先不照它画，都归界面零件库（UI 预制件工单第 5 刀，2026-12-16 Claude Opus 5.5）。这里只管一件：名字、颜色是挂上时定的，变了 = 重建编辑器。
// 色带下面一行 = 点着的那个色标的颜色：点色块 = 请宿主用取色面板改值里的这一部分；一个都没点着 = 色块点不动。
// 点着哪个点、哪个色标住在编辑器里，不在值里（第 3 刀）。点着的色标换了 = 跟宿主说一声（editPart 的 follow），取色面板指着这条色带的话就跟过去；挂上的时候也说（上一次指着的号不作数）。
import type { BlockKeys } from "../../../user-space/input-abstraction/index.ts";
import type { FieldControl } from "./contract.ts";
import { curveEditor, rampEditor, type RampCell } from "../curve-ramp-field.ts";
import { swatchFace } from "./swatch.ts";

/** 一块编辑器的一生：照 look（名字、颜色）建，look 变了重建，别的时候只递值。 */
function editorSlot<C extends { readonly el: HTMLElement; readonly keyboard?: BlockKeys; update(value: string): void; dispose(): void }>(wrap: HTMLElement) {
  let cell: C | null = null, look = "";
  return {
    /** 交回这一下是不是新建的。 */
    put(nextLook: string, value: string, make: () => C): boolean {
      if (cell && look === nextLook) { cell.update(value); return false; }
      const old = cell;
      cell = make(); look = nextLook;
      if (old) old.el.replaceWith(cell.el); else wrap.prepend(cell.el);
      old?.dispose();
      return true;
    },
    get cell(): C | null { return cell; },
    dispose(): void { cell?.dispose(); cell = null; },
  };
}
const tall = (): HTMLElement => { const w = document.createElement("div"); w.className = "strip-field strip-field-tall"; return w; };

export const curve: FieldControl<"curve"> = {
  name: "curve", kind: "curve", layout: "block", labeled: true,
  mount(host) {
    const wrap = tall(), slot = editorSlot<ReturnType<typeof curveEditor>>(wrap);
    return { el: wrap, get keyboard() { return slot.cell?.keyboard; }, dispose: () => slot.dispose(), update(d, v, { label }) {
      const value = String(v), accent = d.accent;
      slot.put(`${label}\u0000${accent ?? ""}`, value, () => curveEditor({ label, value, ...(accent ? { accent } : {}), emit: (x, changing) => host.emit(x, changing) }));
    } };
  },
};
export const ramp: FieldControl<"ramp"> = {
  name: "ramp", kind: "ramp", layout: "block", labeled: true,
  mount(host) {
    const wrap = tall(), slot = editorSlot<RampCell>(wrap);
    const path = (): readonly (string | number)[] | null => { const s = slot.cell?.selected(); return s ? ["stops", s.index, "color"] : null; };
    const stop = swatchFace(() => { const p = path(); if (p) host.editPart(p); });
    const face = (): void => stop.set("色标颜色", slot.cell?.selected()?.color ?? null);   // 照编辑器里现在的样子，不照外面的值：拖着的时候外面的慢一拍
    wrap.appendChild(stop.el);
    return { el: wrap, get keyboard() { return slot.cell?.keyboard; }, dispose: () => slot.dispose(), update(_d, v, { label }) {
      const value = String(v);
      const fresh = slot.put(label, value, () => rampEditor({ label, value, emit: (x, changing) => { face(); host.emit(x, changing); }, onSelect: () => { face(); host.editPart(path(), true); } }));
      face();
      if (fresh) host.editPart(path(), true);
    } };
  },
};
