// src/user-space/interaction/lists/hierarchy-control.ts —— 层次控件（hierarchy control）：大纲窗的几页（层级、图层，以后的资源）共用的一套交互。
// created 2026-12-17 by Claude Opus 5.5（层次控件工单第 1 刀，ai-docs/20261217-hierarchy-control-workorder.md；user 12-17：「图层 层次，以及以后的资源，几个tab尽量复用」「交互什么我改一个都一起改」）。
// 每样知识的主人：
//   · 这里：展开和折叠、划状态（按住划过几行 = 一步、Alt+点 = 只显示这一个）、页头「点状态改哪一样」、改名、上移下移和移到最上最下、拖的落点换算成「排第几」或者「换父亲」、
//     「…」里先后怎么排、抽屉开在哪几行下面、新出来的行闪一下并且一路展开到它、排出来和上次一样 = 交回同一个对象。
//   · 那一页（HierarchyControlPage）：有哪些行、谁是谁的孩子、每个动作落成哪几条命令、点一行做什么、自己特有的菜单项；右键一行 = 那一行的「…」，要做别的（层级 = 画布上那一份右键）才自己写 context。
// 这里不认识部件、图层、资源，不 import 任何一家系统的程序（只拿 ApiCall 这个类型转手）；守卫在 test/hierarchy-control.test.ts。
// 行和东西分开：一行 = 从根走到它的一条路（行的 id）；同一样东西（thing）可以出现在几行上。展开着哪些照行记；改名、开关改的是东西，怎么改归那一页。
//   一样东西已经在自己的祖先里 = 这一行不再展开。
// 大纲窗再加一页 = 写一个 HierarchyControlPage、交给 openHierarchyControl；改交互（一下怎么算、说什么话）改这里，几页一起变。
import { uiText } from "../../../controller/ui-language.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import type { OptionValue } from "../../../controller/tool-options.ts";
import { LIST_RENAME, type InteractionActionItem, type InteractionField, type ListAction, type ListDisplay, type ListMark, type ListRow, type ListStatus } from "../ui-interface.ts";
import { renameStep } from "../rename-step.ts";
import type { InteractionList } from "./list.ts";

/** 行尾的状态能改的一样（眼睛、锁、锁定选择）。[开, 关] 的「开」= 藏起、锁上、锁定选择这一边。 */
export interface HierarchySwitch {
  readonly id: string;
  /** 「…」里那一项的图标（点了会变成什么样）[开, 关]。 */
  readonly icon: readonly [string, string];
  /** 这一步叫什么 [开, 关]；也是「…」里的字。 */
  readonly step: readonly [string, string];
  /** 做完说什么 [开, 关]，后面接名字。 */
  readonly did: readonly [string, string];
  /** 页头「点状态改哪一样」那一颗：图标、悬停的话。 */
  readonly mode: { readonly icon: string; readonly label: string };
  /** Alt+点 = 只显示这一个（眼睛）。 */
  readonly solo?: true;
  /** 「…」里也有这一项。 */
  readonly inMenu?: true;
}

