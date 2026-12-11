// src/user-space/tools/context-menu.ts —— 右键弹出的中心表和排版（2026-12-02 胶囊退役，Claude Opus 5.5）。
// created 2026-12-02 by Claude Opus 5.5（UX 表第 42 件立的时候只放孩子、空处那两份；同日改成中心表）。
// user 12-02：「可以合成中心化的表」「选择是一栏，有常用选择和高级选择，然后编辑是一栏，包括常用命令和高级命令，不分哪一种」「编辑一栏不分部件和点线面、靠出现条件过滤」
//   「图标下面小字，右上快捷键」「根据选区意图推断，抽象一个规则出来」「灰色的可以不要」。版面草图 ai-docs/legacy/20261202-context-menu-layout.svg。
// 分工：
//   · 各家只交项（SelectionWindowItem：名字、键、做什么）：选择那一类 = default-selection.ts；不分引擎的（删除、孩子、这一层）= 这里的 baseContextItems；
//     这一层的图元 = 这一层的引擎（自由建模 src/freeform/tools/context-menu.ts）。交不交一项 = 那一项此刻能不能做。
//   · 排在哪一栏、哪一档、什么选区下推荐、用什么图标，只在 CONTEXT_TABLE 写（照 id 查）。新加一项 = 交项的那一家写项 + 这里加一行。
//   · 排版（layoutContextMenu）：一行四格。
//       编辑：第一行 = 固定段（删除、溶解、合并，交了才出）+ 第四格「更多编辑 ›」；第二行 = 推荐格（照选区的指纹在表里的排名，最多四格）。「更多编辑」（点开是同样的格子，user 12-02「更多编辑也应该是图形化菜单」；
//         里面是所有交了的、不在固定段的编辑项，照表的先后，推荐格里的也在）。推荐格不够 = 空位（null，界面画成看不见的占位），「更多编辑」照样在第四格。
//       右键里只放即时命令（user 12-02「右键菜单favor即时命令，甚至最好全是即时命令。这个和空格搜索不一样，空格搜索是快捷命令」）。
//       选择：表里 cell 档的照先后排格子，最后一格「更多选择 ›」（more 档的）。
//       这一层：只在空处出。
//   · 灰着的（disabled）不出（user 12-02「灰色的可以不要」）。
//   · 项上的键 = 同一个工具类型的快捷键，交互的模态不一样也写（user 12-02：「同一个class还是显示快捷键吧，快捷键发现还是做，即使交互的模态不一样」）。
// 键只从键表查（keyTextOf），不手抄。这里不跑命令、不读文档；做不成由交互内核的同一个门说一句。
import { keyTextOf, mouseKeyText } from "../../controller/keymap.ts";
import type { ContextBand, ContextCell, ContextFingerprint, ContextPopup, ContextTarget, SelectionWindowItem, ToolCtx } from "./tool.ts";

type Band = "edit" | "hierarchy" | "select" | "layer";
/** fixed = 编辑的固定段；cell = 摆成格子（编辑里 = 推荐的候选，同时也进「更多编辑」）；more = 只在「更多 ›」里。 */
type Tier = "fixed" | "cell" | "more";
interface Row {
  readonly id: string;
  readonly band: Band;
  readonly tier: Tier;
  /** 共享图标库（assets/icons.svg）里的名字；库里没有的 = 虚线占位，等画。 */
  readonly icon?: string;
  /** 推荐：选区的指纹 → 排名（小的先）。没写 = 不推荐。 */
  readonly rec?: Partial<Record<ContextFingerprint, number>>;
  /** 带下一层的项：点开是同样的图标格子（不是文字菜单）。 */
  readonly grid?: true;
}

