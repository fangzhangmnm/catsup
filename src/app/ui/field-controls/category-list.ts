// 预制块「分类列表」（几选一的又一块）：一直铺着的一张列表，顶上一排页签、下面带分类能展开的行；点一项、上下键走到一项，画面就跟着变。滤镜库这类「连着试」的几选一用。
// created 2026-12-16 by Claude Opus 5.5（UI 预制件工单第 7 刀；user 12-16：「其实滤镜库也不应该是页容器的tab而是列表容器的tab」「点一个，画面就跟着变 要，这种功能满需要的」）。
// 列表本身 = 界面零件库的 select-tree（画风选择器弹层里的也是它，画法只有一份）。这里只管：照声明里每一档的 category 排成树、高度（styles.css 的 .category-list）。
// 第一级分类 = 一页；再往下 = 能展开的分类。展开着哪些、停在哪一页是列表自己的状态，不在值里。
// 按着上下键不放 = 手还没松，松开 = 定了。占满标签和控件两列，自己不写标签（名字给读屏）。
import type { EnumOption } from "../../../controller/tool-options.ts";
import { mountSelectTree, type SelectTree, type TreeSelectItem as SelectItem } from "../tree-select.ts";
import type { FieldControl } from "./contract.ts";

/** 几档 → 一棵树：分类照它第一次出现的先后排；同一个分类写散了也并在一起。分类的身份 = 从第一级起的一串名字（写成 JSON，不会和哪一档的 id 撞）。 */
export function categoryTree(values: EnumOption["values"]): SelectItem[] {
  const root: SelectItem[] = [], cats = new Map<string, SelectItem[]>();
  for (const v of values) {
    let at = root;
    (v.category ?? []).forEach((label, i, path) => {
      const id = JSON.stringify(path.slice(0, i + 1));
      let kids = cats.get(id);
      if (!kids) { kids = []; cats.set(id, kids); at.push({ value: id, label, children: kids }); }
      at = kids;
    });
    at.push({ value: v.id, label: v.label, ...(v.hint ? { hint: v.hint } : {}), ...(v.disabled ? { disabled: v.disabled } : {}) });
  }
  return root;
}

export const categoryList: FieldControl<"enum"> = {
  name: "category_list", kind: "enum", layout: "block", labeled: true,
  mount(host) {
    const el = document.createElement("div"); el.className = "strip-field strip-field-tall";
    let items: SelectItem[] = [], from: EnumOption["values"] | null = null, tree: SelectTree | null = null;
    return { el, get keyboard() { return tree?.keyboard; }, dispose: () => tree?.dispose(), update(d, value, { label }) {
      if (d.values !== from) { from = d.values; items = categoryTree(d.values); }
      if (tree) tree.update(String(value));
      else {
        tree = mountSelectTree({ value: String(value), items: () => items, topTabs: { moreTitle: "别的几页" }, keyboard: "host", emit: (v, changing) => host.emit(v, changing) });
        tree.el.classList.add("category-list"); el.append(tree.el);
        requestAnimationFrame(() => el.querySelector(".wbe-tree-select-leaf.on")?.scrollIntoView({ block: "nearest" }));   // 放进页面之后：选着的那一行露出来
      }
      tree.el.setAttribute("aria-label", label);
    } };
  },
};
