// src/app/ui/field-controls/host.ts —— 预制块的宿主：所有容器经它挂预制块（UI 预制件工单第 1 刀）。created 2026-12-16 by Claude Fable 5.2。
// 管四样（容器和预制块都不用另写）：
//   ① 照（范围、配置组、键）留着挂上的预制块：同一格再要 = 只 update，不重建——正在拖的滑条、打到一半的字、键盘的焦点都留得住。
//      容器重画时只要不把这一格的元素从页面上挪走（挪一下节点 = 浏览器放掉指针捕获和焦点），拖和打字就不断。
//   ② 手还没松的那几下，一帧最多交一次；定了的那一下当场交。
//   ③ 只读、空心的样子（.read-only、.once）；只读时点和键到不了里面。容器说了 marks: false = 这个容器不画这两样。
//   ④ 一轮画完 sweep()：这一轮没要过的收掉。
// 「手还没松」这一刀只到这里为止：交给容器的 set 带着它，容器交给交互接口时还不带（第 2 刀）。
import type { FieldDef, OptionValue } from "../../../controller/tool-options.ts";
import type { ControlChoice, ControlOverride, FieldControl, MountedControl } from "./contract.ts";

/** 宿主认识的一格（交互接口的字段就是这个形状；宿主不 import 交互接口）。 */
export interface HostField { readonly group: string; readonly key: string; readonly def: FieldDef; readonly value: OptionValue; readonly once?: boolean; readonly readOnly?: boolean }
export interface FieldHostDeps {
  /** 一格用哪一块预制块（预制块表的 controlFor）。 */
  control(def: FieldDef, choice?: ControlOverride): { readonly control: FieldControl; readonly choice: ControlChoice };
  set(f: HostField, value: OptionValue, changing: boolean): void;
  editPart(f: HostField, path: readonly (string | number)[]): void;
  /** false = 不画只读、空心。 */
  readonly marks?: boolean;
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

interface Cell { f: HostField; readonly control: FieldControl; choice: ControlChoice; readonly mounted: MountedControl; used: boolean; sent: OptionValue; frame: number; waiting: OptionValue | undefined; readOnly: boolean }
const BLOCKED = ["click", "pointerdown", "mousedown", "keydown"] as const;

export function createFieldHost(deps: FieldHostDeps): FieldHost {
  const cells = new Map<string, Cell>(), marks = deps.marks !== false;
  const idOf = (f: HostField, scope = ""): string => `${scope}\u0000${f.group}\u0000${f.key}`;
  const send = (c: Cell, value: OptionValue, changing: boolean): void => {
    if (value === c.sent) return;   // 第 2 刀之前：和上一次交的一样就不交（「定了」的那一下单独交要等交互接口认「手还没松」）
    c.sent = value; deps.set(c.f, value, changing);
  };
  const flush = (c: Cell): void => { if (c.frame) cancelAnimationFrame(c.frame); c.frame = 0; const v = c.waiting; c.waiting = undefined; if (v !== undefined) send(c, v, true); };
  const paint = (c: Cell): void => {
    c.mounted.update(c.f.def as never, c.f.value, { label: c.f.def.label, readOnly: c.readOnly, once: marks && !!c.f.once, choice: c.choice });
    if (!marks) return;
    const el = c.mounted.el;
    el.classList.toggle("once", !!c.f.once); el.classList.toggle("read-only", c.readOnly);
    if (c.readOnly) el.setAttribute("aria-readonly", "true"); else el.removeAttribute("aria-readonly");
    const inner = [...el.querySelectorAll<HTMLElement>("button, input, select"), ...(el.matches("button, input, select") ? [el] : [])];
    for (const x of inner) {
      if (c.readOnly) { if (x.dataset.hostTab === undefined) { x.dataset.hostTab = x.getAttribute("tabindex") ?? ""; x.tabIndex = -1; } }
      else if (x.dataset.hostTab !== undefined) { if (x.dataset.hostTab) x.setAttribute("tabindex", x.dataset.hostTab); else x.removeAttribute("tabindex"); delete x.dataset.hostTab; }
    }
  };
  const mount = (id: string, f: HostField, control: FieldControl, choice: ControlChoice): Cell => {
    const c: Cell = { f, control, choice, used: true, sent: f.value, frame: 0, waiting: undefined, readOnly: false,
      mounted: control.mount({
        emit: (value, changing) => {
          if (c.readOnly) return;
          if (!changing) { if (c.frame) cancelAnimationFrame(c.frame); c.frame = 0; c.waiting = undefined; send(c, value, false); return; }
          c.waiting = value;
          if (!c.frame) c.frame = requestAnimationFrame(() => { c.frame = 0; flush(c); });
        },
        editPart: (path) => { if (!c.readOnly) deps.editPart(c.f, path); },
      }) };
    // 只读：点、按键都到不了里面的控件（样子归样式表的 .read-only）
    for (const t of BLOCKED) c.mounted.el.addEventListener(t, (e) => { if (c.readOnly) { e.stopPropagation(); e.preventDefault(); } }, true);
    cells.set(id, c);
    return c;
  };
  const drop = (id: string, c: Cell): void => { if (c.frame) cancelAnimationFrame(c.frame); c.mounted.dispose(); cells.delete(id); };
  const put = (c: Cell, f: HostField, choice: ControlChoice): void => { c.f = f; c.choice = choice; c.used = true; c.sent = f.value; c.readOnly = marks && !!f.readOnly; paint(c); };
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