/** 中心表。先后 = 格子和「更多 ›」里的先后。id 和交项的那一家写的一样。 */
export const CONTEXT_TABLE: readonly Row[] = [
  // ---- 编辑：固定段（删除、溶解、合并，user 12-02「删除溶解和合并」；交了才出，照这里的先后排在第一行）。移动、旋转、缩放、切割、膨胀 / 收缩 12-02 拿掉（user「GRS可以拿掉」「刀也拿掉」：右键只放即时命令）
  { id: "delete", band: "edit", tier: "fixed", icon: "trash-can" },
  { id: "dissolve", band: "edit", tier: "fixed", icon: "dissolve" },
  { id: "merge", band: "edit", tier: "fixed", icon: "merge" },
  // ---- 编辑：推荐的候选（也都进「更多编辑」）
  { id: "extrude", band: "edit", tier: "cell", icon: "extrude", rec: { face: 1 } },
  { id: "inset", band: "edit", tier: "cell", icon: "inset", rec: { face: 2 } },
  { id: "bevel", band: "edit", tier: "cell", icon: "bevel", rec: { face: 3, edge: 1 } },
  { id: "loop_cut", band: "edit", tier: "cell", icon: "loop-cut", rec: { edge: 2 } },
  { id: "connect", band: "edit", tier: "cell", icon: "connect", rec: { point: 1 } },
  { id: "makeFace", band: "edit", tier: "cell", icon: "fill-hole", rec: { point: 2, edge: 3 } },
  { id: "hide", band: "edit", tier: "cell", icon: "visibility-hide", rec: { part: 1 } },
  // ---- 编辑：只在「更多编辑」里
  // ---- 层次编辑（部件引擎工单第 7 刀，2026-12-06；user：「和层次编辑，创建父物体在一组」）：项由 hierarchy-items.ts 交；新建子物体只在空处出，别的只在点在部件上出
  //   部件那一栏（user 12-06「部件相关的专门一个组」）：进到里面从编辑栏挪过来（user 12-06；12-07 起双击部件也是进到里面）
  { id: "enter", band: "hierarchy", tier: "cell", icon: "hierarchy-tree" },
  { id: "newChild", band: "hierarchy", tier: "cell", icon: "object", grid: true },
  { id: "createParent", band: "hierarchy", tier: "cell", icon: "create-parent" },
  { id: "makeComponent", band: "hierarchy", tier: "cell", icon: "create-parent" },
  { id: "separateSibling", band: "hierarchy", tier: "cell", icon: "separate-sibling" },   // 2026-12-07：选着的点、边、面分离成和这一层同级的物体（Blender P）
  { id: "makeUnique", band: "hierarchy", tier: "cell", icon: "make-unique" },
  { id: "explode", band: "hierarchy", tier: "cell", icon: "explode" },   // 部件引擎工单第 10 刀：选着的部件炸开；做成组件（makeComponent）第 10 刀起点在点、边、面上也出
  { id: "mergeInto", band: "hierarchy", tier: "cell", icon: "merge" },   // 第 10 刀留下的：选着的别的部件合并进右键点的这一个（part.mergeInto）
  { id: "setOrigin", band: "hierarchy", tier: "cell", icon: "pivot-object" },   // 部件引擎工单第 8 刀：这一层的定义的原点挪到选区中间；不在场景的根这一层出
  { id: "resetOrigin", band: "hierarchy", tier: "cell", icon: "origin-reset" },   // 2026-12-06（UX 表第 93 件）：只选着一个部件、它的位置不是 0 时出（part.resetOrigin）
  { id: "applyScale", band: "hierarchy", tier: "cell", icon: "scale-uniform" },
  { id: "addMirror", band: "hierarchy", tier: "cell", icon: "modifier-mirror" },   // 修改器工单第 2 刀（2026-12-07）：最小的入口——这个定义还没有对称时出，加一个 mirror（modifier.add），轴在马后炮里改
  { id: "addSubdivision", band: "hierarchy", tier: "cell", icon: "modifier-subdivision" },   // 修改器工单第 6 刀（2026-12-08）：这个定义还没有细分时出，加一个细分（modifier.add），级数在马后炮里改
  { id: "applyModifier", band: "hierarchy", tier: "cell", icon: "check" },   // 修改器工单第 5 刀的「应用修改器」（第 6 刀补登记：原来表里没有这一行，被放进了「更多编辑」）
  { id: "removeModifier", band: "hierarchy", tier: "cell", icon: "trash-can" },   // 同上：这个定义有修改器时出，拿掉最后一个（modifier.remove）
  { id: "objectSettings", band: "hierarchy", tier: "cell", icon: "object" },   // 2026-12-07（UX 表第 58 件）：点在部件上 = 物件设置窗口换成盯着它、开窗（user 10-28：「物体选项只是其中一项」）   // 同上：缩放不是 1 时出（part.applyScale）
  // ---- 选择：常用（格子）
  { id: "sel.less", band: "select", tier: "cell", icon: "select-less" },
  { id: "sel.more", band: "select", tier: "cell", icon: "select-more" },
  { id: "sel.linked", band: "select", tier: "cell", icon: "select-linked" },
  { id: "sel.loop", band: "select", tier: "cell", icon: "select-loop" },
  { id: "sel.ring", band: "select", tier: "cell", icon: "select-ring" },
  { id: "sel.sameAsset", band: "select", tier: "cell", icon: "select-similar" },   // 点在部件上：选当前层级下所有同一定义（只在这里；12-07 起双击部件 = 进到里面，user：「选全部右键菜单」）
  { id: "sel.all", band: "select", tier: "cell", icon: "select" },
  { id: "sel.invert", band: "select", tier: "cell", icon: "selection-invert" },
  // ---- 选择：高级（「更多选择」里；点开是格子。图标 2026-12-03 user 过目的那一轮画的，在图标库待过目层）
  { id: "sel.drop", band: "select", tier: "more", icon: "selection-difference" },
  { id: "sel.similar", band: "select", tier: "more", icon: "select-similar" },
  { id: "sel.nth", band: "select", tier: "more", icon: "select-checker" },
  { id: "sel.none", band: "select", tier: "more", icon: "selection-clear" },
  { id: "sel.sharp", band: "select", tier: "more", icon: "select-sharp-edges" },
  { id: "sel.nonManifold", band: "select", tier: "more", icon: "select-non-manifold" },
  { id: "sel.mirror", band: "select", tier: "more", icon: "select-mirror" },
  { id: "sel.random", band: "select", tier: "more", icon: "select-random" },
  // ---- 这一层（只在空处出）
  { id: "add", band: "layer", tier: "cell", icon: "new" },
  { id: "up", band: "layer", tier: "cell", icon: "back" },
  { id: "showAll", band: "layer", tier: "cell", icon: "visibility-show" },
  { id: "zoomAll", band: "layer", tier: "cell", icon: "maximize-viewport" },
  { id: "layerSettings", band: "layer", tier: "cell", icon: "object" },   // 2026-12-07：点在空处 = 物件设置窗口换成盯着现在在的这一层、开窗（user 10-30：空处右键 = 这一层，「那也是一个物体啊」）
];
const ROW = new Map(CONTEXT_TABLE.map((r) => [r.id, r]));
const TITLE: Record<Band, string> = { edit: "编辑", hierarchy: "层次编辑", select: "选择", layer: "这一层" };
const COLS = 4;

