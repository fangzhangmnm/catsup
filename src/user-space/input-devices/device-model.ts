// src/user-space/input-devices/device-model.ts —— 输入设备模型：硬件驱动层交给中心化抽象层的东西（两层的分界）。
// created 2026-12-11 by Claude Opus 5.5（施工单 ai-docs/20261211-input-module-workorder.md 第 1、2 刀；图 = golden《输入模块的定义》第三节）。
// 原来 Device / DeviceSample / RawKind 住 press.ts（中心化抽象层），这次搬到分界上。
// 规矩（user 12-11「可以」）：两笔之间设备模型可以变，一笔当中不变。

/** 指针设备（手指 = 触屏；现在当虚拟鼠标，即单键鼠标用）。 */
export type Device = "mouse" | "pen" | "touch";
/** 一下指针（输入设备模型的一下；2026-12-11 施工单第 9 刀由 RawSample 改名，对上提案头文件）：画布本地 CSS px、事件时间 ms、设备、压力 0..1、视口高（中心化抽象层换算点按容差用）。 */
export interface DeviceSample { readonly x: number; readonly y: number; readonly t: number; readonly device: Device; readonly pressure: number; readonly vp: { readonly h: number } }
/** 起手那一下的设备：快捷键 = 键盘；右键菜单、长按菜单里点的 = 打开菜单的那一下的指针设备。 */
export type EntryDevice = Device | "keyboard";
/** 原样的一下：按下、移动、抬起、丢了、移出画布。右键不在这里（它不是工具指针的一下，交 InputReceiver.rightClick；施工单第 16 刀）。 */
export type RawKind = "down" | "move" | "up" | "cancel" | "leave";
/**
 * 笔的区别特征（input-devices/pen.ts 判）。中心化抽象层只读这两样，不读压力的数。
 *   · hardAt：这一样本判到重按 = 按下的点（落笔就够重 = 落笔那一点；按着当中猛地变重 = 开始猛升之前那一刻）。没判到 = null。
 *   · reportsPressure：这支笔报压感（之前学到的，或者落笔那个数不是 0 / 0.5 / 1）。中心化抽象层只在落笔那一下读。
 */
export interface PenFeatures {
  readonly hardAt: { readonly x: number; readonly y: number } | null;
  readonly reportsPressure: boolean;
}
