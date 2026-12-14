// src/user-space/interaction/lists/hierarchy.ts —— 层级那一张清单：一行一个物体（一份摆出来的部件），第一行是根。
// created 2026-12-06 by Claude Fable 5.2。讨论 ai-docs/talks/20261206-hierarchy-window-architecture.md；行为照老程序的层级窗口（src/app/hierarchy-window.ts，user 10-30 定的那几条）。
// 每样知识的主人：
//   · 场景里摆了什么、谁是谁的孩子、照什么先后 = occurrence 的表（数据基座；这里只读）。
//   · 排成行、同一个定义的几份合成一行（×N，手风琴：同一个父亲底下一次只摊开一组）= 这里。不进撤销、不进数据基座。
//   · 展开着哪些、合不合成一行 = 工作台的视图（跟着文件走；user 2026-12-07：「可以，顺便这种数据版本错误丢了就丢了，不敏感」）。这里读、写那两个键，不自己另记一份。
//   · 点一行 = 画布上点中同一个部件的那条规矩（「选」的 partClickCalls / sameAssetCalls）；行不在现在这一层 = 不选、不跳层、说一句（user 12-07：「单击孩子……不应该自动跳到父亲」「只有当前层级的孩子能选。然后两边对齐」）；双击 = 进去。
//   · 行尾的格子：眼睛 = 部件上的 hidden，锁 = locked，锁定选择 = select_locked（写这一份自己的覆盖；怎么写只有「选」的 partFlagCalls 一份，藏起、锁定选择顺手从 Selection 拿掉）；改名 = 定义上的 name；
//     拖到别的行底下 = part.set_parent（世界里不动；路线 = 「选」的 routeBetween）；同一个父亲底下拖 = document.part.reorder。都是一步、进撤销。
//   · 右键一行 = 和画布上右键同一个部件一样（底座的 context，点中的是什么由这里交，不在画布上拾取；弹出来的钉在这一行上）：现在这一层的孩子 = 「孩子」那一份，现在在的这一层那一行 = 「自己」那一份（同点在空处），别的层的行 = 不弹、说一句（和单击一样）。
//   · 行长什么样、怎么拖 = 界面那一侧的树形列表；这里交出去的只有数据（ui-interface.ts 的 ListDisplay）。
//   · 新出来的部件（2026-12-07，user：「新建组件之类的的时候层级面板能不能对应有展开和提示动画，比如闪一下」）：每排一次记下整棵树里有哪些路径，
//     和上一次比多出来的、而且父亲不是新的（最上面那几个）= 一路展开到它、这一份清单里带 fresh 记号。不认识是哪条命令做的（做成组件、炸开、合并进这个、复制、撤销回来的都算）。
//     窗关着时不记；开窗那一次只记、不闪。
// 2026-12-14（Claude Opus 5.5，tentative；user：「层级的右边小按钮占的空间太多了」「改名可以收到...里面吧」「眼睛和锁能不能合租一个图标」→「甲 + 页头三选一 + 划过去批量改 + Alt+点眼睛 solo。tentative，做」
//   「亮鼠标才是可以选吧」）：行尾只留两样——「状态」（眼睛做底；锁着 = 右下角一把小锁，锁定了选择 = 左下角一个带斜杠的箭头；能选的时候不挂）和每一行的「…」（每一行都画：user 12-14「ipad右键不方便」）。
//   点状态改哪一样 = 页头三选一（眼睛 / 锁 / 锁定选择，这扇窗里记着，不进文件）；按住划过几行 = 一步改完（照第一行改完的样子）；Alt+点眼睛 = 只显示这一份（同一个父亲底下的别的都藏起，再 Alt+点 = 都显示）。
//   改名、上移、下移、锁、锁定选择、修改器…、更多（= 右键菜单）收进「…」。行尾的眼睛、锁、锁定选择三格和修改器的小图标拿掉了。
// 2026-12-07（Claude Opus 5.5，UX 表第 102 件）：展开着哪些、合不合成一行进工作台的视图；标题栏上「合成一行」的开关；行尾锁、锁定选择两格；右键一行。
import { modifierBadges } from "../modifier-badges.ts";
import type { AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../../document-model/undo/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import { HIDDEN, LOCKED, SELECT_LOCKED, effectiveProperty, hiddenOf, lockedOf, partsOf, selectLockedOf, type OccurrenceId, type Occurrences } from "../../../document-model/expansion/index.ts";
import { readEditorScene } from "../../../../lib/editor-scene/index.ts";
import { movedPartCalls, partClickCalls, partFlagCalls, partHit, sameAssetCalls } from "../../../systems/select/index.ts";
import type { PickHit } from "../../../systems/pick/index.ts";
import { routeBetween } from "../../../systems/select/route.ts";
import { LIST_RENAME, type InteractionActionItem, type ListAction, type ListDisplay, type ListMark, type ListRow, type ListStatus } from "../ui-interface.ts";
import type { InteractionList } from "./list.ts";
import { assetIcon, assetName, renameAsset } from "../asset-name.ts";

/** 页头的搜索框（2026-12-10 照 Blender 大纲视图摆出来）：还没做——行只排展开着的几枝，要搜到折着的得走整棵树。 */
const SEARCH = { placeholder: "搜索名字", disabled: "还没做" } as const;
export interface HierarchyDeps {
  readonly doc: { readonly reader: AssetReader; occurrences(root: Guid): Occurrences; subscribeChanges(want: { readonly json?: boolean; readonly tables?: boolean }): { take(): unknown; close(): void } };
  readonly scene: Guid;
  /** 现在在哪一层（工作台的视图）。 */
  layerPath(): readonly string[];
  setLayerPath(path: readonly string[]): void;
  /** 点了行上修改器的小图标：看这一份（从根下来的路）的修改器（交互内核递：物件设置窗口盯着它、开「修改器」那一页）。不递 = 点了什么都不做。 */
  showModifiers?(path: readonly string[]): void;
  /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。说的话：done = 做成了说的那一句。 */
  step(calls: readonly ApiCall[], label: string, o?: { readonly done?: string }): boolean;
  say(text: string): void;
  refuse(text: string): void;
  /** 展开着哪些、合不合成一行（工作台的视图；按这个场景记）。 */
  expanded(): readonly string[];
  setExpanded(ids: readonly string[]): void;
  merged(): boolean;
  setMerged(on: boolean): void;
  /** 右键一行：hit = 点中的那一份部件（null = 现在在的这一层自己，同点在空处）；弹出来的钉在 row 那一行上。 */
  context(hit: PickHit | null, row: string): void;
}
/** 标题栏上「合成一行」那个开关的 id。 */
const MERGE_OPTION = "merge";
/** 行尾的格子（眼睛、锁、锁定选择；文件模型交出 LOCKED / lockedOf = user 2026-12-07 批「可以」）：哪个 property、怎么读；开着 / 关着时格子上的图标和悬停的话；点了这一步叫什么、做完说什么（[开, 关]）。 */
const FLAG_CELLS: readonly { readonly id: string; readonly flag: string; readonly read: (v: Json | undefined) => boolean; readonly icon: readonly [string, string]; readonly tip: readonly [string, string]; readonly step: readonly [string, string]; readonly did: readonly [string, string] }[] = [
  { id: "eye", flag: HIDDEN, read: hiddenOf, icon: ["visibility-hide", "visibility-show"], tip: ["藏着；点了 = 显示", "点了 = 藏起来"], step: ["藏起来", "显示"], did: ["藏起了", "显示了"] },
  { id: "lock", flag: LOCKED, read: lockedOf, icon: ["lock", "unlock"], tip: ["锁着（不能改）；点了 = 解锁", "点了 = 锁上（不能改）"], step: ["锁上", "解锁"], did: ["锁上了", "解锁了"] },
  { id: "selectLock", flag: SELECT_LOCKED, read: selectLockedOf, icon: ["select-lock", "select"], tip: ["锁定了选择（点不中、框不中）；点了 = 解开", "点了 = 锁定选择（点不中、框不中，照样看得见）"], step: ["锁定选择", "解开锁定选择"], did: ["锁定了选择：", "解开了锁定选择："] },
];

/** 页头「点状态改哪一样」的三样（id = FLAG_CELLS 的 id）。 */
const STATUS_MODES = [
  { id: "eye", icon: "visibility-show", label: "点状态 = 显示 / 藏起（Alt+点 = 只显示这一份）" },
  { id: "lock", icon: "lock", label: "点状态 = 锁上 / 解锁" },
  { id: "selectLock", icon: "select-lock", label: "点状态 = 锁定选择 / 解开" },
] as const;
/** 「…」里的几项的 id。 */
const M_UP = "up", M_DOWN = "down", M_MODS = "modifiers", M_CONTEXT = "context", M_FLAG = "flag:";
const TITLE = "层级";
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const startsWith = (p: readonly string[], head: readonly string[]): boolean => p.length >= head.length && head.every((x, i) => x === p[i]);

// 行的 id：一份部件 = "p:" + 从根下来的部件 GUID（用 / 连；根 = "p:"）；合起来的几份 = "x:" + 父亲的路径 + "|" + 那个定义的 GUID。
const instanceRow = (path: readonly string[]): string => `p:${path.join("/")}`;
const copiesRow = (parent: readonly string[], asset: Guid): string => `x:${parent.join("/")}|${asset}`;
type RowRef = { readonly kind: "instance"; readonly path: string[] } | { readonly kind: "copies"; readonly parent: string[]; readonly asset: Guid };
function parseRow(id: string): RowRef | null {
  const split = (s: string): string[] => (s === "" ? [] : s.split("/"));
  if (id.startsWith("p:")) return { kind: "instance", path: split(id.slice(2)) };
  if (id.startsWith("x:")) { const k = id.lastIndexOf("|"); return k < 0 ? null : { kind: "copies", parent: split(id.slice(2, k)), asset: id.slice(k + 1) as Guid }; }
  return null;
}

export function openHierarchyList(d: HierarchyDeps): InteractionList {
  const { doc, scene } = d;
  const dc = doc.subscribeChanges({ json: true });
  dc.take();
  /** 页头「点状态改哪一样」（这扇窗里记着，不进文件；开窗 = 眼睛）。 */
  let mode: (typeof STATUS_MODES)[number]["id"] = "eye";
  let isOpen = false, dirty = true, shown: Omit<ListDisplay, "pages"> | null = null, shownJson = "";
  /** 展开着的行（行的 id）：一份部件 = 它的孩子露着；合起来的几份 = 摊开着。住工作台的视图：每次排行、每个动作开头从视图读一份，改了写回去（一样就不写）。 */
  let expanded = new Set<string>(d.expanded());
  const loadExpanded = (): void => { expanded = new Set(d.expanded()); };
  const saveExpanded = (): void => { const now = d.expanded(); if (now.length !== expanded.size || now.some((x) => !expanded.has(x))) d.setExpanded([...expanded]); };
  /** 上次看到的视图里那两个键（变了 = 重排）。 */
  let viewSeen = "";
  const viewNow = (): string => JSON.stringify([d.expanded(), d.merged()]);
  /** 上次看到的「现在在哪一层」：变了 = 一路展开到那里。 */
  let layerSeen: readonly string[] | null = null;
  /** 上次排的时候整棵树里有哪些路径（部件 GUID 用 / 连）；null = 还没记（窗关着、刚开）。 */
  let known: Set<string> | null = null;

  const sceneNow = () => readEditorScene(doc.reader, scene);
  const nameOf = (asset: Guid): string | null => assetName(doc.reader, asset);   // 名字的读法、改名的写法 = ../asset-name.ts（和物件设置窗口共用）
  /** 给人看的名字：没起名 = 定义的 GUID 的头四位（随手的标签，不是身份）。 */
  const labelOf = (asset: Guid): string => nameOf(asset) ?? asset.slice(0, 4);
  /** 这一份部件自己的眼睛（不算上面传下来的）。 */
  const hiddenNow = (owner: Guid, part: string, asset: Guid): boolean => hiddenOf(effectiveProperty(doc.reader, owner, part, asset, HIDDEN));
  /** 同一个父亲底下摊开这一组 = 别的组收起（手风琴）。 */
  const openCopies = (id: string): void => { const head = id.slice(0, id.lastIndexOf("|") + 1); for (const k of [...expanded]) if (k !== id && k.startsWith(head)) expanded.delete(k); expanded.add(id); };

  /** 上一次跟的时候新出来的部件（路径）：这一份清单里带 fresh 记号。 */
  let fresh = new Set<string>();
  /** 上游变了的那一下先跟一遍：进了别的一层 = 一路展开到那里（之后人可以自己收起）；和上次比新出来的部件 = 一路展开到它、记成 fresh；
   *  展开着哪些有变 = 写回视图。写只在这里，排行（build）只读（display 是算出来的只读数据，2026-12-07 Claude Fable 5.2）。 */
  function follow(): void {
    fresh = new Set();
    const sc = sceneNow();
    if (!sc) return;
    loadExpanded();
    const t = doc.occurrences(sc.root), lp = d.layerPath();
    /** 一路展开到 path 那一行露出来（path 自己不展开；同一个定义的几份合着 = 摊开那一组）。 */
    const reveal = (path: readonly string[]): void => {
      let id: OccurrenceId | undefined = t.root;
      for (let i = 0; i < path.length && id !== undefined; i++) {
        expanded.add(instanceRow(path.slice(0, i)));
        const child: OccurrenceId | undefined = t.occurrence(path.slice(0, i + 1));
        if (child !== undefined && t.children(id).filter((c) => t.asset(c) === t.asset(child)).length > 1) openCopies(copiesRow(path.slice(0, i), t.asset(child)));
        id = child;
      }
    };
    if (layerSeen === null || !same(layerSeen, lp)) { layerSeen = [...lp]; reveal(lp); }
    const all = new Set<string>();
    const collect = (id: OccurrenceId, path: readonly string[]): void => { for (const k of t.children(id)) { const p = [...path, t.part(k)!]; all.add(p.join("/")); collect(k, p); } };
    collect(t.root, []);
    if (known !== null) for (const key of all) {
      if (known.has(key)) continue;
      const path = key.split("/"), up = path.slice(0, -1).join("/");
      if (path.length > 1 && !known.has(up)) continue;   // 父亲也是新的：只标最上面那个
      fresh.add(key); reveal(path);
    }
    known = all;
    saveExpanded();
  }

  function build(): Omit<ListDisplay, "pages"> | null {
    loadExpanded();
    const merged = d.merged();
    const options = [{ id: MERGE_OPTION, icon: "copy", label: "同一个定义的几份合成一行", on: merged }];
    const sc = sceneNow();
    if (!sc) return { title: TITLE, rows: [], minDragDepth: 1, options, help: null, search: SEARCH, commands: [], empty: null, statusModes: null };
    const t = doc.occurrences(sc.root), lp = d.layerPath();
    // 只看现在这一层的选区（2026-12-07，user：「不清，只是不看。保留，回来的时候还是一样」）：别的层的选区留在数据里、不标，回到那一层照原样（和画布、命令读的是同一批；「选」的 selectionView 同一条）
    const selected = new Set(sc.selected.filter((p) => p.length === lp.length + 1 && lp.every((x, i) => x === p[i])).map((p) => p.join("/")));
    const rows: ListRow[] = [];
    const icon = (asset: Guid): string => assetIcon(doc.reader, asset);
    /** 行尾的状态：each = 这一行管的那几份（owner 底下的 part / asset），全开着才算开着。 */
    const statusOf = (owner: Guid, each: readonly { readonly part: string; readonly asset: Guid }[]): ListStatus => {
      const on = (c: (typeof FLAG_CELLS)[number]): boolean => each.every((k) => c.read(effectiveProperty(doc.reader, owner, k.part, k.asset, c.flag)));
      const [h, l, s] = FLAG_CELLS.map(on), now = [h ? "藏着" : "显示着", ...(l ? ["锁着"] : []), ...(s ? ["锁定了选择"] : [])].join(" · ");
      const c = FLAG_CELLS.find((x) => x.id === mode)!, will = c.step[on(c) ? 1 : 0];
      return { icon: h ? "visibility-hide" : "visibility-show", ...(h ? { dim: true } : {}),
        badges: [...(l ? [{ icon: "badge-lock", corner: "bottom-right" as const }] : []), ...(s ? [{ icon: "badge-select-off", corner: "bottom-left" as const }] : [])],
        label: `${now}；点了 = ${will}${mode === "eye" ? "（Alt+点 = 只显示这一份）" : ""}；按住往上下划 = 划过的都一样` };
    };
    /** 「…」里的几项：each 同上；flags = 这一行管的那几份的锁、锁定选择现在是什么样。 */
    const menuOf = (owner: Guid | null, each: readonly { readonly part: string; readonly asset: Guid }[], o: { readonly order: boolean; readonly asset: Guid; readonly up: boolean; readonly down: boolean }): InteractionActionItem[] => {
      const items: InteractionActionItem[] = [{ id: LIST_RENAME, label: "改名", icon: "rename" }];
      if (o.order) items.push({ id: M_UP, label: "上移", icon: "chevron-up", ...(o.up ? {} : { disabled: "已经在最上面" }) }, { id: M_DOWN, label: "下移", icon: "chevron-down", ...(o.down ? {} : { disabled: "已经在最下面" }) });
      if (owner !== null) for (const c of FLAG_CELLS.slice(1)) {
        const on = each.every((k) => c.read(effectiveProperty(doc.reader, owner, k.part, k.asset, c.flag)));
        items.push({ id: M_FLAG + c.id, label: c.step[on ? 1 : 0], icon: c.icon[on ? 1 : 0] });
      }
      if (modifierBadges(doc.reader, o.asset).length) items.push({ id: M_MODS, label: "修改器…", icon: "modifier" });
      items.push({ id: M_CONTEXT, label: "更多…（同右键）", icon: "more" });
      return items;
    };
    /** 一份部件在它父亲的清单里能不能上移、下移。 */
    const orderOf = (owner: Guid, part: string): { readonly up: boolean; readonly down: boolean } => {
      const list = partsOf(doc.reader, owner);
      if (list === "unreadable") return { up: false, down: false };
      const i = list.findIndex((x) => x.guid === part);
      return { up: i > 0, down: i >= 0 && i < list.length - 1 };
    };
    const walk = (id: OccurrenceId, path: readonly string[], depth: number, band: boolean): void => {
      const asset = t.asset(id), kids = t.children(id), rowId = instanceRow(path), open = expanded.has(rowId);
      const parent = t.parent(id), part = t.part(id);
      const hidden = parent !== null && part !== null && hiddenNow(t.asset(parent), part, asset);
      const marks: ListMark[] = [];
      if (path.length && selected.has(path.join("/"))) marks.push("selected");
      if (same(path, lp)) marks.push("here");
      if (hidden) marks.push("hidden");
      if (band) marks.push("band");
      if (path.length && fresh.has(path.join("/"))) marks.push("fresh");
      const name = nameOf(asset);
      rows.push({ id: rowId, depth, label: name ?? asset.slice(0, 4), ...(name === null ? { unnamed: true as const } : {}), icon: icon(asset), caret: kids.length ? (open ? "open" : "closed") : null,
        marks, cells: [], rename: true, drag: path.length > 0 && !t.locked(id),
        ...(parent !== null && part !== null ? (() => { const ord = orderOf(t.asset(parent), part); return { status: statusOf(t.asset(parent), [{ part, asset }]), menu: menuOf(t.asset(parent), [{ part, asset }], { order: true, asset, ...ord }) }; })() : { menu: menuOf(null, [], { order: false, asset, up: false, down: false }) }) });
      if (!open) return;
      // 同一个定义摆了几份 = 合成一行（照第一份出现的位置）
      const groups = new Map<Guid, OccurrenceId[]>();
      for (const k of kids) { const a = merged ? t.asset(k) : (`${t.part(k)}` as Guid), g = groups.get(a); if (g) g.push(k); else groups.set(a, [k]); }   // 不合成一行 = 每一份各一组
      for (const [a, g] of groups) {
        const pathOf = (k: OccurrenceId): string[] => [...path, t.part(k)!];
        if (g.length === 1) { walk(g[0], pathOf(g[0]), depth + 1, band); continue; }
        const cid = copiesRow(path, a), spread = expanded.has(cid), cname = nameOf(a);
        const allHidden = g.every((k) => hiddenNow(asset, t.part(k)!, a));
        const cm: ListMark[] = [];
        if (!spread && g.some((k) => selected.has(pathOf(k).join("/")))) cm.push("selected");   // 收着时里面有选着的 = 整行亮
        if (allHidden) cm.push("hidden");
        if (!spread && g.some((k) => fresh.has(pathOf(k).join("/")))) cm.push("fresh");   // 收着时里面有新出来的 = 整行闪
        if (band || spread) cm.push("band");
        rows.push({ id: cid, depth: depth + 1, label: cname ?? a.slice(0, 4), ...(cname === null ? { unnamed: true as const } : {}), icon: icon(a), caret: null, marks: cm,
          count: { n: g.length, open: spread }, cells: [], rename: true, drag: false,
          status: statusOf(asset, g.map((k) => ({ part: t.part(k)!, asset: a }))), menu: menuOf(asset, g.map((k) => ({ part: t.part(k)!, asset: a })), { order: false, asset: a, up: false, down: false }) });
        if (spread) for (const k of g) walk(k, pathOf(k), depth + 1, true);   // 摊开的几份是同一层的兄弟：同一深度，用一条线圈住（不是孩子）
      }
    };
    walk(t.root, [], 0, false);
    return { title: TITLE, rows, minDragDepth: 1, options, help: null, search: SEARCH, commands: [], empty: null, statusModes: { items: STATUS_MODES, current: mode } };
  }

  // ---------- 行上的动作 ----------
  /** 一份部件「点在哪」：没在画布上点，就当点在它的原点上（世界坐标）；它摆的定义。给「选」的 partHit / partClickCalls。 */
  const whereOf = (t: Occurrences, id: OccurrenceId): { readonly at: { readonly x: number; readonly y: number; readonly z: number }; readonly asset: Guid } => {
    const m = t.matrix(id);
    return { at: { x: m[3], y: m[7], z: m[11] }, asset: t.asset(id) };
  };
  /** 走到那一层（已经在 = 不动）。 */
  const goTo = (path: readonly string[]): void => { if (!same(d.layerPath(), path)) d.setLayerPath([...path]); };
  function tap(a: Extract<ListAction, { kind: "tap" }>, r: RowRef, t: Occurrences): void {
    if (r.kind === "copies") {
      const pid = t.occurrence(r.parent);
      if (pid === undefined) return;
      const first = t.children(pid).find((k) => t.asset(k) === r.asset);
      if (first === undefined) return;
      if (!same(d.layerPath(), r.parent)) { d.refuse("不在现在这一层，选不了（双击它的父亲进去）"); return; }
      const calls = sameAssetCalls(doc.reader, scene, r.parent, t.part(first)!, a.shift ? "add" : a.ctrl ? "remove" : "replace", (p) => { const i = t.occurrence(p); return i !== undefined && !t.selectLocked(i); });
      d.step(calls, "选", { done: `选了「${labelOf(r.asset)}」的每一份` });
      return;
    }
    const id = t.occurrence(r.path);
    if (id === undefined) return;
    if (!r.path.length) { goTo([]); d.say("到了最外面一层"); return; }
    if (a.clicks >= 2) { goTo(r.path); d.say(`进到「${labelOf(t.asset(id))}」里面`); return; }   // 双击一行 = 进去编辑（写视图，不是命令）
    if (t.selectLocked(id)) { d.refuse("锁定了选择，选不了"); return; }
    const parent = r.path.slice(0, -1);
    if (!same(d.layerPath(), parent)) { const lp = d.layerPath(); d.refuse(r.path.length <= lp.length && r.path.every((x, i) => x === lp[i]) ? "现在就在它里面（双击它的父亲 = 出去）" : "不在现在这一层，选不了（双击它的父亲进去）"); return; }   // user 12-07：单击不跳层；只有现在这一层的孩子能选，和画布对齐
    d.step(partClickCalls(doc.reader, scene, parent, r.path[r.path.length - 1], a.shift || a.ctrl ? "toggle" : "replace", whereOf(t, id)), "选", { done: `选了「${labelOf(t.asset(id))}」` });
  }
  /** 一行管的那几份：父亲的路、父亲摆的定义、几份部件（一份部件 / 合起来的每一份）。根那一行没有 = null。 */
  function targetsOf(r: RowRef, t: Occurrences): { readonly parent: readonly string[]; readonly pid: OccurrenceId; readonly owner: Guid; readonly kids: readonly OccurrenceId[] } | null {
    const parent = r.kind === "copies" ? r.parent : r.path.slice(0, -1), pid = r.kind === "instance" && !r.path.length ? undefined : t.occurrence(parent);
    if (pid === undefined) return null;
    const kids = r.kind === "copies" ? t.children(pid).filter((k) => t.asset(k) === r.asset) : [t.occurrence(r.path)].filter((k): k is OccurrenceId => k !== undefined);
    return kids.length ? { parent, pid, owner: t.asset(pid), kids } : null;
  }
  const flagOn = (c: (typeof FLAG_CELLS)[number], owner: Guid, kids: readonly OccurrenceId[], t: Occurrences): boolean => kids.every((k) => c.read(effectiveProperty(doc.reader, owner, t.part(k)!, t.asset(k), c.flag)));
  /** 把几行的同一样开关都改成 on（写法只有 partFlagCalls 一份）：一步。 */
  function setFlag(refs: readonly RowRef[], t: Occurrences, c: (typeof FLAG_CELLS)[number], on: boolean, done: string): void {
    const calls: ApiCall[] = [];
    for (const r of refs) { const g = targetsOf(r, t); if (g) calls.push(...partFlagCalls(doc.reader, scene, g.parent, g.owner, g.kids.map((k) => t.part(k)!), c.flag, on)); }
    if (calls.length) d.step(calls, c.step[on ? 0 : 1], { done });
  }
  /** 点了状态、划过几行的状态：照页头选的那一样，改成和第一行改完一样；Alt+点眼睛（单击）= 只显示这一份。 */
  function status(rows: readonly string[], alt: boolean, t: Occurrences): void {
    const refs = rows.map(parseRow).filter((r): r is RowRef => r !== null && targetsOf(r, t) !== null);
    if (!refs.length) return;
    const c = FLAG_CELLS.find((x) => x.id === mode)!, first = targetsOf(refs[0], t)!, name = labelOf(t.asset(first.kids[0]));
    if (alt && mode === "eye" && refs.length === 1) {   // solo：同一个父亲底下的别的都藏起；已经是只显示它 = 都显示
      const others = t.children(first.pid).filter((k) => !first.kids.includes(k)), hide = FLAG_CELLS[0];
      if (!others.length) return;
      const solo = !flagOn(hide, first.owner, first.kids, t) && others.every((k) => flagOn(hide, first.owner, [k], t));
      const g = (ks: readonly OccurrenceId[]) => ks.map((k) => t.part(k)!);
      const calls = solo ? partFlagCalls(doc.reader, scene, first.parent, first.owner, g(others), hide.flag, false)
        : [...partFlagCalls(doc.reader, scene, first.parent, first.owner, g(others), hide.flag, true), ...partFlagCalls(doc.reader, scene, first.parent, first.owner, g(first.kids), hide.flag, false)];
      d.step(calls, solo ? "都显示" : "只显示这一份", { done: solo ? "旁边的都显示了" : `只显示「${name}」（同一层的别的都藏起了；再 Alt+点 = 都显示）` });
      return;
    }
    const on = !flagOn(c, first.owner, first.kids, t), k = on ? 0 : 1;
    setFlag(refs, t, c, on, `${c.did[k]}「${name}」${refs.length > 1 ? `等 ${refs.length} 行` : ""}`);
  }
  /** 「…」里的一项。 */
  function menu(r: RowRef, item: string, t: Occurrences, row: string): void {
    if (item === M_CONTEXT) { context(r, t, row); return; }
    const g = targetsOf(r, t);
    if (item === M_MODS) {
      const path = r.kind === "copies" ? (g ? [...r.parent, t.part(g.kids[0])!] : null) : r.path;
      if (path && d.showModifiers) d.showModifiers(path);
      return;
    }
    if (!g) return;
    if (item.startsWith(M_FLAG)) {
      const c = FLAG_CELLS.find((x) => x.id === item.slice(M_FLAG.length));
      if (!c) return;
      const on = !flagOn(c, g.owner, g.kids, t), k = on ? 0 : 1;
      setFlag([r], t, c, on, `${c.did[k]}「${labelOf(t.asset(g.kids[0]))}」${g.kids.length > 1 ? `（${g.kids.length} 份）` : ""}`);
      return;
    }
    if ((item === M_UP || item === M_DOWN) && r.kind === "instance") {   // 不拖也能排先后：在父亲的清单里和旁边那一份换位置
      const list = partsOf(doc.reader, g.owner), part = r.path[r.path.length - 1];
      if (list === "unreadable") return;
      const i = list.findIndex((x) => x.guid === part), j = item === M_UP ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= list.length) return;
      const before = item === M_UP ? list[j].guid : list[j + 1]?.guid ?? null;
      d.step([{ name: "document.part.reorder", args: { owner: g.owner, part, ...(before !== null ? { before } : {}) } }], item === M_UP ? "上移" : "下移", { done: `${item === M_UP ? "上移" : "下移"}了「${labelOf(t.asset(g.kids[0]))}」` });
    }
  }
  /** 右键一行（同画布上右键同一个部件）：现在这一层的孩子、现在在的这一层那一行才弹；合起来的一行 = 先选上每一份（同单击它），再照第一份弹。 */
  function context(r: RowRef, t: Occurrences, row: string): void {
    const lp = d.layerPath();
    if (r.kind === "instance" && same(r.path, lp)) { d.context(null, row); return; }   // 现在在的这一层自己 = 同点在空处
    const parent = r.kind === "copies" ? r.parent : r.path.slice(0, -1);
    if (!same(parent, lp)) { d.refuse("不在现在这一层（双击它的父亲进去再右键）"); return; }
    const pid = t.occurrence(parent);
    if (pid === undefined) return;
    if (r.kind === "copies") {
      const copies = t.children(pid).filter((k) => t.asset(k) === r.asset);
      if (!copies.length) return;
      if (copies.every((k) => t.selectLocked(k))) { d.refuse("锁定了选择，选不了"); return; }
      const sc = sceneNow(), sel = new Set((sc?.selected ?? []).map((p) => p.join("/")));
      if (!copies.every((k) => t.selectLocked(k) || sel.has([...parent, t.part(k)!].join("/")))) {
        const calls = sameAssetCalls(doc.reader, scene, parent, t.part(copies[0])!, "replace", (p) => { const i = t.occurrence(p); return i !== undefined && !t.selectLocked(i); });
        if (!d.step(calls, "选", { done: `选了「${labelOf(r.asset)}」的每一份` })) return;
      }
      const first = copies.find((k) => !t.selectLocked(k))!;
      d.context(partHit([...parent, t.part(first)!], whereOf(t, first), { locked: t.locked(first), selectLocked: false }), row);
      return;
    }
    const id = t.occurrence(r.path);
    if (id === undefined) return;
    if (t.selectLocked(id)) { d.refuse("锁定了选择，选不了"); return; }
    d.context(partHit(r.path, whereOf(t, id), { locked: t.locked(id), selectLocked: false }), row);
  }
  function rename(r: RowRef, t: Occurrences, to: string): void {
    const asset = r.kind === "copies" ? r.asset : (() => { const id = t.occurrence(r.path); return id === undefined ? null : t.asset(id); })();
    if (asset === null) return;
    renameAsset(doc.reader, asset, to, d);
  }
  function drop(a: Extract<ListAction, { kind: "drop" }>, r: RowRef, t: Occurrences, root: Guid): void {
    const onto = parseRow(a.parent), bef = a.before === null ? null : parseRow(a.before);
    if (r.kind !== "instance" || !r.path.length) { d.refuse("这一行拖不走"); return; }
    if (!onto || onto.kind !== "instance") { d.refuse("合起来的一行放不进去：先点「×N」摊开，再放到其中一份里"); return; }
    const p = r.path, from = p.slice(0, -1), g = p[p.length - 1], q = onto.path;
    const fid = t.occurrence(from), qid = t.occurrence(q), me = t.occurrence(p);
    if (fid === undefined || qid === undefined || me === undefined) return;
    if (startsWith(q, p)) { d.refuse("放不进自己里面"); return; }
    const O = t.asset(fid), D = t.asset(qid), name = labelOf(t.asset(me));
    // 排到谁前面：那一行得是新父亲的直接孩子（合起来的一行 = 它的第一份）
    let before: string | null = null;
    if (bef?.kind === "instance" && bef.path.length && same(bef.path.slice(0, -1), q)) before = bef.path[bef.path.length - 1];
    else if (bef?.kind === "copies" && same(bef.parent, q)) { const k = t.children(qid).find((c) => t.asset(c) === bef.asset); before = k === undefined ? null : t.part(k); }
    if (same(from, q)) {   // 同一个父亲底下 = 排序
      if (before === g) return;
      const list = partsOf(doc.reader, O), i = list === "unreadable" ? -1 : list.findIndex((x) => x.guid === g);
      if (list !== "unreadable" && (before === null ? i === list.length - 1 : list[i + 1]?.guid === before)) return;   // 已经在那个位置
      d.step([{ name: "document.part.reorder", args: { owner: O, part: g, ...(before !== null ? { before } : {}) } }], "排序", { done: `排了「${name}」的位置` });
      return;
    }
    if (O === D) { d.refuse(`「${name}」原来的父亲和新的父亲摆的是同一个定义，换不了`); return; }
    const route = routeBetween(doc.reader, root, from, q);
    if ("unreadable" in route) { d.refuse("换父亲：路上有一层的摆放读不懂"); return; }
    const np = [...q, g];
    const calls: ApiCall[] = [{ name: "part.set_parent", args: { owner: O, parts: [g], new_owner: D, ...(Object.keys(route).length ? { route } : {}), ...(before !== null ? { before } : {}) } },
      ...movedPartCalls(doc.reader, scene, p, np)];
    if (!d.step(calls, "换父亲", { done: `把「${name}」挪到了「${labelOf(D)}」底下（位置不动）` })) return;
    if (doc.occurrences(root).occurrence(np) === undefined) return;   // 命令自己说了做不了：什么都没变
    // 展开着的、现在在哪一层：跟着换路径
    const oldKey = p.join("/"), newKey = np.join("/"), re = (s: string): string => (s === oldKey || s.startsWith(`${oldKey}/`) || s.startsWith(`${oldKey}|`) ? newKey + s.slice(oldKey.length) : s);
    for (const k of [...expanded]) { const head = k.slice(0, 2), moved = re(k.slice(2)); if (moved !== k.slice(2)) { expanded.delete(k); expanded.add(head + moved); } }
    expanded.add(instanceRow(q));
    const lp = d.layerPath();
    if (startsWith(lp, p)) { layerSeen = [...np, ...lp.slice(p.length)]; d.setLayerPath(layerSeen); }
  }

  return {
    get open() { return isOpen; },
    setOpen(on) { if (on === isOpen) return; isOpen = on; dirty = true; },
    changed() {
      const c = dc.take() !== null, l = layerSeen === null || !same(layerSeen, d.layerPath());
      if (c || l || known === null) follow();   // 上游变了、刚开窗：先跟一遍（会写视图），再看视图
      const v = viewNow();
      if (c || l || v !== viewSeen) { dirty = true; viewSeen = v; }
      return dirty;
    },
    display() {
      if (!isOpen) { shown = null; shownJson = ""; dirty = false; known = null; return null; }
      if (!dirty && shown) return shown;
      dirty = false;
      const next = build(), json = JSON.stringify(next);
      fresh = new Set();   // fresh 只在出现后的那一份清单里带着
      if (json !== shownJson || !shown) { shown = next; shownJson = json; }   // 排出来和上次一样 = 交回同一个对象
      return shown;
    },
    act(a) {
      dirty = true;
      if (a.kind === "option") { if (a.option === MERGE_OPTION) { const on = !d.merged(); d.setMerged(on); d.say(on ? "层级：同一个定义摆的几份合成一行" : "层级：每一份各一行"); } return; }
      if (a.kind === "page" || a.kind === "command") return;   // 换页归交互内核；层级这一页没有命令钮
      if (a.kind === "statusMode") { if (STATUS_MODES.some((m) => m.id === a.mode)) { mode = a.mode as typeof mode; d.say(STATUS_MODES.find((m) => m.id === a.mode)!.label); } return; }
      if (a.kind === "status") { const sc0 = sceneNow(); if (sc0) status(a.rows, a.alt, doc.occurrences(sc0.root)); return; }
      const sc = sceneNow(), r = parseRow(a.row);
      if (!sc || !r) return;
      const t = doc.occurrences(sc.root);
      loadExpanded();
      if (a.kind === "expand") { if (a.open) expanded.add(a.row); else expanded.delete(a.row); saveExpanded(); return; }
      if (a.kind === "count") { if (r.kind !== "copies") return; if (expanded.has(a.row)) expanded.delete(a.row); else openCopies(a.row); saveExpanded(); return; }
      if (a.kind === "tap") { tap(a, r, t); return; }
      if (a.kind === "rename") { rename(r, t, a.name); return; }
      if (a.kind === "context") { context(r, t, a.row); return; }
      if (a.kind === "menu") { menu(r, a.item, t, a.row); return; }
      if (a.kind === "cell") return;   // 层级这一页行尾没有格子了（2026-12-14）
      if (a.kind !== "drop") return;
      drop(a, r, t, sc.root);
      saveExpanded();
    },
    close() { dc.close(); },
  };
}
