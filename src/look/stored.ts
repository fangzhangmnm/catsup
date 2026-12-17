// look/stored.ts —— 文件里存的一份画风（StoredLook）：轴的值 + 一个设备名；设备填的几块可以不写 = 跟设备。交给渲染引擎之前在这里填满（resolveLook）。
// created 2026-12-10 by Claude Fable 5.2（user 12-10，讨论日记 ai-docs/talks/20261210-screens-and-presets.md 第十一轮）：
//   「我们引擎看的只有轴，没有设备，就只是你记设备轴全都空的时候，它会自动按照设备的表填轴，但是你最后还是轴。」
//   「我们有两种预设，一个是整体的画风预设。它会填很多东西，还有一个是设备的预设，但它填一些东西之后，你还能 override。然后是你具体的轴，你是永远都可以编辑的，只是一编辑之后，它就变成自定义了。」
//   「我们存的就是这个设备的名字。这个样子，即使我们后来对颜色进行了一些微调，那些老文件也会跟着变。」（第三轮）
//
// 管线两半（user 第十一轮），和这里的格子对上：
//   前一半 = 画出像素图：光照、表面、环境、线（渲染器层面）；颜色（色板、抖动；能显示几档、色深）；像素。
//   后一半 = 像素图变成画板上的图：面板、像素形状、辉光、残影、塑料壳。
// edited 2026-12-14 by Claude Opus 5.5（user 12-14：「为什么我们每次更新轴之后之前的画风会变成自定义，我的设定都是如果你选了某个模板，屏幕模板，。。。的话是会跟着更新一起动的啊」→「改」）：
//   画风模板也照屏幕模板的样子：文件里存模板的名字（preset = 入口树叶子的 id），模板填的几格（TEMPLATE_SLOTS）不写 = 跟模板，程序改了模板老文件跟着变。
//   以前文件里只存轴的值、不存来自哪个模板（user 12-09「数据上不存大类，只存几条轴」那时的读法），所以模板一改，老文件对不上就成了「自定义」、也不跟着变。
//   不写 preset 的（这之前存的文件、「我存的」以前存的）照旧每一格都写着，照原样读；不猜它以前是哪个模板。
// 谁填哪几格（2026-12-15 照 user 定的严格链条重排，屏幕和画风工单第 74 件；user：「每一格只有一个预设能填它，链条只有一条：文件里写的 → 这一节的预设 → 画风点名用哪个预设。
//   画风不越过子预设直接填子树里的格。 同意」）：
//   · 画风模板（入口树的叶子 src/look/tree.ts）= 最上面的预设：点名四个子预设（environment_preset、render_strategy、theme_preset、device），自己填还没有子预设的表面、抖动（color）。
//     不写屏幕的块、不写色板（守卫 test/look-section-presets.test.ts）。
//   · 环境预设（src/look/environments.ts）填光源、环境，另外带一套推荐的选中色。
//   · 渲染策略（src/look/render-strategies.ts）填面的着色、线（2026-12-16，第 82 件：以前面的着色和光源同在「光照」一格、归环境预设，线由画风模板自己填）。
//   · 主题色预设（src/look/themes.ts）填选中的那一套；没点名 = 跟环境推荐的（user 12-15「主题色跟画风然后环境里面有自己的默认主题色」）。
//     本机的选中色（配置组 display 的 selection_color）是用户偏好，盖在最上面（总接线做，不在这里；user「本机是用户偏好覆盖」）。
//   · 屏幕预设（src/look/devices.ts 的设备表）填 DEVICE_BLOCKS 那九块：tones（能显示几档、色深）、palette（量化的色板）、pixel、panel、cell、vignette、bloom、ghost_seconds、shell。
//     「屏幕只管能画什么，不管怎么画」（user 12-15）：色板归屏幕，抖动归画风。
//   文件里每一格要么不写（= 跟填它的那个预设，表改了跟着变），要么写自己的值（= 覆盖）。
// 引擎不认识这个文件里的任何东西：它只收 resolveLook 交出去的 Look（src/minccino/contract/look.ts，每一格都明写）。
import type { Look, LookCell, LookColor, LookColorAxis, LookEnvironment, LookGlow, LookLight, LookLine, LookMarks, LookPalette, LookPanel, LookPixel, LookShading, LookShell, LookSurface } from "./render-engine.ts";
import { CELL_CHECKS, hasRetiredFovY } from "./check.ts";
import { ENGINE_PLAIN_LOOK, lookGapsOf } from "./render-engine.ts";
import { DEFAULT_FOV_Y, DEVICES, NO_DEVICE, type DeviceFill, type DeviceShell } from "./devices.ts";
import { RENDER_BLOCKS, renderFill, type RenderFill } from "./render-strategies.ts";
import { ENV_BLOCKS, environmentFill, type EnvironmentFill } from "./environments.ts";
import { themeMarks } from "./themes.ts";
import { panelPalette } from "./palettes.ts";
import { lookLeaves } from "./tree.ts";

