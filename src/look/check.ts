// look/check.ts —— 文件里一份画风（七条轴的值）合不合法：工作台的视图读 `look`、`look_presets` 时用。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀）
// 只查程序认识的那些格：每一格要在、形状要对（颜色 = "#rrggbb"，数是有限数，选项是认识的词）；不对 = 整份不读（工作台照它的规矩：这一格回到 initial、说一句）。
// 程序不认识的格（以后的版本加的轴、加的参数）不查、不拦：它们跟着这一份值留在内存里，存的时候原样写回（user 12-04：不认识的 property、列必须通过）。
// edited 2026-12-10 by Claude Opus 5.5（画风工单第 3 刀）：多 lookGaps——一份画风画不画得出来（引擎的纯函数 lookGapsOf），看法面板照它说；经这条现成的 import 拿，不另开一条往引擎门牌的 import。
import { lookGapsOf, type Look } from "../minccino/index.ts";
export type { Look };   // 工作台的键经这里拿画风的类型（不另开一条往引擎门牌的 import）

type O = Record<string, unknown>;
const obj = (v: unknown): v is O => v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const bool = (v: unknown): v is boolean => typeof v === "boolean";
const color = (v: unknown): boolean => typeof v === "string" && /^#[0-9a-f]{6}$/.test(v);
const nums = (o: O, ...k: string[]): boolean => k.every((x) => num(o[x]));
const colors = (o: O, ...k: string[]): boolean => k.every((x) => color(o[x]));
const orNull = (v: unknown, f: (x: unknown) => boolean): boolean => v === null || f(v);

function lighting(v: unknown): boolean {
  if (!obj(v)) return false;
  switch (v.kind) {
    case "unlit": case "camera": case "full": return true;
    case "bands": return nums(v, "bands", "soft", "ramp", "contrast", "azimuthDeg", "elevationDeg") && (v.bands as number) >= 2 && colors(v, "shadowTint");
    case "rim": return nums(v, "shade", "rim", "rimPower") && colors(v, "rimColor");
    default: return false;
  }
}
const surface = (v: unknown): boolean => obj(v) && (v.kind === "model" || v.kind === "part" || v.kind === "override") && color(v.base) && orNull(v.back, color)
  && nums(v, "metal", "rough", "coat", "coatRough", "spec") && Array.isArray(v.layers) && v.layers.every((l) => obj(l) && typeof l.recipe === "string" && num(l.amount) && color(l.color));
function environment(v: unknown): boolean {
  if (!obj(v)) return false;
  if (v.kind === "document") return true;
  return v.kind === "override" && color(v.background)
    && orNull(v.sky, (s) => obj(s) && typeof s.recipe === "string" && nums(s, "amount", "exposure", "sunAzimuthDeg", "sunElevationDeg"))
    && orNull(v.ground, color)
    && orNull(v.occlusion, (a) => obj(a) && nums(a, "amount", "radius", "groundRadius", "soft"));
}
const colorAxis = (v: unknown): boolean => obj(v) && orNull(v.palette, (p) => Array.isArray(p) && p.length > 0 && p.every(color))
  && orNull(v.bitsPerChannel, (b) => num(b) && (b as number) >= 1) && (v.dither === "none" || v.dither === "ordered-4x4" || v.dither === "n64");
const line = (v: unknown): boolean => obj(v) && bool(v.sketch)
  && orNull(v.outline, (o) => obj(o) && (o.side === "inside" || o.side === "outside") && color(o.color) && nums(o, "followBase", "shade") && bool(o.darkSide) && bool(o.inner) && (o.widthPx === 1 || o.widthPx === 2))
  && orNull(v.glow, (g) => obj(g) && color(g.color) && nums(g, "core", "widthPx", "profile", "hidden"));
function pixel(v: unknown): boolean {
  if (!obj(v)) return false;
  if (v.mode === "fill") return num(v.sizePx) && (v.sizePx as number) >= 1;
  return v.mode === "fixed" && nums(v, "width", "height") && (v.width as number) >= 1 && (v.height as number) >= 1;
}
const screen = (v: unknown): boolean => obj(v) && orNull(v.glow, (g) => obj(g) && nums(g, "amount", "radius", "cap")) && num(v.vignette) && SCREEN_KINDS.has(v.kind as string);
/** 屏幕的几种（contract/look.ts LookScreenKind；2026-12-10 以前是 crt 一个开关，那样的一格读不了）。 */
const SCREEN_KINDS: ReadonlySet<string> = new Set(["none", "crt-tv", "crt-pc", "tft", "gb", "gba", "casio", "brick"]);
const marks = (v: unknown): boolean => obj(v) && colors(v, "faceSelected", "faceActive", "faceHover", "edgeSelected", "edgeActive", "pointSelected", "pointActive", "warn") && bool(v.keep) && (v.faces === "fill" || v.faces === "edges");

/** 一份画风：七条轴都在、程序认识的格都对。 */
export function isLook(v: unknown): v is Look {
  return obj(v) && lighting(v.lighting) && surface(v.surface) && environment(v.environment) && colorAxis(v.color) && line(v.line) && pixel(v.pixel) && screen(v.screen) && marks(v.marks);
}

/** 用户存的一个 preset：名字（不空）+ 一份画风。 */
export interface LookPreset { readonly name: string; readonly look: Look }
export const isLookPreset = (v: unknown): v is LookPreset => obj(v) && typeof v.name === "string" && v.name.length > 0 && isLook(v.look);

/** 这一份画风里引擎画不出来、照最近的画了的几样（每样一句话；空 = 都照着画）。文件里的值不动。 */
export const lookGaps = (look: Look): readonly string[] => lookGapsOf(look);
