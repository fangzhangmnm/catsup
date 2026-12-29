// src/app/ui/key-cast.ts —— 显示按键（UX 表第 6 件，2026-11-30）：画布上显示刚按的键、组合键、鼠标键，过一会儿淡掉。
// created 2026-11-30 by Claude Opus 5.5。user 11-30（手势基座讨论收束第 5 条）：「然后 blender 的那个显示按键的插件我们也默认做」——Blender 的 Screencast Keys 那样，默认开。
// 壳的界面零件：不认识工具、命令。笔和手指的按下不显示（不是键）。输入框里打的字不显示。
// 2026-12-11（输入模块施工单第 18 刀，Claude Opus 5.5）：自己不听任何事件。键和按下从输入模块的只看的口拿（InputWatch：交出去的每一下键、
//   落在画布上没被吃掉的每一下按下各抄一份）；输入模块没交出来的就看不到——输入框里打的、输入法组字的、模态的面开着时按的键不显示，菜单开着时按在画布上只关了菜单的那一下不显示。
//   ⌘ 和 Ctrl 一起按着时只显示 ⌘（键盘路由交的 mods.ctrl 把 ⌘ 算进去了，分不出另一颗 Ctrl 有没有按着）。
//   · 一个组合一格（「Ctrl Shift Z」「Shift 左键」）；同一个组合连着按 = 那一格记「×N」；只按了修饰键也显示（「Shift」），按住的连发不算。
//   · 最多留 MAX 格，每格 FADE_MS 之后淡掉。开关还没有住处（默认开；放哪儿 user 没定）。
import { uiText } from "../../controller/ui-language.ts";
import type { InputWatch, KeyEvent } from "../../user-space/input-abstraction/index.ts";

const MAX = 5, FADE_MS = 2500;
const MOD_KEYS: Readonly<Record<string, string>> = { Shift: "Shift", Control: "Ctrl", Alt: "Alt", Meta: "⌘" };
const NAMED: Readonly<Record<string, string>> = {
  " ": uiText("空格", "Space"), Escape: "Esc", Enter: uiText("回车", "Enter"), Backspace: uiText("退格", "Backspace"), Delete: "Del", Tab: "Tab",
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
};
const BUTTON = [uiText("左键", "Left click"), uiText("中键", "Middle click"), uiText("右键", "Right click")] as const;

type Mods = { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean; readonly meta: boolean };
function modsOf(m: Mods, except?: string): string[] {
  const out: string[] = [];
  if (m.ctrl && except !== "Control") out.push("Ctrl");
  if (m.meta && except !== "Meta") out.push("⌘");
  if (m.alt && except !== "Alt") out.push("Alt");
  if (m.shift && except !== "Shift") out.push("Shift");
  return out;
}
function keyName(e: KeyEvent): string {
  if (NAMED[e.key]) return NAMED[e.key];
  if (e.code.startsWith("Key")) return e.code.slice(3);         // 带 Shift / Alt 时 e.key 会变（Alt+G 在 Mac 上是 ©），按键的位置名不变
  if (e.code.startsWith("Digit")) return e.code.slice(5);
  return e.key.length === 1 ? e.key.toUpperCase() : e.key;
}

/** 装到 host 上（一个空的 div，样式 .key-cast）。交回只看的口（递给输入模块的 attachInput 的 watch；输入模块跟着文档重装，每次递同一个）和拆掉的函数。 */
export function mountKeyCast(host: HTMLElement): { readonly watch: InputWatch; dispose(): void } {
  const rows: { el: HTMLElement; chord: string; n: number; timer: number }[] = [];
  const show = (chord: string): void => {
    const top = rows[rows.length - 1];
    // 同一个组合连着按：记 ×N，淡出重新开始
    if (top && top.chord === chord) { top.n++; top.el.textContent = `${chord} ×${top.n}`; top.el.style.animation = "none"; void top.el.offsetWidth; top.el.style.animation = ""; clearTimeout(top.timer); top.timer = window.setTimeout(() => drop(top), FADE_MS); return; }
    const el = document.createElement("kbd");
    el.textContent = chord;
    host.append(el);
    const r = { el, chord, n: 1, timer: 0 };
    r.timer = window.setTimeout(() => drop(r), FADE_MS);
    rows.push(r);
    while (rows.length > MAX) drop(rows[0]);
  };
  const drop = (r: (typeof rows)[number]): void => {
    const i = rows.indexOf(r);
    if (i < 0) return;
    rows.splice(i, 1); clearTimeout(r.timer); r.el.remove();
  };
  const watch: InputWatch = {
    key(e) {
      if (e.kind !== "down" || e.repeat) return;
      const m: Mods = { shift: e.mods.shift, ctrl: e.mods.ctrl && !e.meta, alt: e.mods.alt, meta: e.meta };   // mods.ctrl = Ctrl 或 ⌘，⌘ 单独看 meta
      const mod = MOD_KEYS[e.key];
      show(mod ? [...modsOf(m, e.key), mod].join(" ") : [...modsOf(m), keyName(e)].join(" "));
    },
    press(e) {
      if (e.device !== "mouse") return;
      const b = BUTTON[e.button];
      if (b) show([...modsOf(e.mods), b].join(" "));
    },
  };
  return { watch, dispose() { for (const r of [...rows]) drop(r); } };
}