/** 那一页交的一行。R = 那一页自己认的这一行是谁，这里原样交回。 */
export interface HierarchyNode<R> {
  readonly id: string;
  readonly ref: R;
  /** 这一行说的是哪样东西（它的身份；同一样东西的几行写同一个）。 */
  readonly thing: string;
  /** 名字、图标、「×N」、短字，照 ListRow 的意思。 */
  readonly row: Pick<ListRow, "label" | "unnamed" | "icon" | "count" | "tag">;
  /** fresh 不在这里写，这里自己标。 */
  readonly marks: readonly Exclude<ListMark, "fresh">[];
  /** 有没有孩子（没展开也要答）；children 只在展开着的时候问。 */
  readonly hasChildren: boolean;
  children(): readonly HierarchyNode<R>[];
  readonly rename: boolean;
  readonly drag: boolean;
  /** 在父亲的孩子里排第几、一共几个（照显示的先后，最上面 = 0）；读不出来 = null。自己不排的行（图层页读不了的节点）= 拖到它前面算第几个。 */
  readonly place: { readonly index: number; readonly count: number } | null;
  /** 「…」里有没有上移、下移、移到最上、移到最下。 */
  readonly reorder: boolean;
  /** 行尾的状态（图标、角标；now = 现在是什么样，点了做什么由这里接着写）。没有 = 这一行没有状态，划过它不算。 */
  readonly status?: Omit<ListStatus, "label"> & { readonly now: string };
  /** false = 这一行没有「Alt+点 = 只显示这一个」，Alt+点和平常点一样（图层页的背景）。 */
  readonly solo?: false;
  /** 「…」里这一页特有的项：menuTop 排在改名后面，menu 排在最后。 */
  readonly menuTop?: readonly InteractionActionItem[];
  readonly menu: readonly InteractionActionItem[];
  /** 这一行替哪几行站着（收着的「×N」）：里面有新出来的 = 这一行闪。 */
  readonly covers?: readonly string[];
  /** 抽屉里的几格；开着才问。 */
  drawer?(): readonly InteractionField[];
}

/** 这扇窗里哪些行开着，都是行的 id。那一页可以直接增删：expanded 只在 count、uncover、reparent 里改（改完这里写回去），drawers 哪里都行。 */
export interface HierarchyOpenRows { readonly expanded: Set<string>; readonly drawers: Set<string> }

export interface HierarchyControlPage<R> {
  /** 一页自己的：标题、开关、说明、搜索、命令钮、没有行时的话。 */
  frame(): Omit<ListDisplay, "pages" | "rows" | "statusModes" | "contextMenu">;
  /** 最上面一层的行；读不出来 = null。 */
  top(open: HierarchyOpenRows): readonly HierarchyNode<R>[] | null;
  /** 上游从上次问过以后变过没有（展开着哪些、here 不算，这里自己看）。订阅不到的页一直答 true：这里每次现排、和上次比。 */
  changed(): boolean;
  close(): void;
  /** 展开着哪些存在哪（层级 = 工作台的视图）。 */
  readonly expansion: { read(): readonly string[]; write(rows: readonly string[]): void };
  /** 整棵树的每一行 → 它的父亲那一行（最上面的 = null），不管展没展开：比出哪些是新出来的。读不出来 = null。 */
  everyRow(): ReadonlyMap<string, string | null> | null;
  /** 这一页现在说的是哪一样（图层页 = 现在这一层的定义）：换了 = 整页都是新的行，只记、不闪。不写 = 一直是同一样。 */
  subject?(): string;
  /** 现在在的那一行：换了 = 一路展开到它。 */
  here?(): string | null;
  /** 父亲都展开了，这一行还被别的盖着（合成一行的「×N」）= 在 open 里掀开。 */
  uncover?(row: string, open: HierarchyOpenRows): void;

