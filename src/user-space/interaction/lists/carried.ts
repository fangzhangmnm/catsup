// src/user-space/interaction/lists/carried.ts —— 大纲窗的「读不了的数据」页（2026-12-10，Claude Opus 5.5）：
// 文件里这个程序不认识或者读不了的数据（四个叫法之一，user 2026-12-09 定的；页签上写短的「读不了的数据」），从 ☰ 的面板搬进来（user 12-10：
// 「孤儿，程序不认识或者读不了的，这个应该是另外一个栏目，或者也许这个不引怪在汉堡里面而是在hierarchy里面的另外一个窗格里面」）。
// 一样一行，下面缩进一行写是什么、多大、清掉会怎样；点行不做事，清掉 / 放回只在行尾那一格（防手滑）。行和清掉都是文档的生命周期的（经文档的口），这里只排。
import type { ListAction, ListDisplay, ListRow } from "../ui-interface.ts";
import type { InteractionList } from "./list.ts";

export interface CarriedDeps {
  rows(): readonly { readonly id: string; readonly label: string; readonly note: string; readonly blocked: string | null; readonly cleared: boolean }[];
  toggle(id: string): void;
}
const NOTE = "这个程序没读、存的时候原样写回的数据。留着 = 认识它的程序还读得到；清掉 = 从文件里拿掉。";
const NOTE_ROW = "~note:";

export function openCarriedList(d: CarriedDeps): InteractionList {
  let open = false, key = "", shown: Omit<ListDisplay, "pages"> | null = null, dirty = true;
  const build = (): Omit<ListDisplay, "pages"> => {
    const rows: ListRow[] = [];
    for (const r of d.rows()) {
      rows.push({ id: r.id, depth: 0, label: r.label, caret: null, marks: r.cleared ? ["hidden"] : [], rename: false, drag: false,
        cells: r.blocked !== null ? [] : [r.cleared ? { id: "toggle", icon: "arrow-undo", label: "放回去" } : { id: "toggle", icon: "trash-can", label: "清掉" }] });
      rows.push({ id: `${NOTE_ROW}${r.id}`, depth: 1, label: r.blocked ?? r.note, caret: null, marks: ["hidden"], rename: false, drag: false, cells: [] });
    }
    return { title: "读不了的数据", rows, minDragDepth: 0, options: [], note: NOTE, commands: [], empty: rows.length ? null : "这一份里没有这个程序不认识或者读不了的数据" };
  };
  const refresh = (): boolean => {
    const k = JSON.stringify(d.rows());
    if (k === key && shown) return false;
    key = k; shown = build(); return true;
  };
  return {
    get open() { return open; },
    setOpen(on) { if (on !== open) { open = on; dirty = true; if (!on) { shown = null; key = ""; } } },
    changed() { if (!open) { const c = dirty; dirty = false; return c; } const c = refresh() || dirty; dirty = false; return c; },
    display() { if (!open) return null; if (!shown) refresh(); return shown; },
    act(a: ListAction) { if (a.kind === "cell" && a.cell === "toggle") d.toggle(a.row); },
    close() { open = false; shown = null; },
  };
}
