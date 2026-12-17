export interface KeyEvt {
    readonly key: string;
    readonly code: string;
    readonly shift: boolean;
    readonly ctrl: boolean;
    readonly alt: boolean;
    /** 抽象层认出来的名字（统一的键）：有 = 查键表照名字，不照和弦。 */
    readonly name?: SharedKey;
}
export type Chord = string;
/** 按键 → 和弦：修饰键按 ctrl+ / alt+ / shift+ 的固定顺序；字母按物理键（code：Mac 上 Alt+字母打出别的字）；别的按 key 小写（space / tab / escape / enter / delete / backspace / arrowright / "."）。 */
export declare function rawChordOf(e: Omit<KeyEvt, "name">): Chord;
export declare const DOCUMENT_KEY_CHORDS: {
    readonly undo: readonly ["ctrl+z"];
    readonly redo: readonly ["ctrl+shift+z", "ctrl+y"];
    readonly save: readonly ["ctrl+s"];
    readonly open: readonly ["ctrl+o"];
};
export type DocumentKey = keyof typeof DOCUMENT_KEY_CHORDS;
export declare const SHARED_KEY_CHORDS: {
    readonly rename: readonly ["f2"];
    readonly search: readonly ["ctrl+f"];
    readonly delete: readonly ["delete", "backspace"];
    readonly select_all: readonly ["ctrl+a"];
    readonly copy: readonly ["ctrl+c"];
    readonly paste: readonly ["ctrl+v"];
};
export type SharedKey = keyof typeof SHARED_KEY_CHORDS;
/** 这一下是文档的哪个键；不是 = null。 */
export declare const documentKeyOf: (e: Omit<KeyEvt, "name">) => DocumentKey | null;
/** 这一下是哪个统一的键；不是 = null。 */
export declare const sharedKeyOf: (e: Omit<KeyEvt, "name">) => SharedKey | null;
/** 键表里的一个和弦实际是哪几个键：写名字的换成名字下面的几个，别的就是它自己。 */
export declare const chordsOf: (chord: Chord) => readonly Chord[];