  /** 说话用的：noun = 这一行的名字前面的词（「图层」；没有 = 空）；one = 一行叫什么（「这一份」）。 */
  readonly words: { noun(ref: R): string; readonly one: string };
  readonly switches: readonly HierarchySwitch[];
  isOn(ref: R, id: string): boolean;
  /** 把这几行的这一样都改成 on。 */
  switchCalls(refs: readonly R[], id: string, on: boolean): readonly ApiCall[];
  /** 从 first 起手划过 ref：跟不跟着一起改（不跟的不算进「等 N 行」）。不写 = 都跟。 */
  follows?(first: R, ref: R): boolean;
  /** 开关做完说的那一句后面再接什么（图层页的背景：没画的地方变成什么）。不写 = 不接。 */
  switched?(ref: R, id: string, on: boolean): string;
  /** 同一个父亲底下、不是它的那些（只显示这一个的时候藏起的）。 */
  others(ref: R): readonly R[];
  renameCalls(ref: R, name: string): readonly ApiCall[];
  /** 在同一个父亲底下挪到第 to 个（先把它拿出来，再数到第 to 个的位置放进去）。 */
  moveCalls(ref: R, to: number): readonly ApiCall[];
  /** 能不能拖到 onto 下面（不能 = 为什么）。放进自己里面不用答。 */
  refuseDrop(ref: R, onto: R): string | null;
  /** 拖到 onto 那一行上（不是行间的缝）：放在里面的哪里由那一页定，本来就在它里面的也交过来。不写 = 照排到最后。 */
  dropOnto?(ref: R, onto: R, open: HierarchyOpenRows): void;
  /** 换父亲：放进 onto，排到现在的第 before 个前面（null = 最后）。 */
  reparent(ref: R, onto: R, before: number | null, open: HierarchyOpenRows): void;

  tap(ref: R, how: Extract<ListAction, { kind: "tap" }>, open: HierarchyOpenRows): void;
  /** 右键一行。不写 = 界面在那一行上弹它的「…」（ListDisplay.contextMenu），不经这里。 */
  context?(ref: R, row: string): void;
  /** 点了「×N」。 */
  count?(ref: R, open: HierarchyOpenRows): void;
  /** 点了「…」里这一页特有的一项。 */
  menu(ref: R, item: string, row: string, open: HierarchyOpenRows): void;
  option?(id: string): void;
  command?(id: string): void;
  /** 抽屉里改了一格。 */
  set?(key: string, value: OptionValue, open: HierarchyOpenRows): void;

  step(calls: readonly ApiCall[], label: string, o?: { readonly done?: string }): boolean;
  say(text: string): void;
  refuse(text: string): void;
}

/** 「…」里这里管的几项的 id。 */
const M_SWITCH = "flag:";
const MOVES: readonly { readonly id: string; readonly label: string; readonly icon?: string; readonly up: boolean; to(i: number, n: number): number; done(name: string): string }[] = [
  { id: "up", label: uiText("上移", "Move up"), icon: "chevron-up", up: true, to: (i) => i - 1, done: (x) => `上移了${x}` },
  { id: "down", label: uiText("下移", "Move down"), icon: "chevron-down", up: false, to: (i) => i + 1, done: (x) => `下移了${x}` },
  { id: "top", label: uiText("移到最上", "Move to top"), up: true, to: () => 0, done: (x) => `${x}移到了最上` },
  { id: "bottom", label: uiText("移到最下", "Move to bottom"), up: false, to: (_i, n) => n - 1, done: (x) => `${x}移到了最下` },
];

