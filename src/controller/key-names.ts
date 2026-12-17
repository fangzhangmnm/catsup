// src/controller/key-names.ts —— 和弦的写法，和两批有名字的键。created 2026-12-17 by Claude Opus 5.5（输入模块施工单第 28 刀）。
// 键表（keymap.ts）和输入模块的中心化抽象层（src/user-space/input-abstraction/）都要认「哪几个和弦叫这个名字」：只在这里写一份。零 import、零 DOM。
//   · 文档的键 DOCUMENT_KEY_CHORDS：文件在就听，指着浮窗、焦点在打字的框里也听（拦截的先后 = golden《输入模块的定义》第八节）。新建、另存为归这一层，现在没有键。
//   · 统一的键 SHARED_KEY_CHORDS：键统一、各自实现，交给拿着键盘的那一个；没实现 = 不做事（user 2026-12-17：「虽然快捷键统一，但是不透传。每个自己实现」）。
//     「确定」「取消」也是这一类，它们是音位，表在 input-abstraction/confirm-cancel.ts。
// 键表里这两批键的和弦写名字（"undo"、"paste"），不写 "ctrl+z"。

export interface KeyEvt {
  readonly key: string; readonly code: string; readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean;
  /** 抽象层认出来的名字（统一的键）：有 = 查键表照名字，不照和弦。 */
  readonly name?: SharedKey;
}
export type Chord = string;

/** 按键 → 和弦：修饰键按 ctrl+ / alt+ / shift+ 的固定顺序；字母按物理键（code：Mac 上 Alt+字母打出别的字）；别的按 key 小写（space / tab / escape / enter / delete / backspace / arrowright / "."）。 */
export function rawChordOf(e: Omit<KeyEvt, "name">): Chord {
  let name: string;
  if (e.code.startsWith("Key")) name = e.code.slice(3).toLowerCase();
  else if (e.code.startsWith("Digit")) name = e.code.slice(5);
  else if (e.code === "NumpadAdd") name = "numpadplus";          // 小键盘的加 / 减：key 是「+」「-」，「+」又是和弦的分隔号（2026-11-28：Blender 的扩选 / 缩选 = Ctrl+小键盘加 / 减）
  else if (e.code === "NumpadSubtract") name = "numpadminus";
  else if (e.code === "Backquote") name = "`";                   // 反引号按物理键：按着 Shift 时 key 是「~」，有的布局上是死键（2026-12-07，给上一步打数）
  else name = e.key === " " ? "space" : e.key.toLowerCase();
  return (e.ctrl ? "ctrl+" : "") + (e.alt ? "alt+" : "") + (e.shift ? "shift+" : "") + name;
}

export const DOCUMENT_KEY_CHORDS = {
  undo: ["ctrl+z"],
  redo: ["ctrl+shift+z", "ctrl+y"],
  save: ["ctrl+s"],
  open: ["ctrl+o"],
} as const satisfies Readonly<Record<string, readonly Chord[]>>;
export type DocumentKey = keyof typeof DOCUMENT_KEY_CHORDS;

export const SHARED_KEY_CHORDS = {
  rename: ["f2"],
  search: ["ctrl+f"],
  delete: ["delete", "backspace"],
  select_all: ["ctrl+a"],
  copy: ["ctrl+c"],
  paste: ["ctrl+v"],
} as const satisfies Readonly<Record<string, readonly Chord[]>>;
export type SharedKey = keyof typeof SHARED_KEY_CHORDS;

const lookup = <N extends string>(table: Readonly<Record<N, readonly Chord[]>>): ReadonlyMap<Chord, N> =>
  new Map((Object.keys(table) as N[]).flatMap((n) => table[n].map((c) => [c, n] as const)));
const DOCUMENT_OF = lookup<DocumentKey>(DOCUMENT_KEY_CHORDS), SHARED_OF = lookup<SharedKey>(SHARED_KEY_CHORDS);
/** 这一下是文档的哪个键；不是 = null。 */
export const documentKeyOf = (e: Omit<KeyEvt, "name">): DocumentKey | null => DOCUMENT_OF.get(rawChordOf(e)) ?? null;
/** 这一下是哪个统一的键；不是 = null。 */
export const sharedKeyOf = (e: Omit<KeyEvt, "name">): SharedKey | null => SHARED_OF.get(rawChordOf(e)) ?? null;

const NAMED: ReadonlyMap<string, readonly Chord[]> = new Map<string, readonly Chord[]>([...Object.entries(DOCUMENT_KEY_CHORDS), ...Object.entries(SHARED_KEY_CHORDS)]);
/** 键表里的一个和弦实际是哪几个键：写名字的换成名字下面的几个，别的就是它自己。 */
export const chordsOf = (chord: Chord): readonly Chord[] => NAMED.get(chord) ?? [chord];
