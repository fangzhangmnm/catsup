// src/user-space/input-abstraction/devices.ts —— 输入抽象层认设备：这次打开之后见过哪些设备、最近用的是哪一种，由此推出可能的交互范式。
// created 2026-11-30 by Claude Opus 5.5（UX 表第 2 件；user 11-30「输入抽象层还应该能够判断设备和交互范式（比如是平板还是vr）」）。
// 交互范式是用户模型，不是程序里的机制（user 11-30「注意交互范式不是输入模式，这个是用户模型，而不是一个程序里面的机制」）：
//   这里只推「可能是哪几种」，键鼠快捷和键鼠直观从设备上分不出来，两个都报。推出来的只许改呈现（提示写什么、把手多大、出不出把手），不许改规则（手势基座图第一节，倾向）。
//   第一处读它的是快捷工具的两种范式（UX 表第 41 件，2026-12-02，Claude Opus 5.5）：shortcutParadigmOf 照起手那一下的设备定，底座进快捷工具时问。
// 名字（user 11-30 定的官方术语）：键鼠快捷交互范式、键鼠直观交互范式、平板和笔交互范式、虚拟鼠标交互范式、VR 手柄交互范式、指令接口交互范式（MCP）。
//   VR 手柄、指令接口这里还认不出来（新程序没接 VR，UX 表第 60 件；MCP 没有）。
import type { Device } from "./press.ts";

export type Paradigm = "keyMouseShortcut" | "keyMouseDirect" | "tabletPen" | "virtualMouse" | "vrController" | "mcp";
export const PARADIGM_NAME: Readonly<Record<Paradigm, string>> = {
  keyMouseShortcut: "键鼠快捷交互范式", keyMouseDirect: "键鼠直观交互范式", tabletPen: "平板和笔交互范式",
  virtualMouse: "虚拟鼠标交互范式", vrController: "VR 手柄交互范式", mcp: "指令接口交互范式（MCP）",
};

/** 一下按键算不算实体键盘（脚本发的、输入框里打的、输入法组字的都不算）。照 src/app/keyboard-seen.ts 原样抄的：那个文件是老程序的，老程序不许引新的线。 */
export function isPhysicalKey(ev: { isTrusted: boolean; key: string; keyCode?: number; isComposing?: boolean; target: unknown }): boolean {
  if (!ev.isTrusted || ev.isComposing || ev.key === "Unidentified" || ev.keyCode === 229) return false;
  const t = ev.target as { tagName?: string; isContentEditable?: boolean } | null;
  const tag = typeof t?.tagName === "string" ? t.tagName.toUpperCase() : "";
  return !(tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || t?.isContentEditable === true);
}

export interface DeviceState {
  /** 这次打开之后见过的指针设备。 */
  readonly seen: ReadonlySet<Device>;
  /** 这次打开之后按过实体键盘。 */
  readonly keyboard: boolean;
  /** 最近一次用的指针设备；还没用过 = null。 */
  readonly last: Device | null;
}

export class Devices {
  private readonly seenSet = new Set<Device>();
  private kb = false;
  private lastDevice: Device | null = null;
  /** 指针动了一下（按下、移动、悬停都算）。 */
  notePointer(d: Device): void { this.seenSet.add(d); this.lastDevice = d; }
  /** 按了一个键（keydown 原样递进来；不是实体键盘的不算）。 */
  noteKey(ev: Parameters<typeof isPhysicalKey>[0]): void { if (isPhysicalKey(ev)) this.kb = true; }
  get state(): DeviceState { return { seen: new Set(this.seenSet), keyboard: this.kb, last: this.lastDevice }; }
  /** 可能的交互范式，最近用的设备对应的排在前面。 */
  possibleParadigms(): Paradigm[] { return paradigmsOf(this.state); }
}

/** 从设备推可能的交互范式（纯函数）。 */
export function paradigmsOf(s: DeviceState): Paradigm[] {
  const of = (d: Device): Paradigm[] => d === "pen" ? ["tabletPen"] : d === "touch" ? (s.seen.has("pen") ? [] : ["virtualMouse"]) : ["keyMouseShortcut", "keyMouseDirect"];
  const out: Paradigm[] = [];
  const add = (ps: Paradigm[]): void => { for (const p of ps) if (!out.includes(p)) out.push(p); };
  if (s.last) add(of(s.last));
  for (const d of s.seen) add(of(d));
  if (s.keyboard) add(["keyMouseShortcut"]);
  return out;
}

/** 进快捷工具时起手那一下的设备：快捷键 = 键盘；右键菜单、长按菜单里点的 = 打开菜单的那一下的指针设备。 */
export type EntryDevice = Device | "keyboard";
/**
 * 快捷工具的两种范式（UX 表第 41 件；user 11-30「我在想的是快捷工具就做键鼠快捷范式和gizmos模式范式两种，看你怎么进」「快捷工具的两种范式由起手那一下的设备定 对的」）：
 *   · "keyMouseShortcut" 键鼠快捷范式：在光标处马上起手，挪鼠标定量（键盘、鼠标进的）。
 *   · "gizmo"            gizmo 范式：出这把工具那一家把手（助残 gizmo），拖把手定量（笔、手指、以后的 VR 手柄进的）。
 * 只看起手那一下的设备，不看这台机器（同一台 iPad 接了键盘，按 G 就是键鼠快捷范式）。只改呈现（出不出把手），不改规则。
 */
export type ShortcutParadigm = "keyMouseShortcut" | "gizmo";
export function shortcutParadigmOf(entry: EntryDevice): ShortcutParadigm { return entry === "keyboard" || entry === "mouse" ? "keyMouseShortcut" : "gizmo"; }