/** 像素那一块在文件里的样子：pixel_size（一个画面像素看上去多大）可以不写 = 跟设备的。 */
export type StoredPixel =
  | { readonly mode: "fill"; readonly pixel_size?: number }
  | { readonly mode: "ratio"; readonly aspect: number; readonly pixel_size?: number }   // 只定比例（look 子模块 2.9.0）
  | { readonly mode: "fixed"; readonly width: number; readonly height: number; readonly pixel_size?: number; readonly pixel_aspect?: number };   // pixel_aspect 不写 = 1（方的；look 子模块 2.4.0 以前没有这一格，像素都是方的）
/** 表面那一块在文件里的样子：show_textures（显示贴图）可以不写 = 开着。
 *  look 子模块 2.1.0 加的这一格（绘制工单第 34 刀，2026-12-14）；2.0.0 存的文件里没有它，那时的程序画都显示，所以不写读成开着（进门补成原来的意思，resolveLook 明写进引擎收的值）。存的时候照样写全（入口树的叶子、面板改的都带着这一格）。
 *  bevel（倒角）可以不写 = 0：look 子模块 2.2.0 加的（绘制工单第 49 刀，2026-12-14）；2.1.0 存的文件里没有它，那时的程序不倒角，所以不写读成 0（resolveLook 明写进引擎收的值）。 */
export type StoredSurface = Omit<LookSurface, "show_textures" | "bevel"> & { readonly show_textures?: boolean; readonly bevel?: number };
/** 线在文件里的样子：线稿的颜色可以不写（2.13.0 以前存的）。像素描边的 crease_deg（结构线的角度）2.16.0 退役（平滑工单第 6 刀，2026-12-15）：老文件里的读的时候不理。 */
export type StoredLine = { readonly edges: LookLine["edges"]; readonly edge_style: Exclude<LookLine["edge_style"], { kind: "pixel_outline" } | { kind: "line_art" }> | { readonly kind: "line_art"; readonly color?: LookColor } | Extract<LookLine["edge_style"], { kind: "pixel_outline" }> };
/** 2.13.0 以前存的线稿没写颜色时，那时的程序照这个色画（调色板的 edge）。 */
export const LINE_ART_BEFORE_2_14 = "#2a2a2a";
const lineOf = (l: StoredLine): LookLine => (l.edge_style.kind === "pixel_outline" ? { ...l, edge_style: { kind: "pixel_outline", side: l.edge_style.side, color: l.edge_style.color, follow_base: l.edge_style.follow_base, shade: l.edge_style.shade, dark_side: l.edge_style.dark_side, inner: l.edge_style.inner } }   // 老文件里的 crease_deg 不交给引擎
  : l.edge_style.kind === "line_art" ? { ...l, edge_style: { kind: "line_art", color: l.edge_style.color ?? LINE_ART_BEFORE_2_14 } } : l as LookLine);
/** 能显示几档、色深（颜色轴里设备填的那一半）。 */
export interface StoredTones { readonly levels: number | null; readonly bits_per_channel: number | null }

/** 画风的摄像机那一格：竖直视场角（弧度）。 */
export interface LookCamera { readonly fov_y_recommendation: number }

