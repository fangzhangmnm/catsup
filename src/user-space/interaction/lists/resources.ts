// src/user-space/interaction/lists/resources.ts —— 大纲窗的「资源」页：文件里都有什么，按种类一组一组排在同一个列表里（2026-12-10，Claude Opus 5.5）。
// user 12-10：「先做ui占位，灰着」；「读不了的数据」并进来（「做，但是是不是应该在同一个列表里面？还是两个列表？」→ 同一个列表，读不了的是最后一组）。
// 现在：组件定义、材质、贴图三组是占位（一行灰着的组名）；「读不了的数据」一组是真的（这一份里有才出），行和清掉都是文档的生命周期的（经文档的口），这里只排。
// 真做前几组 = UX 表第 53 件（几处在用、孤儿、「清理没人用的…」）；哪些做成页头的命令钮、哪些收进汉堡到时候再定（user 12-10）。
import type { ListAction, ListDisplay, ListRow } from "../ui-interface.ts";
import type { InteractionList } from "./list.ts";

export interface ResourcesDeps {
  /** 读不了的数据，一样一行。 */
  carried(): readonly { readonly id: string; readonly label: string; readonly note: string; readonly blocked: string | null; readonly cleared: boolean }[];
  /** 清掉 / 放回一样。 */
  toggle(id: string): void;
}
const NOT_YET = "还没做";
const HELP = "文件里都有什么，按种类分组。组件定义、材质、贴图：每样写着有几处在用，没人用的是孤儿（还没做）。\n读不了的数据：这个程序没读、存的时候原样写回的。留着 = 认识它的程序还读得到；点行尾的钮清掉 = 从文件里拿掉。";
const PLACEHOLDER_GROUPS = ["组件定义", "材质", "贴图"];
const GROUP = "~group:", NOTE_ROW = "~note:";
const group = (id: string, label: string, faded: boolean): ListRow => ({ id: `${GROUP}${id}`, depth: 0, label, caret: null, marks: faded ? ["hidden"] : [], rename: false, drag: false, cells: [] });

export function openResourcesList(d: ResourcesDeps): InteractionList {
  let open = false, key = "", shown: Omit<ListDisplay, "pages"> | null = null, dirty = true;
  const build = (): Omit<ListDisplay, "pages"> => {
    const rows: ListRow[] = PLACEHOLDER_GROUPS.map((g) => group(g, `${g} · ${NOT_YET}`, true));
    const carried = d.carried();
    if (carried.length) {
      rows.push(group("carried", `读不了的数据 · ${carried.length}`, false));
      for (const r of carried) {
        rows.push({ id: r.id, depth: 1, label: r.label, caret: null, marks: r.cleared ? ["hidden"] : [], rename: false, drag: false,
          cells: r.blocked !== null ? [] : [r.cleared ? { id: "toggle", icon: "arrow-undo", label: "放回去" } : { id: "toggle", icon: "trash-can", label: "清掉" }] });
        rows.push({ id: `${NOTE_ROW}${r.id}`, depth: 2, label: r.blocked ?? r.note, caret: null, marks: ["hidden"], rename: false, drag: false, cells: [] });
      }
    }
    return { title: "资源", rows, minDragDepth: 0, options: [], help: HELP, search: null, empty: null, statusModes: null,
      commands: [{ id: "resources.purge", label: "清理没人用的…", disabled: NOT_YET }, { id: "resources.packAll", label: "全部打包进文件", disabled: NOT_YET }] };
  };
  const refresh = (): boolean => { const k = JSON.stringify(d.carried()); if (k === key && shown) return false; key = k; shown = build(); return true; };
  return {
    get open() { return open; },
    setOpen(on) { if (on !== open) { open = on; dirty = true; if (!on) { shown = null; key = ""; } } },
    changed() { const c = (open && refresh()) || dirty; dirty = false; return c; },
    display() { if (!open) return null; if (!shown) refresh(); return shown; },
    act(a: ListAction) { if (a.kind === "cell" && a.cell === "toggle") d.toggle(a.row); },
    close() { open = false; shown = null; },
  };
}