/** 不分引擎的那几项：删除（空处 = 有东西选着才交）；点在孩子上 = 进到它里面、藏起；空处 = 添加、退一层、全部显示、缩放到全部。 */
export function baseContextItems(ctx: ToolCtx, on: ContextTarget): SelectionWindowItem[] {
  const lp = ctx.layerPath, sel = ctx.selection;
  const any = on !== "self" || sel.point.length + sel.edge.length + sel.face.length > 0 || (ctx.scene?.selected.length ?? 0) > 0;
  const out: SelectionWindowItem[] = any ? [{ id: "delete", label: "删除", hint: keyTextOf("delete"), action: "delete" }] : [];
  if (on === "child") {
    // 弹之前点中的那个孩子已经成为 Active Selection（没选着 = 先只选它；选着 = 设成 Active）：「进到里面」进的就是它，动作名里不带参数
    out.push({ id: "enter", label: "进到里面", action: "layer.enterActive" }, { id: "hide", label: "藏起", hint: keyTextOf("hide"), action: "hide" });
    out.push({ id: "objectSettings", label: "物件设置", action: "object.pointActive" });   // 同一条路：盯着的是 Active 的那一份
  }
  if (on === "self") {
    out.push({ id: "add", label: "添加", hint: keyTextOf("create.menu"), action: "create.menu" });
    if (lp.length) out.push({ id: "up", label: "退一层", hint: keyTextOf("escape"), action: "layer.up" });
    out.push({ id: "showAll", label: "全部显示", hint: keyTextOf("show.all"), action: "show.all" }, { id: "zoomAll", label: "缩放到全部", hint: keyTextOf("view.zoomExtents"), action: "view.zoomExtents" });
    out.push({ id: "layerSettings", label: "物件设置", action: "object.pointLayer" });
  }
  return out;
}