/** 文件里的一份画风。 */
export interface StoredLook {
  /** 画风模板（入口树叶子的 id）。不写 = 没有模板：下面画风模板填的几格都得写。 */
  readonly preset?: string;
  // ---- 画风模板填的几格：写了 preset 时不写 = 跟模板 ----
  /** 光源（环境那一节；look 子模块 2.20.0，和 shading 一起从 lighting 拆出来）。 */
  readonly light?: LookLight;
  /** 面的着色（渲染那一节；look 子模块 2.20.0）。没有预设可跟时也可以不写 = 引擎自己的那一份（2.19.0 以前存的没有这一格）；light 同。 */
  readonly shading?: LookShading;
  readonly surface?: StoredSurface;
  readonly environment?: LookEnvironment;
  readonly line?: StoredLine;
  readonly marks?: LookMarks;
  /** 主题色预设（src/look/themes.ts 的 id；look 子模块 2.19.0）：写了 = 选中的那一套不写就跟它；文件和画风都没写 = 跟环境预设推荐的那一套。 */
  readonly theme_preset?: string;
  /** 环境预设（src/look/environments.ts 的 id；look 子模块 2.12.0）：写了 = 光源、环境、选中的那一套这三格不写就跟它（文件写了的那一格是自己的）。画风模板可以写，文件也可以改写成别的。 */
  readonly environment_preset?: string;
  /** 渲染策略（src/look/render-strategies.ts 的 id；look 子模块 2.20.0）：写了 = 面的着色、线这两格不写就跟它。画风模板点名，文件也可以改写成别的。 */
  readonly render_strategy?: string;
  /** 颜色轴里画风自己的那一半：抖动（怎么画）。色板 2.19.0 搬到屏幕（下面的 palette）；老文件这一格里的 palette 读的时候不理、存的时候不写（lookGaps 说一句）。 */
  readonly color?: { readonly dither: LookColorAxis["dither"] };
  /** 摄像机（look 子模块 2.23.0；user 2026-12-16「推荐fov属于画风，相机跟着动……画风里面专门开一个摄像机的」）：推荐的竖直视场角，弧度。不写 = 照屏幕推荐的（设备表的 fov_y_recommendation）。
   *  真相是相机的 fov_y（user 2026-12-17：「画风是视场角推荐，相机是真相」）：人动了画风，相机换成推荐的（src/user-space/interaction/look-camera.ts）；引擎不从画风里读它。
   *  2.24.0（2026-12-17）由 fov_y 改名。 */
  readonly camera?: LookCamera;
  /** 屏幕模板（设备表里的 id；「无」也是一台）。 */
  readonly device?: string;
  // ---- 设备填的七块：不写 = 跟设备 ----
  readonly tones?: StoredTones;
  /** 量化的色板（屏幕能显示哪几色；null = 不限）。look 子模块 2.19.0 从画风的 color 搬来；2.21.0 起带影子表（每个颜色的影子是哪个颜色），只写了一串颜色的 = 没有影子表。 */
  readonly palette?: StoredPalette | null;
  readonly pixel?: StoredPixel;
  readonly panel?: StoredPanel;
  /** 屏幕的配色预设（src/look/palettes.ts 的 id）：写了 = 面板的颜色照这张表填（表改了跟着变）；自己填的颜色写在 panel 里、不写它（= 自定义）。look 子模块 2.6.0 加的。 */
  readonly panel_palette?: string;
  readonly cell?: LookCell;
  /** 屏自己的四角暗（0 = 不暗；look 子模块 2.17.0 加的，这之前存的带背光液晶、辉光里那一格退役：读的时候不理）。 */
  readonly vignette?: number;
  readonly bloom?: LookGlow | null;
  readonly ghost_seconds?: number;
  readonly shell?: DeviceShell | null;
}
/** 存的色板：颜色加影子表；只有一串颜色 = look 子模块 2.20.0 以前存的，没有影子表。 */
export type StoredPalette = LookPalette | readonly LookColor[];
/** 存的面板：带背光的液晶那三格可以都不写 = look 子模块 2.3.0 存的（那时这块面板没有格子），读成那时的程序画的样子 BACKLIT_2_3。 */
export type StoredPanel = Exclude<LookPanel, { kind: "backlit" } | { kind: "crt_pc" } | { kind: "reflective_mono" } | { kind: "reflective_color" }> | { readonly kind: "backlit"; readonly saturation?: number; readonly black?: number; readonly tint?: LookColor }   // tint 不写 = #ffffff（look 子模块 2.10.0 以前没有这一格，那时不偏色）

  | { readonly kind: "reflective_mono"; readonly off: LookColor; readonly on: LookColor; readonly dot?: LookColor | null }   // dot 不写 = null（没亮的点和玻璃一样；look 子模块 2.5.0 以前没有这一格）
  | { readonly kind: "reflective_color"; readonly tint?: LookColor; readonly black?: number }   // 不写 = 2.5.0 以前写死在着色器里的 #ccc9bd / 0.05
  | { readonly kind: "crt_pc"; readonly line_doubling?: boolean };   // line_doubling 不写 = 不画两遍（look 子模块 2.4.0 以前没有这一格，那时也不画两遍）
