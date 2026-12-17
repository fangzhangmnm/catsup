// edited 2026-12-10 by Claude Fable 5.2：查的是文件里存的那一种（StoredLook：带设备的名字，设备填的块可以不写）；lookGaps 搬到 ./stored.ts（它要先把跟设备的块填满）。
// look/check.ts —— 文件里一份画风（七条轴的值）合不合法：工作台的视图读 `look`、`look_presets` 时用。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀）
// 只查程序认识的那些格：每一格要在、形状要对（颜色 = "#rrggbb"，数是有限数，选项是认识的词）；不对 = 整份不读（工作台照它的规矩：这一格回到 initial、说一句）。
// 程序不认识的格（以后的版本加的轴、加的参数）不查、不拦：它们跟着这一份值留在内存里，存的时候原样写回（user 12-04：不认识的 property、列必须通过）。
// edited 2026-12-10 by Claude Opus 5.5（画风工单第 3 刀）：多 lookGaps——一份画风画不画得出来（引擎的纯函数 lookGapsOf），看法面板照它说；经这条现成的 import 拿，不另开一条往引擎门牌的 import。〔2026-12-15：lookGaps 在 ./stored.ts，引擎的名字的转口搬到 ./render-engine.ts，这个文件只留检查。〕
import type { StoredLook, StoredPixel } from "./stored.ts";
export type { StoredLook };   // 工作台的键经这里拿画风的类型
import type { Look, LookCell, LookColor, LookColorAxis, LookEnvironment, LookGlow, LookLight, LookShading, LookLine, LookMarks, LookPanel, LookPixel, LookShell, LookCutout, LookSurface } from "./render-engine.ts";

type O = Record<string, unknown>;
const obj = (v: unknown): v is O => v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const bool = (v: unknown): v is boolean => typeof v === "boolean";
const color = (v: unknown): boolean => typeof v === "string" && /^#[0-9a-f]{6}$/.test(v);
const nums = (o: O, ...k: string[]): boolean => k.every((x) => num(o[x]));
const colors = (o: O, ...k: string[]): boolean => k.every((x) => color(o[x]));
const orNull = (v: unknown, f: (x: unknown) => boolean): boolean => v === null || f(v);

const light = (v: unknown): boolean => obj(v) && (v.kind === "sun" || (v.kind === "lamp" && bool(v.follow_camera) && nums(v, "azimuth_deg", "elevation_deg")));
/** 面的着色（look 子模块 2.20.0；以前和光源同在 lighting 一格，老文件里的 lighting 不查、不读：src/look/stored.ts 的 withoutRetired）。 */
function shading(v: unknown): boolean {
  if (!obj(v)) return false;
  switch (v.kind) {
    case "shadeless": case "standard": return true;
    case "quantized": return nums(v, "bands", "soft", "contrast") && (v.bands as number) >= 2 && colors(v, "shadow_tint");
    case "fixed_function": return (v.falloff === "two_sided" || v.falloff === "half_lambert") && nums(v, "contrast") && colors(v, "shadow_tint");
    case "rim": return nums(v, "shade", "rim", "rim_power") && colors(v, "rim_color");
    default: return false;
  }
}
const surface = (v: unknown): boolean => obj(v) && (v.kind === "model" || v.kind === "part" || v.kind === "override") && color(v.color) && orNull(v.back, color)
  && nums(v, "metallic", "roughness", "coat", "coat_roughness", "specular") && Array.isArray(v.layers) && v.layers.every((l) => obj(l) && typeof l.recipe === "string" && num(l.amount) && color(l.color))
  && (v.show_textures === undefined || bool(v.show_textures))   // 不写 = 开着（2.0.0 存的文件没有这一格；src/look/stored.ts 的 StoredSurface）
  && (v.bevel === undefined || (num(v.bevel) && (v.bevel as number) >= 0));   // 不写 = 0（2.1.0 存的文件没有这一格）；上限归引擎（BEVEL_MAX，超了照上限画、说一句）
function environment(v: unknown): boolean {
  if (!obj(v)) return false;
  if (v.kind === "document") return true;
  return v.kind === "override" && color(v.background)
    && orNull(v.sky, (s) => obj(s) && typeof s.recipe === "string" && nums(s, "amount", "exposure", "sun_azimuth_deg", "sun_elevation_deg"))
    && orNull(v.ground, color)
    && orNull(v.ambient_occlusion, (a) => obj(a) && nums(a, "amount", "radius", "ground_radius", "soft"))
    && (v.grid === undefined || orNull(v.grid, color));   // 网格颜色（look 子模块 2.11.0 加的；不写 = 引擎推）
}
const DITHERS: ReadonlySet<unknown> = new Set(["none", "ordered_4x4", "n64"]);
/** 颜色轴里画风自己的那一半：抖动。色板 2.19.0 搬到屏幕（下面的 palette）：老文件这一格里的 palette 不查、不读（src/look/stored.ts 的 withoutRetired）。 */
const color2 = (v: unknown): boolean => obj(v) && DITHERS.has(v.dither);
/** 量化的色板（屏幕填的一块，look 子模块 2.19.0）。 */
const colorList = (v: unknown): v is unknown[] => Array.isArray(v) && v.length > 0 && v.every(color);
const palette = (v: unknown): boolean => orNull(v, (p) => colorList(p)   // 2.20.0 以前存的 = 只有颜色、没有影子表
  || (obj(p) && colorList(p.colors) && orNull(p.shadows, (s) => Array.isArray(s) && s.length === (p.colors as unknown[]).length && s.every((i) => Number.isInteger(i) && i >= 0 && i < (p.colors as unknown[]).length))));   // 色阶量化曲线 2.13.0 起不在画风里（视图的 quant_curve）；老文件里的 curve 不理