/** 照中心表把各家交的项排成几栏。表里没有的 id = 放进「更多编辑」并在控制台说一声（新加一项忘了登记）。 */
export function layoutContextMenu(pop: ContextPopup): ContextBand[] {
  const items = pop.items.filter((it) => !it.disabled);
  const of = (band: Band, tier?: Tier): SelectionWindowItem[] =>
    CONTEXT_TABLE.filter((r) => r.band === band && (!tier || r.tier === tier)).flatMap((r) => items.filter((it) => it.id === r.id).slice(0, 1)).map(withIcon);
  const stray = items.filter((it) => !ROW.has(it.id));
  for (const it of stray) console.warn(`右键中心表里没有 ${it.id}：先放进「更多编辑」`);
  const cell = (item: SelectionWindowItem, recommended = false, grid = false): ContextCell => ({ item, ...(recommended ? { recommended: true as const } : {}), ...(grid ? { childrenAsGrid: true as const } : {}) });
  const more = (id: string, label: string, children: readonly SelectionWindowItem[]): SelectionWindowItem => ({ id, label, icon: "more", children });
  const bands: ContextBand[] = [];

  // 编辑
  const rankOf = (it: SelectionWindowItem): number | undefined => ROW.get(it.id)?.rec?.[pop.fp];
  const fixed = of("edit", "fixed");
  const rest = [...of("edit").filter((it) => ROW.get(it.id)!.tier !== "fixed"), ...stray];
  // 第一行 = 固定段（最多三格）+ 第四格「更多编辑」；第二行 = 推荐格（最多四格）
  const rec = rest.filter((it) => rankOf(it) !== undefined).sort((a, b) => rankOf(a)! - rankOf(b)!).slice(0, COLS);
  const edit: (ContextCell | null)[] = fixed.slice(0, COLS - 1).map((it) => cell(it));
  if (rest.length) { while (edit.length < COLS - 1) edit.push(null); edit.push(cell(more("more:edit", "更多编辑", rest), false, true)); }
  edit.push(...rec.map((it) => cell(it, true)));
  if (edit.some((c) => c)) bands.push({ title: TITLE.edit, cells: edit });

  // 层次编辑：交了的照表的先后排格子
  const hier = of("hierarchy").map((it) => cell(it, false, ROW.get(it.id)!.grid === true));
  if (hier.length) bands.push({ title: TITLE.hierarchy, cells: hier });

  // 选择
  const selCells: (ContextCell | null)[] = of("select", "cell").map((it) => cell(it));
  const selMore = of("select", "more");
  if (selMore.length) selCells.push(cell(more("more:select", "更多选择", selMore), false, true));   // 点开也是格子（同「更多编辑」；2026-12-03 更多选择的图标画好了）
  if (selCells.length) bands.push({ title: TITLE.select, cells: selCells });

  // 这一层
  if (pop.on === "self") {
    const layer = of("layer").map((it) => cell(it));
    if (layer.length) bands.push({ title: TITLE.layer, cells: layer });
  }
  return bands;
}
/** 图标只从中心表来（项上写了的不看）。 */
function withIcon(it: SelectionWindowItem): SelectionWindowItem {
  const icon = ROW.get(it.id)?.icon;
  const { icon: _drop, ...rest } = it;
  return icon ? { ...rest, icon } : rest;
}