/** 2.3.0 的程序画带背光的液晶时写死的两个数（2026-12-14 之前的 screen-pixel.ts；那时的第三个数四角暗 2.17.0 搬去屏幕的 vignette）。 */
export const BACKLIT_2_3 = { saturation: 0.92, black: 0.025 } as const;
const panelOf = (p: StoredPanel): LookPanel => p.kind === "reflective_mono" ? { kind: "reflective_mono", off: p.off, on: p.on, dot: p.dot ?? null }
  : p.kind === "reflective_color" ? { kind: "reflective_color", tint: p.tint ?? "#ccc9bd", black: p.black ?? 0.05 }
  : p.kind === "crt_pc" ? { kind: "crt_pc", line_doubling: p.line_doubling ?? false } : p.kind !== "backlit" ? p
  : { kind: "backlit", saturation: p.saturation ?? BACKLIT_2_3.saturation, black: p.black ?? BACKLIT_2_3.black, tint: p.tint ?? "#ffffff" };
/** 画风模板填的几格（文件里的键）。 */
export const TEMPLATE_SLOTS = ["light", "surface", "environment", "shading", "line", "marks", "color", "device", "environment_preset", "render_strategy", "theme_preset", "camera"] as const;
export type TemplateSlot = typeof TEMPLATE_SLOTS[number];
/** 画风模板那几格都填上了的一份（屏幕的几块照旧可以不写）。 */
export type FilledLook = StoredLook & { readonly [K in Exclude<TemplateSlot, "environment_preset" | "render_strategy" | "theme_preset" | "camera">]-?: NonNullable<StoredLook[K]> };
const has = (s: StoredLook, k: string): boolean => (s as unknown as Record<string, unknown>)[k] !== undefined;
/** 这一份画风里写了自己的值、不跟画风模板的是哪几格（没有模板 = 空：每一格都是它自己的）。子预设下面改过的格也算（屏幕的块、配色）：
 *  画风点名的子预设不再是原样了，画风就是「自定义」（user 12-15「换了子预设当然要变」）。 */