const tones = (v: unknown): boolean => obj(v) && orNull(v.levels, (n) => num(n) && (n as number) >= 2) && orNull(v.bits_per_channel, (b) => num(b) && (b as number) >= 1);
/** 线 = 画哪些边 × 怎么画（look 子模块 2.5.0，绘制工单第 51 刀）。2.4.0 以前存的三个开关（edge_style 是空的一组 / outline / glow）不认 = 整份不读、说一句（丢一格画风不疼，user 12-14「看法丢东西不疼」）。 */
const EDGES: ReadonlySet<unknown> = new Set(["none", "silhouette", "silhouette_structure", "wireframe"]);
const edgeStyle = (e: unknown): boolean => obj(e) && ((e.kind === "line_art" && (e.color === undefined || color(e.color)))   // 线稿的颜色（look 子模块 2.14.0；不写 = #2a2a2a，2.13.0 的程序画的就是它）
  || (e.kind === "pixel_outline" && (e.side === "inside" || e.side === "outside") && color(e.color) && nums(e, "follow_base", "shade") && bool(e.dark_side) && bool(e.inner))   // crease_deg 2.16.0 退役：老文件里写着的不理（平滑工单第 6 刀）
  || (e.kind === "glow" && color(e.color) && nums(e, "core", "width_px", "profile", "hidden")));
const line = (v: unknown): boolean => obj(v) && EDGES.has(v.edges) && edgeStyle(v.edge_style);
const size = (v: unknown): boolean => v === undefined || (num(v) && v >= 1);
function pixel(v: unknown): boolean {
  if (!obj(v) || !size(v.pixel_size)) return false;
  if (v.mode === "fill") return true;
  if (v.mode === "ratio") return num(v.aspect) && (v.aspect as number) > 0;   // 只定比例（look 子模块 2.9.0）
  return v.mode === "fixed" && nums(v, "width", "height") && (v.width as number) >= 1 && (v.height as number) >= 1
    && (v.pixel_aspect === undefined || (num(v.pixel_aspect) && (v.pixel_aspect as number) > 0));   // 不写 = 方的（look 子模块 2.5.0 加的这一格）
}
const PANELS: ReadonlySet<unknown> = new Set(["none", "crt_tv", "crt_pc", "crt_rgb", "backlit", "reflective_color"]);
const frac = (x: unknown): boolean => num(x) && (x as number) >= 0 && (x as number) <= 1;
/** 带背光的液晶的两格（look 子模块 2.4.0 加的）：都写或者都不写；偏色 tint（2.10.0 加的）可以单独不写；不写 = 2.3.0 存的，那时的程序照 0.92 / 0.025 画（src/look/stored.ts 的 BACKLIT_2_3）。2.17.0 以前还有一格四角暗 vignette，退役了，读的时候不理。 */
const backlit = (v: Record<string, unknown>): boolean => (v.tint === undefined || colors(v, "tint")) && ((v.saturation === undefined && v.black === undefined) || (num(v.saturation) && (v.saturation as number) >= 0 && frac(v.black)));
const panel = (v: unknown): boolean => obj(v) && ((PANELS.has(v.kind) && (v.kind !== "backlit" || backlit(v)) && (v.kind !== "crt_pc" || v.line_doubling === undefined || typeof v.line_doubling === "boolean") && (v.kind !== "reflective_color" || ((v.tint === undefined || colors(v, "tint")) && (v.black === undefined || frac(v.black))))) || ((v.kind === "reflective_mono" || v.kind === "emissive_mono") && colors(v, "off", "on") && (v.dot === undefined || v.dot === null || colors(v, "dot"))));
const cell = (v: unknown): boolean => obj(v) && num(v.gap) && v.gap >= 0 && (v.shape === "square" || v.shape === "ring" || (v.shape === "char" && nums(v, "char_w", "char_h") && (v.char_w as number) >= 1 && (v.char_h as number) >= 1));
const glow = (v: unknown): boolean => orNull(v, (g) => obj(g) && nums(g, "amount", "radius", "cap"));   // 2.17.0 以前还有暗角 vignette，退役了，不理
const cutout = (c: unknown): boolean => obj(c) && nums(c, "x", "y", "w", "h") && color(c.color);
const shell = (v: unknown): boolean => orNull(v, (x) => obj(x) && colors(x, "bezel", "body") && num(x.depth)
  && (x.corner === undefined || (num(x.corner) && (x.corner as number) >= 0)) && (x.cutouts === undefined || (Array.isArray(x.cutouts) && x.cutouts.every(cutout))));   // corner、cutouts 不写 = 方的、什么都不盖（look 子模块 2.9.0 加的）
