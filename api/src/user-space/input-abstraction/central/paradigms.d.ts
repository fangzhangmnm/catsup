import type { Device } from "../hardware-driver/device-model.ts";
export type Paradigm = "keyMouseShortcut" | "keyMouseDirect" | "tabletPen" | "vrRay" | "vrDirectTouch";
export declare const PARADIGM_NAME: Readonly<Record<Paradigm, string>>;
/** 进快捷工具时起手那一下的设备：快捷键 = 键盘；右键菜单、长按菜单里点的 = 打开菜单的那一下的指针设备。 */
export type EntryDevice = Device | "keyboard";
/**
 * 快捷工具的两种范式（UX 表第 41 件；user 11-30「我在想的是快捷工具就做键鼠快捷范式和gizmos模式范式两种，看你怎么进」「快捷工具的两种范式由起手那一下的设备定 对的」）：
 *   · "keyMouseShortcut" 键鼠快捷范式：在光标处马上起手，挪鼠标定量（键盘、鼠标进的）。
 *   · "gizmo"            gizmo 范式：出这把工具那一家把手（助残 gizmo），拖把手定量（笔、手指、以后的 VR 手柄进的）。
 * 只看起手那一下的设备，不看这台机器（同一台 iPad 接了键盘，按 G 就是键鼠快捷范式）。程序分不出同一只鼠标此刻是键鼠快捷还是杨过，照起手那一下的设备近似（第二十七轮）。
 */
export type ShortcutParadigm = "keyMouseShortcut" | "gizmo";
export declare function shortcutParadigmOf(entry: EntryDevice): ShortcutParadigm;