export const overriddenSlots = (s: StoredLook): string[] => (s.preset === undefined ? [] : [...TEMPLATE_SLOTS, ...DEVICE_BLOCKS, "panel_palette"].filter((k) => has(s, k) && !(k === "camera" && hasRetiredFovY(s.camera))));
/** 去掉画风模板那几格、子预设下面改过的格（= 整份重新跟模板）；别的格（含程序不认识的）原样留着。 */
export function followTemplate(s: StoredLook): StoredLook {
  const o: Record<string, unknown> = { ...s };
  for (const k of [...TEMPLATE_SLOTS, ...DEVICE_BLOCKS, "panel_palette"]) delete o[k];
  return o as unknown as StoredLook;
}
/** 画风模板：入口树里这个 id 的叶子；不认识 = null。 */
export const lookTemplate = (id: string): { readonly id: string; readonly name: string; readonly look: StoredLook } | null => lookLeaves().find((l) => l.id === id) ?? null;
/** 模板不认识时没写的几格照它填。 */
const FALLBACK_TEMPLATE = "sketch";
/** 环境预设不认识时没写的光源、环境、选中的那一套照它填。 */
const FALLBACK_ENVIRONMENT = "paper";
/** 渲染策略不认识时没写的面的着色、线照它填。 */
const FALLBACK_RENDER_STRATEGY = "line_art";
/** 填上画风模板那几格、屏幕的几块里模板写了而文件没写的：文件写了的 → 模板写了的。模板不认识 = 照「线稿」填、notes 里说一句（引用断了要看得见）。 */
// ---- 只记改了的参数（2026-12-15，屏幕和画风工单第 50 件；user「能不能就是改了参数之后只是记那些改的参数，但是画风别的跟默认的都跟着」「画风只记改了的参数」）----
// 文件里一格 = 改了的那几个参数，叠在跟的那一份（画风模板、环境预设）上；种类不同（kind、mode 不一样）= 这一格整份是自己的、不叠。数组整个算一个值。
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const DISCRIMINANTS = ["kind", "mode"] as const;
const sameKind = (a: Record<string, unknown>, b: Record<string, unknown>): boolean => DISCRIMINANTS.every((d) => !(d in a) || a[d] === b[d]);
/** 把改了的参数（over）叠到跟的那一份（base）上。 */
export function mergeCell(base: unknown, over: unknown): unknown {
  if (over === undefined) return base;
  if (!isObj(over) || !isObj(base) || !sameKind(over, base)) return over;
  const o: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) o[k] = mergeCell(base[k], v);
  return o;
}
const deepEq = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** 完整的一份（full）和跟的那一份（base）不一样的参数；一样 = undefined。种类不同、少了参数 = 整份。 */
export function diffCell(full: unknown, base: unknown): unknown {
  if (deepEq(full, base)) return undefined;
  if (!isObj(full) || !isObj(base) || !sameKind(full, base) || Object.keys(base).some((k) => !(k in full))) return full;
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(full)) { const d = diffCell(v, base[k]); if (d !== undefined) o[k] = d; }
  return Object.keys(o).length ? o : undefined;
}
/** 画风模板、环境预设填的几格里，写的时候只留改了的参数（和不写这一格时的值比；全一样 = 去掉这一格，回到跟随）。没有模板的画风原样（每一格都是它自己的）。 */
const PARTIAL_CELLS = ["light", "surface", "environment", "shading", "line", "marks", "color"] as const;
export function minimizeLook(s0: StoredLook): StoredLook {
  const s = withoutRetired(s0);
  if (s.preset === undefined && s.environment_preset === undefined && s.render_strategy === undefined && s.theme_preset === undefined) return s;
  const o: Record<string, unknown> = { ...(s as unknown as Record<string, unknown>) };
  for (const k of PARTIAL_CELLS) {
    if (o[k] === undefined) continue;
    const without: Record<string, unknown> = { ...o }; delete without[k];
    const followsSomething = s.preset !== undefined || (s.environment_preset !== undefined && (ENV_BLOCKS as readonly string[]).includes(k)) || (s.render_strategy !== undefined && (RENDER_BLOCKS as readonly string[]).includes(k)) || (s.theme_preset !== undefined && k === "marks");
    if (!followsSomething) continue;
    const base = (fillTemplate(without as unknown as StoredLook).filled as unknown as Record<string, unknown>)[k];
    const d = diffCell(mergeCell(base, o[k]), base);
    if (d === undefined) delete o[k]; else o[k] = d;
  }
  return o as unknown as StoredLook;
}

