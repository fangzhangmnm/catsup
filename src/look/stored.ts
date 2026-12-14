// look/stored.ts —— 文件里存的一份画风（StoredLook）：轴的值 + 一个设备名；设备填的几块可以不写 = 跟设备。交给渲染引擎之前在这里填满（resolveLook）。
// created 2026-12-10 by Claude Fable 5.2（user 12-10，讨论日记 ai-docs/talks/20261210-screens-and-presets.md 第十一轮）：
//   「我们引擎看的只有轴，没有设备，就只是你记设备轴全都空的时候，它会自动按照设备的表填轴，但是你最后还是轴。」
//   「我们有两种预设，一个是整体的画风预设。它会填很多东西，还有一个是设备的预设，但它填一些东西之后，你还能 override。然后是你具体的轴，你是永远都可以编辑的，只是一编辑之后，它就变成自定义了。」
//   「我们存的就是这个设备的名字。这个样子，即使我们后来对颜色进行了一些微调，那些老文件也会跟着变。」（第三轮）
//
// 管线两半（user 第十一轮），和这里的格子对上：
//   前一半 = 画出像素图：光照、表面、环境、线（渲染器层面）；颜色（色板、抖动；能显示几档、色深）；像素。
//   后一半 = 像素图变成画板上的图：面板、像素形状、辉光、残影、塑料壳。
// 谁填哪几格：
//   · 画风预设（入口树的叶子 src/look/tree.ts、「我存的」）填整份 StoredLook。
//   · 设备（src/look/devices.ts 的设备表）填 DEVICE_BLOCKS 那七块：tones（能显示几档、色深）、pixel、panel、cell、bloom、ghost_seconds、shell。
//     文件里这七块每一块要么不写（= 跟设备，设备表改了跟着变），要么写自己的值（= 覆盖，之后不跟）。
//   · 光照、表面、环境、线、选中的那一套、色板、抖动：永远写在文件里，设备不管。
// 引擎不认识这个文件里的任何东西：它只收 resolveLook 交出去的 Look（src/minccino/contract/look.ts，每一格都明写）。
import type { Look, LookCell, LookColor, LookColorAxis, LookEnvironment, LookGlow, LookLighting, LookLine, LookMarks, LookPanel, LookPixel, LookShell, LookSurface } from "./check.ts";
import { lookGapsOf } from "./check.ts";
import { DEVICES, NO_DEVICE, type DeviceFill } from "./devices.ts";

/** 像素那一块在文件里的样子：pixel_size（一个画面像素看上去多大）可以不写 = 跟设备的。 */
export type StoredPixel =
  | { readonly mode: "fill"; readonly pixel_size?: number }
  | { readonly mode: "fixed"; readonly width: number; readonly height: number; readonly pixel_size?: number };
/** 表面那一块在文件里的样子：show_textures（显示贴图）可以不写 = 开着。
 *  look 子模块 2.1.0 加的这一格（绘制工单第 34 刀，2026-12-14）；2.0.0 存的文件里没有它，那时的程序画都显示，所以不写读成开着（进门补成原来的意思，resolveLook 明写进引擎收的值）。存的时候照样写全（入口树的叶子、面板改的都带着这一格）。
 *  bevel（倒角）可以不写 = 0：look 子模块 2.2.0 加的（绘制工单第 49 刀，2026-12-14）；2.1.0 存的文件里没有它，那时的程序不倒角，所以不写读成 0（resolveLook 明写进引擎收的值）。 */
export type StoredSurface = Omit<LookSurface, "show_textures" | "bevel"> & { readonly show_textures?: boolean; readonly bevel?: number };
/** 能显示几档、色深（颜色轴里设备填的那一半）。 */
export interface StoredTones { readonly levels: number | null; readonly bits_per_channel: number | null }

