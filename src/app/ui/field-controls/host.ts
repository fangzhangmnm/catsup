// src/app/ui/field-controls/host.ts —— 预制块的宿主：所有容器经它挂预制块（UI 预制件工单第 1 刀）。created 2026-12-16 by Claude Fable 5.2。
// 管四样（容器和预制块都不用另写）：
//   ① 照（范围、配置组、键）留着挂上的预制块：同一格再要 = 只 update，不重建——正在拖的滑条、打到一半的字、键盘的焦点都留得住。
//      容器重画时只要不把这一格的元素从页面上挪走（挪一下节点 = 浏览器放掉指针捕获和焦点），拖和打字就不断。
//   ② 手还没松的那几下，一帧最多交一次；定了的那一下当场交。
//   ③ 只读、空心的样子（.read-only、.once）；只读时点和键到不了里面。只读在哪个容器里都算数；容器说了 hollow: false = 这个容器不画空心。
//   ④ 一轮画完 sweep()：这一轮没要过的收掉。
//   ⑥ 「点着的那一部分换了」（editPart 的 follow）等这一下的值交出去再说：拖着色标越过邻居时，路径里的号说的是新的值。
//   ⑤ 交过「手还没松」的，一定再交一次「定了」（值和上一次一样也交；这一格半路被收掉也交）。交完等两帧照外面的值再画一次：
//      拖到一半按了 Esc，外面的值已经回到拖之前，手上那一块还画着拖到的地方。
// 2026-12-16 Claude Opus 5.5（第 2 刀）：「手还没松」经容器一路交到交互接口的 set。
import { joinKeyedBlock } from "../keyed-block.ts";
import type { FieldDef, OptionValue } from "../../../controller/tool-options.ts";
import type { ControlChoice, ControlOverride, FieldControl, MountedControl } from "./contract.ts";

/** 宿主认识的一格（交互接口的字段就是这个形状；宿主不 import 交互接口）。 */
export interface HostField { readonly group: string; readonly key: string; readonly def: FieldDef; readonly value: OptionValue; readonly once?: boolean; readonly readOnly?: boolean; /** 这一刻用不上的原因：灰着、占着位置、点不动。 */ readonly disabled?: string }
export interface FieldHostDeps {
  /** 一格用哪一块预制块（预制块表的 controlFor）。 */
  control(def: FieldDef, choice?: ControlOverride): { readonly control: FieldControl; readonly choice: ControlChoice };
  set(f: HostField, value: OptionValue, changing: boolean): void;
  /** follow = 不开取色面板，本来就指着这一格的才跟过去；path = null 只和它一起来（合同 editPart）。 */
  editPart(f: HostField, path: readonly (string | number)[] | null, follow: boolean): void;
  /** false = 不画空心。 */
  readonly hollow?: boolean;
}
export interface FieldHost {
  /** 这一格的元素。choice = 容器换的那一块（不给 = 声明点名的，再没有 = 这种数据类型默认的）；scope = 同一个（配置组、键）在这个容器里出现几处时分开它们。 */
  cell(f: HostField, choice?: ControlOverride, scope?: string): HTMLElement;
  /** 这一格用的那一块预制块（容器照它的 layout、labeled 排版）。 */
  controlOf(f: HostField, choice?: ControlOverride): FieldControl;
  /** 这一格挂着就照新的值、声明更新，交回 true；没挂着 = 什么都不做。 */
  refresh(f: HostField, scope?: string): boolean;
  /** 这一轮（上一次 sweep 之后）没要过、没更新过的收掉。 */
  sweep(): void;
  clear(): void;
}

interface Cell { /** 从编辑器块的名册里退出（../keyed-block.ts）。 */ leave?: () => void; readonly id: string; f: HostField; readonly control: FieldControl; choice: ControlChoice; readonly mounted: MountedControl; used: boolean; offTitle?: boolean; sent: OptionValue; frame: number; waiting: OptionValue | undefined; /** 交过「手还没松」、还没交「定了」。 */ changing: boolean; readOnly: boolean; /** 还没说出去的 follow。 */ follow: { readonly path: readonly (string | number)[] | null } | null }
const BLOCKED = ["click", "pointerdown", "mousedown"] as const;