export function fillTemplate(s: StoredLook): { readonly filled: FilledLook; readonly notes: readonly string[] } {
  const notes: string[] = [];
  // ① 跟的那一份：画风模板（不认识 = 线稿）；有环境预设（文件写的 → 模板写的）= 光照、环境、选中的那一套换成它的（不认识 = 「纸（线稿）」）
  //   渲染策略（文件写的 → 模板写的）= 面的着色、线换成它的（不认识 = 「线稿」）。光源、面的着色什么都没得跟 = 引擎自己的那一份（2.19.0 以前存的、没有模板的画风没有这两格）
  const base: Record<string, unknown> = { light: ENGINE_PLAIN_LOOK.light, shading: ENGINE_PLAIN_LOOK.shading };
  if (s.preset !== undefined) {
    let t = lookTemplate(s.preset);
    if (!t) { notes.push(`画风模板「${s.preset}」这个程序不认识：没改过的几格照「线稿」画`); t = lookTemplate(FALLBACK_TEMPLATE)!; }
    Object.assign(base, t.look); delete base.preset;
  }
  const env = s.environment_preset ?? (base.environment_preset as string | undefined);
  if (env !== undefined) {
    let ef: EnvironmentFill | null = environmentFill(env);
    if (!ef) { notes.push(`环境预设「${env}」这个程序不认识：没改过的光源、环境、选中的那一套照「纸（线稿）」画`); ef = environmentFill(FALLBACK_ENVIRONMENT)!; }
    for (const b of ENV_BLOCKS) base[b] = ef[b];   // 选中的那一套 = 环境推荐的；下面主题色预设点了名就换掉
  }
  const strategy = s.render_strategy ?? (base.render_strategy as string | undefined);
  if (strategy !== undefined) {
    let rf: RenderFill | null = renderFill(strategy);
    if (!rf) { notes.push(`渲染策略「${strategy}」这个程序不认识：没改过的面的着色、线照「线稿」画`); rf = renderFill(FALLBACK_RENDER_STRATEGY)!; }
    for (const b of RENDER_BLOCKS) base[b] = rf[b];
  }
  const theme = s.theme_preset ?? (base.theme_preset as string | undefined);
  if (theme !== undefined) {
    const t = themeMarks(theme);
    if (t) base.marks = t; else notes.push(`主题色「${theme}」这个程序不认识：没改过的选中色照环境推荐的画`);
  }
  // ② 叠上文件里写的：画风那几格是改了的参数（叠），别的整格换
  const o: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(withoutRetired(s))) if (v !== undefined && k !== "preset") o[k] = (PARTIAL_CELLS as readonly string[]).includes(k) && base[k] !== undefined ? mergeCell(base[k], v) : v;
  // ③ 叠完再查：叠出来不合法（文件里那几个参数和现在的模板拼不起来）= 这一格照跟的那一份画、说一句
  for (const k of PARTIAL_CELLS) {
    if (base[k] === undefined || o[k] === undefined || CELL_CHECKS[k](o[k])) continue;
    notes.push(`画风的「${k}」那一格改过的参数和现在的模板拼不起来：照模板画`);
    o[k] = base[k];
  }
  return { filled: o as unknown as FilledLook, notes };
}

/** 设备填的九块的名字（文件里的键）。 */
export const DEVICE_BLOCKS = ["tones", "palette", "pixel", "panel", "cell", "vignette", "bloom", "ghost_seconds", "shell"] as const;
export type DeviceBlock = typeof DEVICE_BLOCKS[number];
/** 这一份画风里自己写了值、不跟屏幕模板的是哪几块（只看文件里写的；画风模板写了的那几块算模板的，见 blockFollowed）。 */
export const overriddenBlocks = (s: StoredLook): DeviceBlock[] => DEVICE_BLOCKS.filter((b) => has(s, b));
/** 去掉某几块自己的值（= 重新跟设备）；blocks 不给 = 七块都去掉。别的格（含程序不认识的）原样留着。 */
export function followDevice(s: StoredLook, blocks: readonly DeviceBlock[] = DEVICE_BLOCKS): StoredLook {
  const o: Record<string, unknown> = { ...s };
  for (const b of blocks) delete o[b];
  if (blocks.includes("panel")) delete o.panel_palette;   // 配色是面板的颜色：面板跟屏幕 = 配色也跟屏幕
  return o as unknown as StoredLook;
}

/** 这个名字的设备填什么：设备表里有 = 它的；没有（别的版本的设备、以后文件里自己定的设备）= null。 */
export const deviceFill = (id: string): DeviceFill | null => DEVICES.find((d) => d.id === id)?.fill ?? null;

