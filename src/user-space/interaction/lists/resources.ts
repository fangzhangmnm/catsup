// src/user-space/interaction/lists/resources.ts —— 大纲窗的「资源」页：占位（2026-12-10，Claude Opus 5.5）。
// user 12-10：「先做ui占位，灰着。如果列表也麻烦的话可以先放一个灰的空框，只是先占位」。
// 真做的时候（UX 表第 53 件「资源和孤儿」）：每种 asset 类型一节，一行一样，写着几处在用、是不是孤儿；列表上面一排命令钮。
//   哪些做成命令钮、哪些收进汉堡（user 12-10：「需要可发现性的做成命令，但是如何防止手贱点，汉堡主要是用户知道需要这个会主动找的」）到时候再定。
import type { ListAction, ListDisplay } from "../ui-interface.ts";
import type { InteractionList } from "./list.ts";

const NOT_YET = "还没做";
const SHOWN: Omit<ListDisplay, "pages"> = Object.freeze({
  title: "资源", rows: [], minDragDepth: 0, options: [],
  note: "文件里的组件定义、材质、贴图，每样写着有几处在用；没人用的是孤儿。",
  commands: [
    { id: "resources.purge", label: "清理没人用的…", disabled: NOT_YET },
    { id: "resources.packAll", label: "全部打包进文件", disabled: NOT_YET },
  ],
  empty: "还没做：这里以后按种类列出每一样资源",
});

export function openResourcesList(): InteractionList {
  let open = false, seen = true;
  return {
    get open() { return open; },
    setOpen(on) { if (on !== open) { open = on; seen = false; } },
    changed() { const c = !seen; seen = true; return c; },
    display: () => (open ? SHOWN : null),
    act(_a: ListAction) { /* 占位：命令钮都灰着 */ },
    close() { open = false; },
  };
}
