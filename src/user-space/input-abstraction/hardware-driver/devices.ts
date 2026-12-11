// src/user-space/input-abstraction/hardware-driver/devices.ts —— 硬件驱动层认设备：这次打开之后见过哪些指针设备、按没按过实体键盘、最近用的是哪一种。
// created 2026-11-30 by Claude Opus 5.5（UX 表第 2 件；user 11-30「输入抽象层还应该能够判断设备和交互范式（比如是平板还是vr）」）。
// 2026-12-11（Claude Opus 5.5，施工单 ai-docs/20261211-input-module-workorder.md 第 1 刀）：只留「见过什么设备」这一半，搬进硬件驱动层；
//   交互范式那一半拿掉：交互范式是纯概念、不进机制（user 11-30、12-11）；快捷工具的两种范式搬去立场表 controller/stance.ts。原来的 paradigmsOf / possibleParadigms（从设备推可能的交互范式）没有哪一处读，
//   而且把虚拟鼠标当成了交互范式（user 12-11：虚拟鼠标是设备，只是一个单键鼠标），拿掉。程序里要分的是这一下的设备和用户手上有什么（user 12-11），不推交互范式。
import type { Device } from "./device-model.ts";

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
}