/** 填满：文件里的一份画风 → 引擎收的轴的值。跟设备的块照设备表现在的值填；设备的名字不认识 = 照「无」填，notes 里说一句（引用断了要看得见）。 */
export function resolveLook(stored: StoredLook): { readonly look: Look; readonly notes: readonly string[] } {
  const { filled: s, notes: templateNotes } = fillTemplate(stored), notes = [...templateNotes];
  if (hasRetiredPalette(stored)) notes.push("画风颜色那一格里的色板这一版搬到了屏幕：文件里那一份不读，存的时候不写（在屏幕 › 颜色里重新选）");
  if (hasRetiredLighting(stored)) notes.push("画风的「光照」那一格这一版拆成了光源和面的着色：文件里那一份不读，存的时候不写（在环境 › 光源、渲染 › 面的着色里重新选）");
  if (hasRetiredFovY(stored.camera)) notes.push("画风推荐的视场角这一版改了名字：文件里那一份不读，存的时候不写（相机的视场角没动；要画风自己推荐一个，在摄像机里重新选）");
  let d = deviceFill(s.device);
  if (!d) { notes.push(`模拟屏幕「${s.device}」这个程序不认识：跟屏幕的几块照「不模拟」画`); d = NO_DEVICE; }
  const tones = s.tones ?? d.tones;
  const px = s.pixel;
  const pixel: LookPixel = !px ? d.pixel
    : px.mode === "fill" ? { mode: "fill", pixel_size: px.pixel_size ?? d.pixel.pixel_size }
    : px.mode === "ratio" ? { mode: "ratio", aspect: px.aspect, pixel_size: px.pixel_size ?? d.pixel.pixel_size }
    : { mode: "fixed", width: px.width, height: px.height, pixel_size: px.pixel_size ?? d.pixel.pixel_size, pixel_aspect: px.pixel_aspect ?? 1, fit: false };
  const look: Look = {
    light: s.light, shading: s.shading, surface: { ...s.surface, show_textures: s.surface.show_textures ?? true, bevel: s.surface.bevel ?? 0 }, environment: s.environment, line: lineOf(s.line), marks: s.marks,
    color: { palette: paletteOf(s.palette !== undefined ? s.palette : d.palette ?? null), levels: tones.levels, bits_per_channel: tones.bits_per_channel, dither: s.color.dither, curve: 1 },   // 色阶量化曲线不在画风里：交给引擎之前 withQuantCurve 填（视图的 quant_curve）
    pixel: pixel.mode === "fixed" ? { ...pixel, ...(d.cropped_from !== undefined ? { cropped_from: d.cropped_from } : {}), ...(d.pointer_subpixels !== undefined ? { pointer_subpixels: d.pointer_subpixels } : {}) } : pixel,   // 裁不裁、指得多细是屏的属性：自己改了宽高也照旧
    screen: {
      panel: withPalette(s.panel ? panelOf(s.panel) : d.panel, s.panel_palette, notes), cell: s.cell ?? d.cell, vignette: s.vignette ?? d.vignette,
      bloom: glowOf(s.bloom !== undefined ? s.bloom : d.bloom),
      ghost_seconds: s.ghost_seconds ?? d.ghost_seconds,
      shell: shellOf(s.shell !== undefined ? s.shell : d.shell),
    },
  };
  return { look, notes };
}
const paletteOf = (p: StoredPalette | null): LookPalette | null => p && !("colors" in p) ? { colors: p, shadows: null } : p as LookPalette | null;
/** 辉光：只取三格（2.17.0 以前存的还带着暗角 vignette，退役了，不理）。 */
const glowOf = (g: LookGlow | null): LookGlow | null => g ? { amount: g.amount, radius: g.radius, cap: g.cap } : null;
/** 壳：圆角、盖着的几块不写 = 方的、什么都不盖（2.8.0 以前存的壳就是这个样子）。 */
const shellOf = (s: DeviceShell | null): LookShell | null => s ? { bezel: s.bezel, body: s.body, depth: s.depth, corner: s.corner ?? 0, cutouts: s.cutouts ?? [] } : null;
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