export function openHierarchyControl<R>(page: HierarchyControlPage<R>): InteractionList {
  /** 展开着的行住那一页说的地方：每次排行、每个动作开头读一份，改了写回去（一样就不写）。 */
  const open: HierarchyOpenRows = { expanded: new Set(page.expansion.read()), drawers: new Set() };
  const load = (): void => { open.expanded.clear(); for (const x of page.expansion.read()) open.expanded.add(x); };
  const save = (): void => { const now = page.expansion.read(); if (now.length !== open.expanded.size || now.some((x) => !open.expanded.has(x))) page.expansion.write([...open.expanded]); };
  let isOpen = false;
  /** 页头「点状态改哪一样」（这扇窗里记着，不进文件）。 */
  let mode = page.switches[0]?.id ?? "";
  /** stale = 要重排；news = 交出去的那一份换过、还没人问过。shownPlain = 那一份不算闪的记号的样子。 */
  let stale = true, news = true, shown: Omit<ListDisplay, "pages"> | null = null, shownPlain = "";
  let expansionSeen = "", hereSeen: string | null | undefined, subjectSeen = page.subject?.();
  /** 上次看到的每一行；null = 还没记（窗关着、刚开）。 */
  let known: ReadonlySet<string> | null = null;
  let fresh = new Set<string>();

  /** 上游变了先跟一遍：换了现在在的那一行 = 一路展开到它（之后人可以自己收起）；新出来的行 = 一路展开到它、闪。写回展开着哪些只在这里和动作里，排行只读。 */
  function follow(): void {
    fresh = new Set();
    const all = page.everyRow(), subject = page.subject?.();
    if (subject !== subjectSeen) { subjectSeen = subject; known = null; }
    if (!all) return;
    load();
    const reveal = (row: string): void => {
      const way: string[] = [];
      for (let r: string | null = row; r !== null; r = all.get(r) ?? null) way.unshift(r);
      for (const r of way) { const up = all.get(r) ?? null; if (up !== null) open.expanded.add(up); page.uncover?.(r, open); }
    };
    const here = page.here?.() ?? null;
    if (hereSeen !== here) { hereSeen = here; if (here !== null && all.has(here)) reveal(here); }
    if (known !== null) for (const [row, up] of all) {
      if (known.has(row) || (up !== null && !known.has(up))) continue;   // 父亲也是新的：只标最上面那个
      fresh.add(row); reveal(row);
    }
    known = new Set(all.keys());
    save();
  }

  /** 展开着的几枝，照显示的先后走一遍。 */
  function walk(visit: (n: HierarchyNode<R>, depth: number, up: string | null, caret: ListRow["caret"]) => void): void {
    const go = (nodes: readonly HierarchyNode<R>[], depth: number, up: string | null, above: ReadonlySet<string>): void => {
      for (const n of nodes) {
        const caret = !n.hasChildren || above.has(n.thing) ? null : open.expanded.has(n.id) ? "open" : "closed";
        visit(n, depth, up, caret);
        if (caret === "open") go(n.children(), depth + 1, n.id, new Set([...above, n.thing]));
      }
    };
    go(page.top(open) ?? [], 0, null, new Set());
  }
  const modeNow = (): HierarchySwitch | undefined => page.switches.find((s) => s.id === mode);
  const named = (n: HierarchyNode<R>): string => `${page.words.noun(n.ref)}「${n.row.label}」`;
  function menuOf(n: HierarchyNode<R>): InteractionActionItem[] {
    const items: InteractionActionItem[] = [...(n.rename ? [{ id: LIST_RENAME, label: uiText("改名", "Rename"), icon: "rename" }] : []), ...(n.menuTop ?? [])];
    if (n.reorder) MOVES.forEach((m, k) => {
      const at = n.place, edge = !at || (m.up ? at.index <= 0 : at.index >= at.count - 1);
      items.push({ id: m.id, label: m.label, ...(m.icon ? { icon: m.icon } : {}), ...(k === 0 && n.menuTop?.length ? { sectionBefore: "" } : {}), ...(edge ? { disabled: m.up ? "已经在最上面" : "已经在最下面" } : {}) });
    });
    if (n.status) for (const s of page.switches) if (s.inMenu) { const k = page.isOn(n.ref, s.id) ? 1 : 0; items.push({ id: M_SWITCH + s.id, label: s.step[k], icon: s.icon[k] }); }
    return [...items, ...n.menu];
  }
  function statusOf(n: HierarchyNode<R>): ListStatus | undefined {
    const s = modeNow();
    if (!n.status || !s) return undefined;
    const { now, ...look } = n.status, will = s.step[page.isOn(n.ref, s.id) ? 1 : 0];
    return { ...look, label: `${now}；点了 = ${will}${s.solo && n.solo !== false ? `（Alt+点 = 只显示${page.words.one}）` : ""}${page.follows?.(n.ref, n.ref) ?? true ? "；按住往上下划 = 划过的都一样" : ""}` };
  }
  function refresh(): void {
    stale = false;
    load();
    const rows: ListRow[] = [];
    let flash = false;
    walk((n, depth, _up, caret) => {
      const status = statusOf(n), menu = menuOf(n), drawer = open.drawers.has(n.id) ? n.drawer?.() : undefined;
      rows.push({ id: n.id, depth, ...n.row, caret, marks: n.marks, cells: [], rename: n.rename, drag: n.drag, ...(status ? { status } : {}), ...(menu.length ? { menu } : {}), ...(drawer ? { drawer } : {}) });
      if (fresh.size && (fresh.has(n.id) || n.covers?.some((x) => fresh.has(x)))) { flash = true; const r = rows[rows.length - 1]; rows[rows.length - 1] = { ...r, marks: [...r.marks, "fresh"] }; }
    });
    const next = { ...page.frame(), rows, ...(page.context ? {} : { contextMenu: true as const }), statusModes: rows.length && page.switches.length > 1 ? { items: page.switches.map((s) => ({ id: s.id, ...s.mode })), current: mode } : null };
    const plain = JSON.stringify(flash ? { ...next, rows: rows.map((r) => ({ ...r, marks: r.marks.filter((m) => m !== "fresh") })) } : next);
    fresh = new Set();   // 闪只标在出现后的那一份清单上
    if (shown && plain === shownPlain && !flash) return;   // 排出来和上次一样 = 交回同一个对象
    shown = next; shownPlain = plain; news = true;
  }

  // ---------- 行上的动作 ----------
  interface At { readonly node: HierarchyNode<R>; readonly up: string | null }
  function status(rows: readonly string[], alt: boolean, at: ReadonlyMap<string, At>): void {
    const s = modeNow(), all = rows.map((r) => at.get(r)?.node).filter((n): n is HierarchyNode<R> => n?.status !== undefined), first = all[0];
    if (!s || !first) return;
    const nodes = all.filter((n) => n === first || (page.follows?.(first.ref, n.ref) ?? true));
    if (alt && s.solo && first.solo !== false && nodes.length === 1) {   // 同一个父亲底下的别的都藏起；已经是只显示它 = 都显示
      const others = page.others(first.ref);
      if (!others.length) return;
      const solo = !page.isOn(first.ref, s.id) && others.every((x) => page.isOn(x, s.id));
      page.step(solo ? page.switchCalls(others, s.id, false) : [...page.switchCalls(others, s.id, true), ...page.switchCalls([first.ref], s.id, false)], solo ? "都显示" : `只显示${page.words.one}`,
        { done: solo ? "旁边的都显示了" : `只显示${named(first)}（旁边的都藏起了；再 Alt+点 = 都显示）` });
      return;
    }
    flip(s, nodes, nodes.length > 1 ? `等 ${nodes.length} 行` : "");   // 照第一行改完的样子，一步
  }
  function flip(s: HierarchySwitch, nodes: readonly HierarchyNode<R>[], more: string): void {
    const on = !page.isOn(nodes[0].ref, s.id), k = on ? 0 : 1, calls = page.switchCalls(nodes.map((n) => n.ref), s.id, on);
    if (calls.length) page.step(calls, s.step[k], { done: `${s.did[k]}${named(nodes[0])}${more}${page.switched?.(nodes[0].ref, s.id, on) ?? ""}` });
  }
  function move(n: HierarchyNode<R>, to: number, label: string, done: string): void {
    if (!n.place || to < 0 || to >= n.place.count || to === n.place.index) return;
    const calls = page.moveCalls(n.ref, to);
    if (calls.length) page.step(calls, label, { done });
  }
  function menu(n: HierarchyNode<R>, item: string): void {
    const m = n.reorder ? MOVES.find((x) => x.id === item) : undefined;
    if (m) { if (n.place) move(n, m.to(n.place.index, n.place.count), m.label, m.done(named(n))); return; }
    const s = n.status && item.startsWith(M_SWITCH) ? page.switches.find((x) => x.inMenu && M_SWITCH + x.id === item) : undefined;
    if (s) { flip(s, [n], n.row.count ? `（${n.row.count.n} 份）` : ""); return; }
    page.menu(n.ref, item, n.id, open);
  }
  function drop(a: Extract<ListAction, { kind: "drop" }>, me: At, at: ReadonlyMap<string, At>): void {
    const onto = at.get(a.parent), bef = a.before === null ? undefined : at.get(a.before);
    if (!me.node.drag) { page.refuse("这一行拖不走"); return; }
    if (!onto) return;
    const no = page.refuseDrop(me.node.ref, onto.node.ref);
    if (no !== null) { page.refuse(no); return; }
    for (let r: string | null = a.parent; r !== null; r = at.get(r)?.up ?? null) if (r === a.row) { page.refuse("放不进自己里面"); return; }
    if (a.onto && page.dropOnto) { page.dropOnto(me.node.ref, onto.node.ref, open); hereSeen = page.here?.() ?? null; return; }
    const before = bef && bef.up === a.parent ? bef.node.place?.index ?? null : null;   // 排到谁前面：那一行得是新父亲的孩子，不是 = 排最后
    if (me.up !== a.parent) { page.reparent(me.node.ref, onto.node.ref, before, open); hereSeen = page.here?.() ?? null; return; }   // 现在在的那一行跟着换了路：不算走到了别处
    if (!me.node.place) return;
    const from = me.node.place.index;
    move(me.node, before === null ? me.node.place.count - 1 : before > from ? before - 1 : before, "排序", `排了${named(me.node)}的位置`);
  }
  function act(a: ListAction): void {
    if (a.kind === "option") { page.option?.(a.option); return; }
    if (a.kind === "command") { page.command?.(a.command); return; }
    if (a.kind === "page" || a.kind === "cell") return;   // 换页归交互内核；行尾没有格子
    if (a.kind === "statusMode") { const s = page.switches.find((x) => x.id === a.mode); if (s) { mode = s.id; page.say(s.mode.label); } return; }
    load();
    const at = new Map<string, At>();
    walk((node, _depth, up) => { at.set(node.id, { node, up }); });
    if (a.kind === "status") { status(a.rows, a.alt, at); return; }
    const me = at.get(a.row);
    if (!me) return;
    const n = me.node;
    switch (a.kind) {
      case "expand": if (a.open) open.expanded.add(n.id); else open.expanded.delete(n.id); save(); return;
      case "count": page.count?.(n.ref, open); save(); return;
      case "drop": drop(a, me, at); save(); return;
      case "tap": page.tap(n.ref, a, open); return;
      case "context": page.context?.(n.ref, n.id); return;
      case "menu": menu(n, a.item); return;
      case "rename": if (n.rename) renameStep(a.name, n.row.unnamed ? null : n.row.label, (name) => page.renameCalls(n.ref, name), page); return;
    }
  }

  const list: InteractionList = {
    get open() { return isOpen; },
    setOpen(on) { if (on !== isOpen) { isOpen = on; stale = news = true; } },
    changed() {
      const here = hereSeen !== (page.here?.() ?? null), up = page.changed();
      if (up || here || known === null) { follow(); stale = true; }   // 先跟一遍（会写展开着哪些），再看它
      const x = JSON.stringify(page.expansion.read());
      if (x !== expansionSeen) { expansionSeen = x; stale = true; }
      if (isOpen && stale) refresh();
      const was = news; news = false;
      return was;
    },
    display() {
      if (!isOpen) { shown = null; shownPlain = ""; known = null; return null; }   // 关着时不记；开窗那一次只记、不闪
      if (stale || !shown) refresh();
      return shown;
    },
    act(a) { try { act(a); } finally { stale = true; } },
    set(key, value) { try { page.set?.(key, value, open); } finally { stale = true; } },
    close() { page.close(); },
  };
  return list;
}