export function createFieldHost(deps: FieldHostDeps): FieldHost {
  const cells = new Map<string, Cell>(), hollow = deps.hollow !== false;
  const idOf = (f: HostField, scope = ""): string => `${scope}\u0000${f.group}\u0000${f.key}`;
  const send = (c: Cell, value: OptionValue, changing: boolean): void => {
    const closing = !changing && c.changing;
    if (value === c.sent && !closing) return;
    c.sent = value; c.changing = changing; deps.set(c.f, value, changing);
    if (closing) requestAnimationFrame(() => requestAnimationFrame(() => { if (cells.get(c.id) === c && !c.changing) paint(c); }));
  };
  const flush = (c: Cell): void => { if (c.frame) cancelAnimationFrame(c.frame); c.frame = 0; const v = c.waiting; c.waiting = undefined; if (v !== undefined) send(c, v, true); tellFollow(c); };
  const tellFollow = (c: Cell): void => { const w = c.follow; if (!w || c.frame || cells.get(c.id) !== c) return; c.follow = null; deps.editPart(c.f, w.path, true); };
  const paint = (c: Cell): void => {
    if (c.offTitle) { c.mounted.el.removeAttribute("title"); c.offTitle = false; }
    c.mounted.update(c.f.def as never, c.f.value, { label: c.f.def.label, readOnly: !!c.f.readOnly, once: hollow && !!c.f.once, choice: c.choice });
    const el = c.mounted.el;
    el.classList.toggle("once", hollow && !!c.f.once); el.classList.toggle("read-only", !!c.f.readOnly); el.classList.toggle("is-off", c.f.disabled !== undefined);
    if (c.f.disabled !== undefined) { el.title = c.f.disabled; c.offTitle = true; }
    if (c.readOnly) el.setAttribute("aria-readonly", "true"); else el.removeAttribute("aria-readonly");
    const inner = [...el.querySelectorAll<HTMLElement>("button, input, select"), ...(el.matches("button, input, select") ? [el] : [])];
    for (const x of inner) {
      if (c.readOnly) { if (x.dataset.hostTab === undefined) { x.dataset.hostTab = x.getAttribute("tabindex") ?? ""; x.tabIndex = -1; } }
      else if (x.dataset.hostTab !== undefined) { if (x.dataset.hostTab) x.setAttribute("tabindex", x.dataset.hostTab); else x.removeAttribute("tabindex"); delete x.dataset.hostTab; }
    }
  };
  const mount = (id: string, f: HostField, control: FieldControl, choice: ControlChoice): Cell => {
    const c: Cell = { id, f, control, choice, used: true, sent: f.value, frame: 0, waiting: undefined, changing: false, readOnly: false, follow: null,
      mounted: control.mount({
        emit: (value, changing) => {
          if (c.readOnly) return;
          if (!changing) { if (c.frame) cancelAnimationFrame(c.frame); c.frame = 0; c.waiting = undefined; send(c, value, false); queueMicrotask(() => tellFollow(c)); return; }
          c.waiting = value;
          if (!c.frame) c.frame = requestAnimationFrame(() => { c.frame = 0; flush(c); });
        },
        editPart: (path: readonly (string | number)[] | null, follow = false) => {
          if (follow) { c.follow = { path }; queueMicrotask(() => tellFollow(c)); }   // 编辑器先说「点着的换了」、再交值：等它这一下做完
          else if (!c.readOnly) deps.editPart(c.f, path, false);
        },
      }) };
    // 只读：点到不了里面的控件（样子归样式表的 .read-only），键也不要
    for (const t of BLOCKED) c.mounted.el.addEventListener(t, (e) => { if (c.readOnly) { e.stopPropagation(); e.preventDefault(); } }, true);
    c.leave = joinKeyedBlock(c.mounted.el, () => (c.readOnly ? undefined : c.mounted.keyboard));
    cells.set(id, c);
    return c;
  };
  const drop = (id: string, c: Cell): void => {
    c.leave?.();   // 按着的键先补抬起：这一块还活着，能交「定了」
    if (c.frame) cancelAnimationFrame(c.frame);
    c.mounted.dispose(); cells.delete(id);
    if (c.changing) { c.changing = false; deps.set(c.f, c.sent, false); }
  };
  const put = (c: Cell, f: HostField, choice: ControlChoice): void => { c.f = f; c.choice = choice; c.used = true; c.sent = f.value; c.readOnly = !!f.readOnly || f.disabled !== undefined; paint(c); };
  return {
    cell(f, choice, scope) {
      const id = idOf(f, scope), want = deps.control(f.def, choice);
      let c = cells.get(id);
      if (c && c.control !== want.control) { drop(id, c); c = undefined; }
      c ??= mount(id, f, want.control, want.choice);
      put(c, f, want.choice);
      return c.mounted.el;
    },
    controlOf: (f, choice) => deps.control(f.def, choice).control,
    refresh(f, scope) {
      const c = cells.get(idOf(f, scope));
      if (!c || deps.control(f.def, c.choice).control !== c.control) return false;
      put(c, f, c.choice);
      return true;
    },
    sweep() { for (const [id, c] of [...cells]) { if (!c.used) drop(id, c); else c.used = false; } },
    clear() { for (const [id, c] of [...cells]) drop(id, c); },
  };
}

/** 把 parent 的孩子排成 want 这一串：已经在位置上的不动（挪一下节点 = 浏览器放掉指针捕获和焦点），多出来的拿走。容器重画时用。 */
export function placeChildren(parent: HTMLElement, want: readonly HTMLElement[]): void {
  want.forEach((el, i) => { if (parent.children[i] !== el) parent.insertBefore(el, parent.children[i] ?? null); });
  while (parent.children.length > want.length) parent.lastElementChild!.remove();
}