/** 屏幕推荐的竖直视场角（弧度）；屏不认识 = 缺省。 */
export const screenFovYRecommendation = (s: StoredLook): number => deviceFill(fillTemplate(s).filled.device)?.fov_y_recommendation ?? DEFAULT_FOV_Y;
/** 这一份画风推荐的竖直视场角（弧度）：自己写了的 → 屏幕推荐的。只是推荐，真相是相机的 fov_y（src/user-space/interaction/look-camera.ts）。 */
export const lookFovYRecommendation = (s: StoredLook): number => fillTemplate(s).filled.camera?.fov_y_recommendation ?? screenFovYRecommendation(s);
/** 画风自己写的摄像机那一格；没写、写的是退役的老名字 = undefined（跟屏幕推荐的）。 */
export const ownCamera = (s: StoredLook): LookCamera | undefined => (hasRetiredFovY(s.camera) ? undefined : s.camera);

/** 全屏（视图里和画风正交的一格，src/user-space/workbench/keys.ts 的 SCREEN_FILL）：模拟屏幕的固定分辨率换成铺满，一个画面像素照屏幕自己的大小（pixel_size），壳画成窗口四边的一圈框。
 *  「不模拟」（没有面板、没有壳）和本来就铺满的不动。分辨率、像素高宽比都不变，放大照旧是整数倍，壳的框收到最窄。 */
export function withScreenFill(look: Look, fill: boolean): Look {
  const p = look.pixel;
  if (!fill || p.mode !== "fixed" || (look.screen.panel.kind === "none" && !look.screen.shell)) return look;
  return { ...look, pixel: { ...p, fit: true } };   // 分辨率不变、放大照旧是整数倍（2026-12-16 起；之前按比例撑满）（user 12-14「就是类似unity里面那种全屏」「全屏的时候像素会变细」是之前换成铺满的毛病）
}

/** 色阶量化曲线（视图里和画风正交的一格，src/user-space/workbench/keys.ts 的 QUANT_CURVE；2026-12-15 从画风里搬出来）：填进引擎收的颜色轴。 */
export function withQuantCurve(look: Look, curve: number): Look {
  return { ...look, color: { ...look.color, curve } };
}

/** 配色预设填面板的颜色：预设和面板是同一种（单色 / 彩色反射屏）才填；名字不认识、种类对不上 = 照面板自己的颜色画、说一句（引用断了要看得见）。 */
function withPalette(panel: LookPanel, id: string | undefined, notes: string[]): LookPanel {
  if (id === undefined) return panel;
  const p = panelPalette(id);
  if (!p) { notes.push(`配色「${id}」这个程序不认识：照屏幕自己的颜色画`); return panel; }
  if (p.kind !== panel.kind) { notes.push(`配色「${p.name}」配不上这种面板：照屏幕自己的颜色画`); return panel; }
  if (p.kind === "reflective_color") return { kind: "reflective_color", tint: p.tint, black: p.black };
  return { kind: p.kind, off: p.off, on: p.on, dot: p.dot };
}

/** 2.19.0 之前画风颜色那一格里的色板（退役：读的时候不理、存的时候不写；屏幕和画风工单第 74 件）。 */
const hasRetiredPalette = (s: StoredLook): boolean => isObj(s.color) && "palette" in s.color;
/** 2.20.0 之前的光照那一格（光源和面的着色混在一起；屏幕和画风工单第 82 件拆开）：退役，读的时候不理、存的时候不写，不替人换算成新的两格。 */
const hasRetiredLighting = (s: StoredLook): boolean => "lighting" in s;
/** 去掉退役的格。 */
function withoutRetired(s0: StoredLook): StoredLook {
  let s = s0;
  if (hasRetiredLighting(s)) { const { lighting: _, ...rest } = s as unknown as Record<string, unknown>; s = rest as unknown as StoredLook; }
  if (hasRetiredFovY(s.camera)) { const { camera: _, ...rest } = s; s = rest; }
  if (!hasRetiredPalette(s)) return s;
  const { palette: _, ...color } = s.color as Record<string, unknown>;
  return { ...s, color } as unknown as StoredLook;
}
