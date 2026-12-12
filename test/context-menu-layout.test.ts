// test/context-menu-layout.test.ts —— 右键弹出的统一排法（2026-12-11 Claude Opus 5.5；user：「如果所有东西都active的时候会怎么样，也许没有一个统一排序机制，这个我们需要补」「层次的拆法同意」）。
// 规矩在 src/user-space/tools/context-menu.ts 的 BAND 上面那段注释：点在哪哪一栏在最上；每栏最多 rows 行，放不下 = 末格「更多 ›」只放没摆出来的。
import { describe, it, assert, eq } from "./runner.mjs";
import { CONTEXT_TABLE, layoutContextMenu } from "../src/user-space/tools/context-menu.ts";
import type { ContextPopup, ContextTarget, SelectionWindowItem } from "../src/user-space/tools/tool.ts";

const ALL: SelectionWindowItem[] = CONTEXT_TABLE.map((r) => ({ id: r.id, label: r.id }));
const pop = (on: ContextTarget, items = ALL): ContextPopup => ({ where: on === "self" ? "empty" : "selection", on, fp: on === "child" ? "part" : on === "element" ? "face" : "none", items });
const ids = (xs: readonly ({ item: SelectionWindowItem } | null)[]): string[] => xs.map((c) => c?.item.id ?? "·");

describe("context-menu-layout: 所有项都在的时候", () => {
  it("点在哪哪一栏在最上；层次编辑拆成部件、父子和原点、修改器", () => {
    eq(layoutContextMenu(pop("element")).map((b) => b.title).join(" "), "编辑 部件 父子和原点 修改器 选择");
    eq(layoutContextMenu(pop("child")).map((b) => b.title).join(" "), "部件 编辑 父子和原点 修改器 选择");
    eq(layoutContextMenu(pop("self")).map((b) => b.title).join(" "), "这一层 编辑 部件 父子和原点 修改器 选择");
  });
  it("每栏不超过它的行数；放不下的进末格「更多」，「更多」里只有没摆出来的、一项不丢", () => {
    const rows: Record<string, number> = { 编辑: 2, 部件: 2, 父子和原点: 2, 修改器: 1, 选择: 3, 这一层: 2 };
    for (const on of ["element", "child", "self"] as const) {
      const seen = new Set<string>();
      for (const b of layoutContextMenu(pop(on))) {
        assert(b.cells.length <= rows[b.title]! * 4, `${on} ${b.title} ${b.cells.length} 格`);
        const face = ids(b.cells).filter((x) => x !== "·" && !x.startsWith("more:"));
        const more = b.cells.find((c) => c?.item.id.startsWith("more:"))?.item.children?.map((x) => x.id) ?? [];
        if (b.title !== "编辑") eq(face.filter((x) => more.includes(x)).join(","), "", `${on} ${b.title}「更多」里不重复摆出来的`);
        for (const x of [...face, ...more]) seen.add(x);
      }
      const expect = CONTEXT_TABLE.filter((r) => on === "self" || r.band !== "layer").map((r) => r.id);
      eq(expect.filter((x) => !seen.has(x)).join(","), "", `${on}：每一项都摆出来或者在「更多」里`);
    }
  });
  it("拿掉修改器不用垃圾桶", () => {
    const mod = layoutContextMenu(pop("element")).find((b) => b.title === "修改器")!;
    eq(mod.cells.find((c) => c?.item.id === "removeModifier")?.item.icon, "modifier-remove");
  });
});