/** 文件里的一份画风。 */
export interface StoredLook {
  readonly lighting: LookLighting;
  readonly surface: StoredSurface;
  readonly environment: LookEnvironment;
  readonly line: LookLine;
  readonly marks: LookMarks;
  /** 颜色轴里画风自己的那一半：色板、抖动。 */
  readonly color: { readonly palette: readonly LookColor[] | null; readonly dither: LookColorAxis["dither"] };
  /** 设备的名字（设备表里的 id；「无」也是一台）。 */
  readonly device: string;
  // ---- 设备填的七块：不写 = 跟设备 ----
  readonly tones?: StoredTones;
  readonly pixel?: StoredPixel;
  readonly panel?: LookPanel;
  readonly cell?: LookCell;
  readonly bloom?: LookGlow | null;
  readonly ghost_seconds?: number;
  readonly shell?: LookShell | null;
}
/** 设备填的七块的名字（文件里的键）。 */
export const DEVICE_BLOCKS = ["tones", "pixel", "panel", "cell", "bloom", "ghost_seconds", "shell"] as const;
export type DeviceBlock = typeof DEVICE_BLOCKS[number];
/** 这一份画风里写了自己的值、不跟设备的是哪几块。 */
export const overriddenBlocks = (s: StoredLook): DeviceBlock[] => DEVICE_BLOCKS.filter((b) => Object.prototype.hasOwnProperty.call(s, b) && (s as unknown as Record<string, unknown>)[b] !== undefined);
/** 去掉某几块自己的值（= 重新跟设备）；blocks 不给 = 七块都去掉。别的格（含程序不认识的）原样留着。 */
export function followDevice(s: StoredLook, blocks: readonly DeviceBlock[] = DEVICE_BLOCKS): StoredLook {
  const o: Record<string, unknown> = { ...s };
  for (const b of blocks) delete o[b];
  return o as unknown as StoredLook;
}

/** 这个名字的设备填什么：设备表里有 = 它的；没有（别的版本的设备、以后文件里自己定的设备）= null。 */
export const deviceFill = (id: string): DeviceFill | null => DEVICES.find((d) => d.id === id)?.fill ?? null;

/** 填满：文件里的一份画风 → 引擎收的轴的值。跟设备的块照设备表现在的值填；设备的名字不认识 = 照「无」填，notes 里说一句（引用断了要看得见）。 */
export function resolveLook(s: StoredLook): { readonly look: Look; readonly notes: readonly string[] } {
  const notes: string[] = [];
  let d = deviceFill(s.device);
  if (!d) { notes.push(`模拟屏幕「${s.device}」这个程序不认识：跟屏幕的几块照「不模拟」画`); d = NO_DEVICE; }
  const tones = s.tones ?? d.tones;
  const px = s.pixel;
  const pixel: LookPixel = !px ? d.pixel
    : px.mode === "fill" ? { mode: "fill", pixel_size: px.pixel_size ?? d.pixel.pixel_size }
    : { mode: "fixed", width: px.width, height: px.height, pixel_size: px.pixel_size ?? d.pixel.pixel_size };
  const look: Look = {
    lighting: s.lighting, surface: { ...s.surface, show_textures: s.surface.show_textures ?? true, bevel: s.surface.bevel ?? 0 }, environment: s.environment, line: s.line, marks: s.marks,
    color: { palette: s.color.palette, levels: tones.levels, bits_per_channel: tones.bits_per_channel, dither: s.color.dither },
    pixel,
    screen: {
      panel: s.panel ?? d.panel, cell: s.cell ?? d.cell,
      bloom: s.bloom !== undefined ? s.bloom : d.bloom,
      ghost_seconds: s.ghost_seconds ?? d.ghost_seconds,
      shell: s.shell !== undefined ? s.shell : d.shell,
    },
  };
  return { look, notes };
}
/** 同一份存的画风只填一次（总接线每帧拿它交给引擎：同一个对象 = 同一份值）。 */
const resolved = new WeakMap<StoredLook, Look>();
export function resolvedLook(s: StoredLook): Look {
  let l = resolved.get(s);
  if (!l) { l = resolveLook(s).look; resolved.set(s, l); }
  return l;
}

/** 这一份画风里引擎画不出来、照最近的画了的几样，加上填的时候要说的（不认识的设备）。每样一句话；空 = 都照着画。文件里的值不动。 */
export function lookGaps(s: StoredLook): readonly string[] {
  const r = resolveLook(s);
  return [...r.notes, ...lookGapsOf(r.look)];
}
