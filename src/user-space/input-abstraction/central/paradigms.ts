// src/user-space/input-abstraction/central/paradigms.ts —— 中心化抽象层认交互范式。
// created 2026-12-11 by Claude Opus 5.5（施工单 ai-docs/20261211-input-module-workorder.md 第 1 刀；从原 devices.ts 拆出来）。
// 交互范式是用户模型，不是程序里的机制（user 11-30「注意交互范式不是输入模式，这个是用户模型，而不是一个程序里面的机制」）；它是大纲，和设备没有上下层关系（user 12-11）。
// 五种（user 12-11 定的名字）：键鼠快捷、键鼠直观（= 杨过模式）、平板和笔、VR 射线、VR 直接触碰。虚拟鼠标是设备（单键鼠标），MCP 走 API，都不是交互范式。
// 工具可以认交互范式，不认设备名（user 的设计：工具要知道设备或交互范式；golden《输入模块的定义》第四节）。
import type { Device } from "../hardware-driver/device-model.ts";

export type Paradigm = "keyMouseShortcut" | "keyMouseDirect" | "tabletPen" | "vrRay" | "vrDirectTouch";
export const PARADIGM_NAME: Readonly<Record<Paradigm, string>> = {
  keyMouseShortcut: "键鼠快捷交互范式", keyMouseDirect: "键鼠直观交互范式", tabletPen: "平板和笔交互范式",
  vrRay: "VR 射线交互范式", vrDirectTouch: "VR 直接触碰交互范式",
};

/** 进快捷工具时起手那一下的设备：快捷键 = 键盘；右键菜单、长按菜单里点的 = 打开菜单的那一下的指针设备。 */
export type EntryDevice = Device | "keyboard";
/**
 * 快捷工具的两种范式（UX 表第 41 件；user 11-30「我在想的是快捷工具就做键鼠快捷范式和gizmos模式范式两种，看你怎么进」「快捷工具的两种范式由起手那一下的设备定 对的」）：
 *   · "keyMouseShortcut" 键鼠快捷范式：在光标处马上起手，挪鼠标定量（键盘、鼠标进的）。
 *   · "gizmo"            gizmo 范式：出这把工具那一家把手（助残 gizmo），拖把手定量（笔、手指、以后的 VR 手柄进的）。
 * 只看起手那一下的设备，不看这台机器（同一台 iPad 接了键盘，按 G 就是键鼠快捷范式）。程序分不出同一只鼠标此刻是键鼠快捷还是杨过，照起手那一下的设备近似（第二十七轮）。
 */
export type ShortcutParadigm = "keyMouseShortcut" | "gizmo";
export function shortcutParadigmOf(entry: EntryDevice): ShortcutParadigm { return entry === "keyboard" || entry === "mouse" ? "keyMouseShortcut" : "gizmo"; }
