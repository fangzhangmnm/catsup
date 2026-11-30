// src/app/ui/key-cast.ts —— 显示按键（UX 表第 6 件，2026-11-30）：画布上显示刚按的键、组合键、鼠标键，过一会儿淡掉。
// created 2026-11-30 by Claude Opus 5.5。user 11-30（手势基座讨论收束第 5 条）：「然后 blender 的那个显示按键的插件我们也默认做」——Blender 的 Screencast Keys 那样，默认开。
// 壳的界面零件：只听键盘和画布上的鼠标键，不认识工具、命令。笔和手指的按下不显示（不是键）。输入框里打的字不显示。
//   · 一个组合一格（「Ctrl Shift Z」「Shift 左键」）；同一个组合连着按 = 那一格记「×N」；只按了修饰键也显示（「Shift」），按住的连发不算。
//   · 最多留 MAX 格，每格 FADE_MS 之后淡掉。开关还没有住处（默认开；放哪儿 user 没定）。
const MAX = 5, FADE_MS = 2500;
const MOD_KEYS: Readonly<Record<string, string>> = { Shift: "Shift", Control: "Ctrl", Alt: "Alt", Meta: "⌘" };
const NAMED: Readonly<Record<string, string>> = {
  " ": "空格", Escape: "Esc", Enter: "回车", Backspace: "退格", Delete: "Del", Tab: "Tab",
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
};
const BUTTON = ["左键", "中键", "右键"] as const;

function modsOf(e: KeyboardEvent | PointerEvent, except?: string): string[] {
  const out: string[] = [];
  if (e.ctrlKey && except !== "Control") out.push("Ctrl");
  if (e.metaKey && except !== "Meta") out.push("⌘");
  if (e.altKey && except !== "Alt") out.push("Alt");
  if (e.shiftKey && except !== "Shift") out.push("Shift");
  return out;
}
function keyName(e: KeyboardEvent): string {
  if (NAMED[e.key]) return NAMED[e.key];
  if (e.code.startsWith("Key")) return e.code.slice(3);         // 带 Shift / Alt 时 e.key 会变（Alt+G 在 Mac 上是 ©），按键的位置名不变
  if (e.code.startsWith("Digit")) return e.code.slice(5);
  return e.key.length === 1 ? e.key.toUpperCase() : e.key;
}

/** 装到 host 上（一个空的 div，样式 .key-cast）；canvas = 听鼠标键的那块画布。交回拆掉的函数。 */
export function mountKeyCast(host: HTMLElement, canvas: HTMLElement): () => void {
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
  const onKey = (e: KeyboardEvent): void => {
    if (e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const mod = MOD_KEYS[e.key];
    show(mod ? [...modsOf(e, e.key), mod].join(" ") : [...modsOf(e), keyName(e)].join(" "));
  };
  const onPointer = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse") return;
    const b = BUTTON[e.button];
    if (b) show([...modsOf(e), b].join(" "));
  };
  window.addEventListener("keydown", onKey, true);
  canvas.addEventListener("pointerdown", onPointer, true);
  return () => { window.removeEventListener("keydown", onKey, true); canvas.removeEventListener("pointerdown", onPointer, true); for (const r of [...rows]) drop(r); };
}
