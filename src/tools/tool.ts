// src/tools/tool.ts —— 一把工具 = 一个模块（大刀第三十八刀，施工单 ai-docs/20261121-big-knife-workorder.md「第三十八刀」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 工具只交命令调用，不碰 document：开手势、每帧退回重跑、发布、落定、取消全归底座（base.ts）。工具不留跨两次手势的东西。
// 读到的是什么样子（统筹 11-26 批，全部工具一个规矩）：
//   · frame / typed 里读到的，永远是这个手势开头的样子（真身），不是上一帧的预演——底座先退回记号、再问工具。
//   · 没在手势里的时候（hover、begin）读到的是现在的样子。
//   · 真需要预演之后的样子，自己照交出去的调用算，不向底座要；碰到这种情况先报统筹。
import type { AssetReader, Guid } from "../../lib/asset-workpiece/index.ts";
import type { Call } from "../../lib/undo/index.ts";
import type { EditorScene } from "../../lib/editor-scene/index.ts";
import type { Pt3 } from "../kernel/geom.ts";
import type { PointerFrame, Viewport } from "../view/pointer-frame.ts";
import type { PickHit } from "../pick/index.ts";
import type { SnapWorld } from "../snap/world.ts";
import type { ScreenIndex } from "../snap/screen-index.ts";
import type { ElementRef } from "../snap/shape.ts";
import type { AxisConstraint } from "../controller/axis-constraint.ts";

export type Device = "mouse" | "pen" | "touch";
export interface Mods { readonly shift: boolean; readonly ctrl: boolean; readonly alt: boolean }
/** 一个指针样本：屏幕坐标、这一刻的度量和视口、设备、压力、按着的修饰键、连着点了几下（双击 = 2）。 */
export interface PointerSample {
  readonly x: number; readonly y: number;
  readonly pf: PointerFrame; readonly vp: Viewport;
  readonly device: Device; readonly pressure: number; readonly t: number;
  readonly mods: Mods;
  readonly clicks: number;
}
export interface SnapMark { readonly at: Pt3; readonly kind: string }
export interface Guide { readonly a: Pt3; readonly b: Pt3; readonly axis: "x" | "y" | "z" | null }
/** 方向 d 是坐标架 F 的哪根轴（正反都算；都不是 = null）。底座给锁起名、工具给锁轴线上色，都问这一处。 */
export function axisNameOf(d: Pt3, F: { readonly x: Pt3; readonly y: Pt3; readonly z: Pt3 }): "x" | "y" | "z" | null {
  const L = Math.hypot(d.x, d.y, d.z) || 1;
  for (const k of ["x", "y", "z"] as const) { const a = F[k]; if (Math.abs(d.x * a.x + d.y * a.y + d.z * a.z) / (L * (Math.hypot(a.x, a.y, a.z) || 1)) > 1 - 1e-9) return k; }
  return null;
}

/** 工具能问到的全部（做窄：老的 ToolCtx 六十来个口不照列；要加先报统筹）。 */
export interface ToolCtx {
  readonly reader: AssetReader;
  readonly sceneGuid: Guid;
  /** 编辑器场景读出来的（现在在哪一层、选了哪些部件）；读不出 = null。 */
  readonly scene: EditorScene | null;
  /** 现在这一层是哪一样东西；走不通 = null。 */
  readonly layer: Guid | null;
  /** 这一层自己的图元选区（行号）。 */
  readonly selection: { readonly point: readonly number[]; readonly edge: readonly number[]; readonly face: readonly number[] };
  /** 拾取和吸附读的那一份世界 + 这台相机下的屏幕索引。 */
  world(): SnapWorld;
  index(pf: PointerFrame, vp: Viewport): ScreenIndex | null;
  /** 拾取（src/pick）：容差按手感表。 */
  pick(at: PointerSample): PickHit | null;
  /** 自由建模的吸附（src/snap/freeform）：moving 里的点不算。 */
  snapFreeform(at: PointerSample, moving: { has(p: ElementRef): boolean }): { p: Pt3; kind: string } | null;
  /** 锁（底座管：X / Y / Z 键）。 */
  readonly lock: AxisConstraint;
  /** 这把工具在配置表里的那几项（现在只有 snapBase = 吸附的底：鼠标关、触屏跟锁钮）。 */
  readonly config: { readonly snapBase: boolean };
  hint(text: string): void;
  mark(m: SnapMark | null): void;
  guides(g: readonly Guide[]): void;
}

export interface Tool {
  readonly id: string;
  /** 按下的那一刻：这把工具要不要起一个手势。不要 = null（点在空处、锁着……）。 */
  begin(ctx: ToolCtx, at: PointerSample): ToolGesture | null;
  /** 没按下时指针动了：只许改提示和吸附的标记，不许动数据。 */
  hover?(ctx: ToolCtx, at: PointerSample): void;
}
export interface ToolGesture {
  readonly label: string;
  /** 这一帧的命令调用（预演）。落定时用的就是最后一帧交的这一份。null = 这一帧不动数据。 */
  frame(ctx: ToolCtx, at: PointerSample): readonly Call[] | null;
  /** 打了数：照这个数交命令调用。不收打数的工具不写。 */
  typed?(ctx: ToolCtx, text: string): readonly Call[] | null;
}
