// src/user-space/input-abstraction/menu-layers.ts —— 开着的菜单（上下文菜单、下拉、多级菜单、从菜单里开出来的下一层）：开着哪几层、什么时候收，规矩只有这一份。
// created 2026-12-17 by Claude Opus 5.5（输入模块施工单第 29 刀；golden《输入模块的定义》第八节）。输入闸的一部分（InputGate.menus），不是另一份名册。
// 规矩：
//   · 从哪弹出来不是分类：☰、下拉、右键页、清单的一行弹出来的都是一层（user 12-16）。
//   · 开一层 = 不是它的上一层的都收掉（同时只开着一串）；收一层 = 从它里面开出来的跟着收。
//   · Esc 收最上面一层；按在外面 = 收掉这一下落在外面的那几层；滚轮、转视角不收。
//   · 菜单自己留着的键 = 方向键、回车这几个（keptByMenu）；别的键 = 快捷键：有动作 = 菜单全收掉、照做，没有动作 = 什么都不发生（user 12-11、12-16）。收的地方在做动作的那一头。
// 无头：落点 where 不透明，「在不在里面」归登记的人。网页上的菜单经 src/app/ui/menu-layer.ts 登记，写菜单零件的人不用想这件事；交互内核弹出的那一页由它自己登记。
export interface MenuEntry {
  readonly label: string;
  /** 这一点落在这一层自己的地盘里吗（不含打开它的钮）。 */
  contains(where: unknown): boolean;
  /** 打开它的地方（一颗钮、上一层菜单的一行）的落点：键盘照它算归哪一块，上一层也照它认。没有 = 钉在主视口上。 */
  readonly from?: unknown;
  /** 这一点落在打开它的钮上吗：按在钮上不算外面，那颗钮自己再点一次 = 收。 */
  onOpener?(where: unknown): boolean;
  /** 还在吗（元素被别处删了 = 当它收了，不能因为一块不在了的菜单吞键盘）。没写 = 在。 */
  up?(): boolean;
  /** Esc 先收它里面的一层：true = 收了里面的，这一层留着。 */
  back?(): boolean;
  /** 收了（不管为什么，只叫一次）：拆掉画面。 */
  onClose(): void;
}
export interface MenuTicket { close(): void; isOpen(): boolean }
export interface MenuLayers {
  open(m: MenuEntry): MenuTicket;
  /** 有一层开着。 */
  up(): boolean;
  /** 这一点落在哪一层的地盘里吗（不含打开它的钮）。 */
  contains(where: unknown): boolean;
  /** 这一点落在菜单里：一路找回最外面那一层是从哪打开的；钉在主视口上的 = null。 */
  origin(where: unknown): unknown;
  /** 按了一下：落在外面的收掉；收了 = true。 */
  press(where: unknown): boolean;
  /** 收最上面一层；没有开着的 = false。 */
  escape(): boolean;
  closeAll(): void;
}

const KEPT: ReadonlySet<string> = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Tab", "Home", "End", "PageUp", "PageDown"]);
/** 菜单开着时留给菜单自己的键：挑一项用的，不配 Ctrl / Alt。 */
export const keptByMenu = (e: { readonly key: string; readonly mods: { readonly ctrl: boolean; readonly alt: boolean } }): boolean => KEPT.has(e.key) && !e.mods.ctrl && !e.mods.alt;

export function createMenuLayers(): MenuLayers {
  /** 开着的，先开的在前。 */
  const layers: MenuEntry[] = [];
  const childrenOf = (m: MenuEntry): MenuEntry[] => layers.filter((c) => c !== m && c.from !== undefined && m.contains(c.from));
  const shut = (m: MenuEntry): void => {
    const i = layers.indexOf(m);
    if (i < 0) return;
    const kids = childrenOf(m);
    layers.splice(i, 1);   // 先清账再拆画面：拆的半路抛了，账上也不留着它吞键盘
    try { for (const c of kids) shut(c); } finally { m.onClose(); }
  };
  const live = (): readonly MenuEntry[] => { for (const m of [...layers]) if (m.up && !m.up()) shut(m); return layers; };
  /** 这一下算在这一层里面：它的地盘、打开它的钮、从它开出来的。 */
  const holds = (m: MenuEntry, where: unknown): boolean => m.contains(where) || (m.onOpener?.(where) ?? false) || childrenOf(m).some((c) => holds(c, where));
  return {
    open(m) {
      const parents = new Set<MenuEntry>();
      for (let from = m.from; from !== undefined;) { const p = live().find((x) => !parents.has(x) && x.contains(from)); if (!p) break; parents.add(p); from = p.from; }
      for (const x of [...layers]) if (!parents.has(x)) shut(x);
      layers.push(m);
      return { close: () => shut(m), isOpen: () => live().includes(m) };
    },
    up: () => live().length > 0,
    contains: (where) => live().some((m) => m.contains(where)),
    origin(where) {
      const seen = new Set<MenuEntry>();
      let at: unknown = where;
      for (;;) { const m = live().find((x) => !seen.has(x) && x.contains(at)); if (!m) return at; if (m.from === undefined) return null; seen.add(m); at = m.from; }
    },
    press(where) {
      const out = live().filter((m) => !holds(m, where));
      for (const m of out) shut(m);
      return out.length > 0;
    },
    escape() {
      const top = live().at(-1);
      if (!top) return false;
      if (!top.back?.()) shut(top);
      return true;
    },
    closeAll() { for (const m of [...layers]) shut(m); },
  };
}
