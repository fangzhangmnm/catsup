// src/user-space/interaction/lists/hierarchy.ts —— 层级那一张清单：一行一个物体（一份摆出来的部件），第一行是根。
// created 2026-12-06 by Claude Fable 5.2。讨论 ai-docs/talks/20261206-hierarchy-window-architecture.md；行为照老程序的层级窗口（src/app/hierarchy-window.ts，user 10-30 定的那几条）。
// 每样知识的主人：
//   · 场景里摆了什么、谁是谁的孩子、照什么先后 = occurrence 的表（数据基座；这里只读）。
//   · 排成行、同一个定义的几份合成一行（×N，手风琴：同一个父亲底下一次只摊开一组）= 这里。不进撤销、不进数据基座。
//   · 展开着哪些、合不合成一行 = 工作台的视图（跟着文件走；user 2026-12-07：「可以，顺便这种数据版本错误丢了就丢了，不敏感」）。这里读、写那两个键，不自己另记一份。
//   · 点一行 = 画布上点中同一个部件的那条规矩（「选」的 partClickCalls / sameAssetCalls）；行不在现在这一层 = 不选、不跳层、说一句（user 12-07：「单击孩子……不应该自动跳到父亲」「只有当前层级的孩子能选。然后两边对齐」）；双击 = 进去。
//   · 行尾的格子：眼睛 = 部件上的 hidden，锁 = locked，锁定选择 = select_locked（写这一份自己的覆盖；怎么写只有「选」的 partGroupsFlagCalls 一份，藏起、锁定选择顺手从 Selection 拿掉）；改名 = 定义上的 name；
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
// 2026-12-17（Claude Opus 5.5，层次控件工单第 1 刀）：交互（折叠、划状态、改名、上移下移、拖的落点、「…」、新出来的闪）搬到公共层 ./hierarchy-control.ts，这里只交层级自己的：
//   有哪些行、一份部件的眼睛 / 锁怎么读怎么写、×N、点一行和右键一行、排先后和换父亲落成哪条命令。上面几条讲的行为没变；「…」多了移到最上、移到最下。
import { englishUI, uiText } from "../../../controller/ui-language.ts";
import { modifierBadges } from "../modifier-badges.ts";
import type { AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { Json } from "../../../document-model/undo/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import { HIDDEN, LOCKED, SELECT_LOCKED, effectiveProperty, hiddenOf, lockedOf, partsOf, selectLockedOf, type OccurrenceId, type Occurrences } from "../../../document-model/expansion/index.ts";
import { readEditorScene } from "../../../../lib/editor-scene/index.ts";
import { movedPartCalls, partClickCalls, partGroupsFlagCalls, partHit, sameAssetCalls } from "../../../systems/select/index.ts";
import type { PickHit } from "../../../systems/pick/index.ts";
import { routeBetween } from "../../../systems/select/route.ts";
import type { InteractionActionItem, ListAction, ListMark } from "../ui-interface.ts";
import type { InteractionList } from "./list.ts";
import { openHierarchyControl, type HierarchyNode, type HierarchyOpenRows, type HierarchySwitch } from "./hierarchy-control.ts";
import { assetIcon, assetLabel, assetName, assetNameCalls } from "../asset-name.ts";

/** 页头的搜索框（2026-12-10 照 Blender 大纲视图摆出来）：还没做——行只排展开着的几枝，要搜到折着的得走整棵树。 */
const SEARCH = { placeholder: uiText("搜索名字", "Search by name"), disabled: uiText("还没做", "Not available yet") } as const;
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
/** 行尾的状态能改的三样（文件模型交出 LOCKED / lockedOf = user 2026-12-07 批「可以」）：哪个 property、怎么读；别的几格照公共层的 HierarchySwitch。 */
const SWITCHES: readonly (HierarchySwitch & { readonly flag: string; readonly read: (v: Json | undefined) => boolean })[] = [
  { id: "eye", flag: HIDDEN, read: hiddenOf, icon: ["visibility-hide", "visibility-show"], step: [uiText("藏起来", "Hide"), uiText("显示", "Show")], did: ["藏起了", "显示了"], solo: true, mode: { icon: "visibility-show", label: "点状态 = 显示 / 藏起（Alt+点 = 只显示这一份）" } },
  { id: "lock", flag: LOCKED, read: lockedOf, icon: ["lock", "unlock"], step: [uiText("锁上", "Lock"), uiText("解锁", "Unlock")], did: ["锁上了", "解锁了"], inMenu: true, mode: { icon: "lock", label: "点状态 = 锁上 / 解锁" } },
  { id: "selectLock", flag: SELECT_LOCKED, read: selectLockedOf, icon: ["select-lock", "select"], step: [uiText("锁定选择", "Lock selection"), uiText("解开锁定选择", "Unlock selection")], did: ["锁定了选择：", "解开了锁定选择："], inMenu: true, mode: { icon: "select-lock", label: "点状态 = 锁定选择 / 解开" } },
];
/** 「…」里层级自己的两项的 id。 */
const M_MODS = "modifiers", M_CONTEXT = "context";
const TITLE = uiText("层级", "Hierarchy");
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const startsWith = (p: readonly string[], head: readonly string[]): boolean => p.length >= head.length && head.every((x, i) => x === p[i]);

// 行的 id：一份部件 = "p:" + 从根下来的部件 GUID（用 / 连；根 = "p:"）；合起来的几份 = "x:" + 父亲的路径 + "|" + 那个定义的 GUID。
const instanceRow = (path: readonly string[]): string => `p:${path.join("/")}`;
const copiesRow = (parent: readonly string[], asset: Guid): string => `x:${parent.join("/")}|${asset}`;
/** 一行说的是谁。parts = 这一行管的那几份部件（都在 parent 那一层、摆在 owner 的清单里）；根那一行 = 空。 */
interface RowRef { readonly kind: "instance" | "copies"; /** instance = 它自己的路；copies = 父亲的路。 */ readonly path: readonly string[]; readonly parent: readonly string[]; readonly owner: Guid | null; readonly parts: readonly string[]; readonly asset: Guid }

export function openHierarchyList(d: HierarchyDeps): InteractionList {
  const { doc, scene } = d;
  const dc = doc.subscribeChanges({ json: true });
  dc.take();
  let mergedSeen = d.merged();
  const sceneNow = () => readEditorScene(doc.reader, scene);
  /** 现在的根和 occurrence 的表；场景读不出来 = null。 */
  const treeNow = (): { readonly root: Guid; readonly t: Occurrences } | null => { const sc = sceneNow(); return sc ? { root: sc.root, t: doc.occurrences(sc.root) } : null; };
  const labelOf = (asset: Guid): string => assetLabel(doc.reader, asset);
  const isOn = (r: RowRef, id: string): boolean => { const s = SWITCHES.find((x) => x.id === id)!, owner = r.owner; return owner !== null && r.parts.every((p) => s.read(effectiveProperty(doc.reader, owner, p, r.asset, s.flag))); };
  /** 这一份在父亲的清单里排第几。 */
  const placeOf = (owner: Guid, part: string): { readonly index: number; readonly count: number } | null => {
    const list = partsOf(doc.reader, owner), index = list === "unreadable" ? -1 : list.findIndex((x) => x.guid === part);
    return index < 0 ? null : { index, count: list.length };
  };

  /** 这一刻的行。「×N」摊开的几份是同一层的兄弟，跟在它后面、用一条线圈住（band），不是它的孩子。 */
  function nodes(open: HierarchyOpenRows): readonly HierarchyNode<RowRef>[] | null {
    const sc = sceneNow();
    if (!sc) return null;
    const t = doc.occurrences(sc.root), lp = d.layerPath(), merged = d.merged();
    // 只看现在这一层的选区（2026-12-07，user：「不清，只是不看。保留，回来的时候还是一样」）：别的层的选区留在数据里、不标，回到那一层照原样（和画布、命令读的是同一批；「选」的 selectionView 同一条）
    const selected = new Set(sc.selected.filter((p) => p.length === lp.length + 1 && lp.every((x, i) => x === p[i])).map((p) => p.join("/")));
    const look = (asset: Guid) => ({ label: labelOf(asset), ...(assetName(doc.reader, asset) === null ? { unnamed: true as const } : {}), icon: assetIcon(doc.reader, asset) });
    const status = (r: RowRef): HierarchyNode<RowRef>["status"] => {
      const [h, l, s] = SWITCHES.map((x) => isOn(r, x.id));
      return { icon: h ? "visibility-hide" : "visibility-show", ...(h ? { dim: true } : {}),
        badges: [...(l ? [{ icon: "badge-lock", corner: "bottom-right" as const }] : []), ...(s ? [{ icon: "badge-select-off", corner: "bottom-left" as const }] : [])],
        now: [h ? uiText("藏着", "Hidden") : uiText("显示着", "Visible"), ...(l ? [uiText("锁着", "Locked")] : []), ...(s ? [uiText("锁定了选择", "Selection locked")] : [])].join(" · ") };
    };
    const menu = (asset: Guid): InteractionActionItem[] => [...(modifierBadges(doc.reader, asset).length ? [{ id: M_MODS, label: uiText("修改器…", "Modifiers…"), icon: "modifier" }] : []), { id: M_CONTEXT, label: uiText("更多…（同右键）", "More (right click)"), icon: "more" }];
    const instance = (id: OccurrenceId, path: readonly string[], band: boolean): HierarchyNode<RowRef> => {
      const asset = t.asset(id), up = t.parent(id), part = t.part(id), owner = up !== null && part !== null ? t.asset(up) : null;
      const ref: RowRef = { kind: "instance", path, parent: path.slice(0, -1), owner, parts: owner !== null ? [part!] : [], asset };
      const marks: Exclude<ListMark, "fresh">[] = [];
      if (path.length && selected.has(path.join("/"))) marks.push("selected");
      if (same(path, lp)) marks.push("here");
      if (isOn(ref, "eye")) marks.push("hidden");
      if (band) marks.push("band");
      return { id: instanceRow(path), ref, thing: asset, row: look(asset), marks, hasChildren: t.children(id).length > 0, children: () => childrenOf(id, path, band), rename: true, drag: path.length > 0 && !t.locked(id),
        place: owner !== null ? placeOf(owner, part!) : null, reorder: owner !== null, ...(owner !== null ? { status: status(ref) } : {}), menu: menu(asset) };
    };
    const childrenOf = (id: OccurrenceId, path: readonly string[], band: boolean): HierarchyNode<RowRef>[] => {
      const owner = t.asset(id), out: HierarchyNode<RowRef>[] = [], groups = new Map<string, OccurrenceId[]>();
      for (const k of t.children(id)) { const key = merged ? t.asset(k) : t.part(k)!, g = groups.get(key); if (g) g.push(k); else groups.set(key, [k]); }   // 同一个定义摆了几份 = 合成一行（照第一份出现的位置）；不合 = 每一份各一组
      for (const g of groups.values()) {
        const pathOf = (k: OccurrenceId): string[] => [...path, t.part(k)!];
        if (g.length === 1) { out.push(instance(g[0], pathOf(g[0]), band)); continue; }
        const asset = t.asset(g[0]), cid = copiesRow(path, asset), spread = open.expanded.has(cid);
        const ref: RowRef = { kind: "copies", path, parent: path, owner, parts: g.map((k) => t.part(k)!), asset };
        const marks: Exclude<ListMark, "fresh">[] = [];
        if (!spread && g.some((k) => selected.has(pathOf(k).join("/")))) marks.push("selected");   // 收着时里面有选着的 = 整行亮
        if (isOn(ref, "eye")) marks.push("hidden");
        if (band || spread) marks.push("band");
        out.push({ id: cid, ref, thing: asset, row: { ...look(asset), count: { n: g.length, open: spread } }, marks, hasChildren: false, children: () => [], rename: true, drag: false,
          place: placeOf(owner, ref.parts[0]), reorder: false, status: status(ref), menu: menu(asset), ...(spread ? {} : { covers: g.map((k) => instanceRow(pathOf(k))) }) });
        if (spread) for (const k of g) out.push(instance(k, pathOf(k), true));
      }
      return out;
    };
    return [instance(t.root, [], false)];
  }

  // ---------- 行上的动作 ----------
  /** 一份部件「点在哪」：没在画布上点，就当点在它的原点上（世界坐标）；它摆的定义。给「选」的 partHit / partClickCalls。 */
  const whereOf = (t: Occurrences, id: OccurrenceId): { readonly at: { readonly x: number; readonly y: number; readonly z: number }; readonly asset: Guid } => {
    const m = t.matrix(id);
    return { at: { x: m[3], y: m[7], z: m[11] }, asset: t.asset(id) };
  };
  /** 走到那一层（已经在 = 不动）。 */
  const goTo = (path: readonly string[]): void => { if (!same(d.layerPath(), path)) d.setLayerPath([...path]); };
  function tap(r: RowRef, a: Extract<ListAction, { kind: "tap" }>): void {
    const tree = treeNow();
    if (!tree) return;
    const { t } = tree;
    if (r.kind === "copies") {
      if (!same(d.layerPath(), r.parent)) { d.refuse("不在现在这一层，选不了（双击它的父亲进去）"); return; }
      selectCopies(r, t, a.shift ? "add" : a.ctrl ? "remove" : "replace");
      return;
    }
    const id = t.occurrence(r.path);
    if (id === undefined) return;
    if (!r.path.length) { goTo([]); d.say(uiText("到了最外面一层", "At root")); return; }
    if (a.clicks >= 2) { goTo(r.path); d.say((englishUI ? `Entered “${labelOf(r.asset)}”` : `进到「${labelOf(r.asset)}」里面`)); return; }   // 双击一行 = 进去编辑（写视图，不是命令）
    if (t.selectLocked(id)) { d.refuse(uiText("锁定了选择，选不了", "Selection locked")); return; }
    if (!same(d.layerPath(), r.parent)) { d.refuse(startsWith(d.layerPath(), r.path) ? "现在就在它里面（双击它的父亲 = 出去）" : "不在现在这一层，选不了（双击它的父亲进去）"); return; }   // user 12-07：单击不跳层；只有现在这一层的孩子能选，和画布对齐
    d.step(partClickCalls(doc.reader, scene, r.parent, r.parts[0], a.shift || a.ctrl ? "toggle" : "replace", whereOf(t, id)), uiText("选", "Select"), { done: (englishUI ? `Selected “${labelOf(r.asset)}”` : `选了「${labelOf(r.asset)}」`) });
  }
  /** 合起来的一行 = 选上每一份（锁定了选择的除外）。 */
  function selectCopies(r: RowRef, t: Occurrences, how: "add" | "remove" | "replace"): boolean {
    const calls = sameAssetCalls(doc.reader, scene, r.parent, r.parts[0], how, (p) => { const i = t.occurrence(p); return i !== undefined && !t.selectLocked(i); });
    return d.step(calls, uiText("选", "Select"), { done: `选了「${labelOf(r.asset)}」的每一份` });
  }
  /** 右键一行（同画布上右键同一个部件）：现在这一层的孩子、现在在的这一层那一行才弹；合起来的一行 = 先选上每一份（同单击它），再照第一份弹。 */
  function context(r: RowRef, row: string): void {
    const tree = treeNow(), lp = d.layerPath();
    if (!tree) return;
    const { t } = tree;
    if (r.kind === "instance" && same(r.path, lp)) { d.context(null, row); return; }   // 现在在的这一层自己 = 同点在空处
    if (!same(r.parent, lp)) { d.refuse("不在现在这一层（双击它的父亲进去再右键）"); return; }
    const each = r.parts.map((p) => t.occurrence([...r.parent, p])).filter((k): k is OccurrenceId => k !== undefined), first = each.find((k) => !t.selectLocked(k));
    if (!each.length) return;
    if (first === undefined) { d.refuse(uiText("锁定了选择，选不了", "Selection locked")); return; }
    if (r.kind === "copies") {
      const sel = new Set((sceneNow()?.selected ?? []).map((p) => p.join("/")));
      if (!each.every((k) => t.selectLocked(k) || sel.has([...r.parent, t.part(k)!].join("/"))) && !selectCopies(r, t, "replace")) return;
    }
    d.context(partHit([...r.parent, t.part(first)!], whereOf(t, first), { locked: t.locked(first), selectLocked: false }), row);
  }
  function reparent(r: RowRef, onto: RowRef, at: number | null, open: HierarchyOpenRows): void {
    const tree = treeNow(), O = r.owner, D = onto.asset, part = r.parts[0], name = labelOf(r.asset);
    if (!tree || O === null) return;
    if (O === D) { d.refuse(`「${name}」原来的父亲和新的父亲摆的是同一个定义，换不了`); return; }
    const route = routeBetween(doc.reader, tree.root, r.parent, onto.path);
    if ("unreadable" in route) { d.refuse("换父亲：路上有一层的摆放读不懂"); return; }
    const p = r.path, np = [...onto.path, part], list = partsOf(doc.reader, D), before = at === null || list === "unreadable" ? undefined : list[at]?.guid;
    const lp = d.layerPath();   // 挪之前在哪一层：挪完再问，老路走不通，读出来已经是外面一层了
    const calls: ApiCall[] = [{ name: "part.set_parent", args: { owner: O, parts: [part], new_owner: D, ...(Object.keys(route).length ? { route } : {}), ...(before !== undefined ? { before } : {}) } },
      ...movedPartCalls(doc.reader, scene, p, np)];
    if (!d.step(calls, "换父亲", { done: `把「${name}」挪到了「${labelOf(D)}」底下（位置不动）` })) return;
    if (doc.occurrences(tree.root).occurrence(np) === undefined) return;   // 命令自己说了做不了：什么都没变
    // 展开着的、现在在哪一层：跟着换路径
    const oldKey = p.join("/"), newKey = np.join("/"), re = (s: string): string => (s === oldKey || s.startsWith(`${oldKey}/`) || s.startsWith(`${oldKey}|`) ? newKey + s.slice(oldKey.length) : s);
    for (const k of [...open.expanded]) { const moved = re(k.slice(2)); if (moved !== k.slice(2)) { open.expanded.delete(k); open.expanded.add(k.slice(0, 2) + moved); } }
    open.expanded.add(instanceRow(onto.path));
    if (startsWith(lp, p)) d.setLayerPath([...np, ...lp.slice(p.length)]);
  }
  /** 摊开一组：同一个父亲底下别的组收起（手风琴）。 */
  const openCopies = (id: string, open: HierarchyOpenRows): void => { const head = id.slice(0, id.lastIndexOf("|") + 1); for (const k of [...open.expanded]) if (k !== id && k.startsWith(head)) open.expanded.delete(k); open.expanded.add(id); };

  return openHierarchyControl<RowRef>({
    frame: () => ({ title: TITLE, minDragDepth: 1, options: [{ id: MERGE_OPTION, icon: "copy", label: "同一个定义的几份合成一行", on: d.merged() }], help: null, search: SEARCH, commands: [], empty: null }),
    top: nodes,
    changed() { const m = d.merged(), was = mergedSeen; mergedSeen = m; return dc.take() !== null || m !== was; },
    close: () => { dc.close(); },
    expansion: { read: d.expanded, write: d.setExpanded },
    everyRow() {
      const tree = treeNow();
      if (!tree) return null;
      const { t } = tree, all = new Map<string, string | null>([[instanceRow([]), null]]);
      const collect = (id: OccurrenceId, path: readonly string[]): void => { for (const k of t.children(id)) { const p = [...path, t.part(k)!]; all.set(instanceRow(p), instanceRow(path)); collect(k, p); } };
      collect(t.root, []);
      return all;
    },
    here: () => instanceRow(d.layerPath()),
    uncover(row, open) {   // 和同一个定义的别的几份合在一行里 = 摊开那一组
      const tree = treeNow(), path = row.slice(2).split("/"), parent = path.slice(0, -1), id = row === instanceRow([]) ? undefined : tree?.t.occurrence(path), up = tree?.t.occurrence(parent);
      if (!tree || id === undefined || up === undefined) return;
      const asset = tree.t.asset(id);
      if (tree.t.children(up).filter((c) => tree.t.asset(c) === asset).length > 1) openCopies(copiesRow(parent, asset), open);
    },
    words: { noun: () => "", one: "这一份" },
    switches: SWITCHES,
    isOn,
    switchCalls(refs, id, on) {
      const groups = new Map<string, { layerPath: readonly string[]; owner: Guid; guids: string[] }>();   // 同一层的收成一格
      for (const r of refs) if (r.owner !== null) { const key = r.parent.join("/"), g = groups.get(key) ?? { layerPath: r.parent, owner: r.owner, guids: [] }; groups.set(key, g); for (const p of r.parts) if (!g.guids.includes(p)) g.guids.push(p); }
      return groups.size ? partGroupsFlagCalls(doc.reader, scene, [...groups.values()], SWITCHES.find((x) => x.id === id)!.flag, on) : [];
    },
    others(r) {
      const tree = treeNow(), up = tree?.t.occurrence(r.parent), owner = r.owner;
      if (!tree || up === undefined || owner === null) return [];
      return tree.t.children(up).filter((k) => !r.parts.includes(tree.t.part(k)!)).map((k) => ({ kind: "instance", path: [...r.parent, tree.t.part(k)!], parent: r.parent, owner, parts: [tree.t.part(k)!], asset: tree.t.asset(k) }));
    },
    renameCalls: (r, name) => assetNameCalls(r.asset, name),
    moveCalls(r, to) {
      const list = r.owner === null ? "unreadable" : partsOf(doc.reader, r.owner), part = r.parts[0];
      if (r.owner === null || list === "unreadable") return [];
      const before = list.filter((x) => x.guid !== part)[to]?.guid;
      return [{ name: "document.part.reorder", args: { owner: r.owner, part, ...(before !== undefined ? { before } : {}) } }];
    },
    refuseDrop: (_r, onto) => (onto.kind === "copies" ? "合起来的一行放不进去：先点「×N」摊开，再放到其中一份里" : null),
    reparent,
    tap,
    context,
    count(r, open) { if (r.kind !== "copies") return; const id = copiesRow(r.parent, r.asset); if (open.expanded.has(id)) open.expanded.delete(id); else openCopies(id, open); },
    menu(r, item, row) {
      if (item === M_CONTEXT) context(r, row);
      else if (item === M_MODS) d.showModifiers?.(r.kind === "copies" ? [...r.parent, r.parts[0]] : r.path);
    },
    option(id) { if (id === MERGE_OPTION) { const on = !d.merged(); d.setMerged(on); d.say(on ? "层级：同一个定义摆的几份合成一行" : "层级：每一份各一行"); } },
    step: d.step, say: d.say, refuse: d.refuse,
  });
}