/** 设备填的块：不写 = 跟设备；写了就要对。 */
const opt = (v: unknown, f: (x: unknown) => boolean): boolean => v === undefined || f(v);
const marks = (v: unknown): boolean => obj(v) && colors(v, "face_selected", "face_active", "face_hover", "edge_selected", "edge_active", "point_selected", "point_active", "warn") && bool(v.keep);   // faces（选中的面怎么画）look 子模块 2.22.0 退役：老文件里写着的不理

/** 摄像机（look 子模块 2.23.0）：竖直视场角，弧度，0 到 π 之间。 */
const camera = (v: unknown): boolean => obj(v) && (hasRetiredFovY(v) || (num(v.fov_y_recommendation) && v.fov_y_recommendation > 0 && v.fov_y_recommendation < Math.PI));
/** 摄像机那一格是 2.23.0 存的老名字 fov_y（2026-12-17 改名）：退役，读的时候不理、存的时候不写，整份画风照样合法。 */
export const hasRetiredFovY = (camera: unknown): boolean => obj(camera) && "fov_y" in camera && !("fov_y_recommendation" in camera);
const word = (v: unknown): boolean => typeof v === "string" && v.length > 0;
/** 文件里的一份画风（src/look/stored.ts 的 StoredLook）：写了画风模板（preset）= 模板填的几格写了的都对、没写的跟模板；没写模板 = 那几格都得在。屏幕的七块写了的都对。
 *  模板、屏幕模板的名字只要是一个不空的词：这个程序不认识的照样合法（填的时候照「线稿」/「不模拟」、说一句）。 */
/** 画风模板、环境预设填的几格各自的检查（叠上改了的参数之后查；src/look/stored.ts 的 fillTemplate 用）。 */
export const CELL_CHECKS: Readonly<Record<"light" | "surface" | "environment" | "shading" | "line" | "marks" | "color", (v: unknown) => boolean>> = { light, surface, environment, shading, line, marks, color: color2 };
export function isStoredLook(v: unknown): v is StoredLook {
  if (!obj(v)) return false;
  // 有模板（或环境预设）：一格可以不写、写全，也可以只写改了的几个参数（look 子模块 2.15.0；叠上去之后在 src/look/stored.ts 的 fillTemplate 里再查）
  const part = (x: unknown, f: (y: unknown) => boolean): boolean => x === undefined || f(x) || (obj(x) && !("kind" in x) && !("mode" in x));   // 只写改了的参数的那一格不带种类（种类换了 = 整格存，要整格合法）
  const slot = v.preset === undefined ? (x: unknown, f: (y: unknown) => boolean) => f(x) : part;   // 没有模板：每一格都得写全
  const envSlot = v.environment_preset === undefined ? slot : part;   // 写了环境预设：光源、环境、选中的那一套不写 = 跟它（look 子模块 2.12.0）
  const renderSlot = v.render_strategy === undefined ? slot : part;   // 写了渲染策略：面的着色、线不写 = 跟它（look 子模块 2.20.0）
  const themeSlot = v.theme_preset === undefined ? envSlot : part;   // 写了主题色预设：选中的那一套不写 = 跟它（look 子模块 2.19.0）
  return (v.preset === undefined || word(v.preset)) && (v.environment_preset === undefined || word(v.environment_preset)) && (v.theme_preset === undefined || word(v.theme_preset)) && (v.render_strategy === undefined || word(v.render_strategy))
    && part(v.light, light) && part(v.shading, shading)   // 没有预设可跟时也可以不写（= 引擎自己的那一份；2.19.0 以前存的没有这两格）
    && slot(v.surface, surface) && envSlot(v.environment, environment) && renderSlot(v.line, line) && themeSlot(v.marks, marks) && slot(v.color, color2) && slot(v.device, word)
    && opt(v.tones, tones) && opt(v.palette, palette) && opt(v.pixel, pixel) && opt(v.panel, panel) && opt(v.cell, cell) && opt(v.vignette, frac) && opt(v.bloom, glow) && opt(v.ghost_seconds, (g) => num(g) && g >= 0) && opt(v.shell, shell) && opt(v.panel_palette, word) && opt(v.camera, camera);
}

/** 用户存的一个 preset：名字（不空）+ 一份画风。 */
export interface LookPreset { readonly name: string; readonly look: StoredLook }
/** 用户存的分辨率（名字 + 像素那一块：宽、高、像素的高宽比一起存；look 子模块 2.18.0，user 12-15「分辨率应该也能自己设置和保存预设」「分辨率和aspect也是一起的」）。 */
export interface PixelPreset { readonly name: string; readonly pixel: StoredPixel }
export const isPixelPreset = (v: unknown): v is PixelPreset => obj(v) && typeof v.name === "string" && v.name.length > 0 && pixel(v.pixel);
export const isLookPreset = (v: unknown): v is LookPreset => obj(v) && typeof v.name === "string" && v.name.length > 0 && isStoredLook(v.look);
