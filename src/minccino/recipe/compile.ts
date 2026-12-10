// minccino/recipe/compile.ts —— 七条轴的值 → 引擎的旋钮（Recipe）。纯函数，node 里能跑。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀）
//
// 引擎只收轴的值（contract/look.ts），这里是唯一把轴翻成旋钮的地方。引擎画不出来的组合：照最近的画，交回一句话说哪一样没照着画（gaps），
// 文件里的值不动（自适应 / 降档不改文件，设计第二节）。每一条 gap 只说引擎这一侧的事实，说给人看的那一句由界面定（画风工单第 3 刀）。
// 几样跟着别的轴走、不另开一格的（照现有七种画风原样搬，规则写在这里，不按画风的名字分路）：
//   · 画面只有两色（色板两色，或者只能显示两档）→ 网格线画成最暗那一色的点线（两色的屏没有中间调可用）；
//   · 发光的线 → 网格线 = 线色的一半亮、地面三色轴 = 线色（Tron 10-29 user「tron三色轴换成主色调」「tron的网络用我们自己的网络」）；
//   · 轮廓光的面里，选中的面被拉向选中的边的颜色（Tron 的 Clu 橙）。
import type { Look, LookColor, LookEnvironment } from "../contract/look.ts";
import { ENV_RECIPES, SURFACE_RECIPES, type EnvRecipeId, type SurfaceRecipeId } from "../paintshop/index.ts";
import { PALETTE } from "../palette.ts";
import type { PanelMode, Recipe, ScreenRecipe, SurfaceLayer } from "./index.ts";

export interface CompiledLook { readonly recipe: Recipe; readonly gaps: readonly string[] }

const hex = (c: LookColor): number => parseInt(c.slice(1), 16);
const toHex = (n: number): LookColor => `#${n.toString(16).padStart(6, "0")}`;
/** 一个颜色乘一个系数（逐通道，sRGB 的数，四舍五入）。 */
const scale = (c: number, f: number): number => {
  const ch = (sh: number): number => Math.min(255, Math.round(((c >> sh) & 255) * f));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** 引擎自己的那一份：跟相机的平光 + 线稿，所有旋钮都是「不动」的那一条渲染（截图基线 0 像素差）。VR 里、拍缩略图时照这一份画；setLook 之前也是这一份。 */
export const ENGINE_PLAIN_LOOK: Look = Object.freeze({
  lighting: Object.freeze({ kind: "camera" }),
  surface: Object.freeze({ kind: "model", base: toHex(PALETTE.face), back: null, metal: 0, rough: 0.6, coat: 0, coatRough: 0.05, spec: 1, layers: Object.freeze([]) }),
  environment: Object.freeze({ kind: "override", background: toHex(PALETTE.background), sky: null, ground: null, occlusion: null }),
  color: Object.freeze({ palette: null, levels: null, bitsPerChannel: null, dither: "none" }),
  marks: Object.freeze({ faceSelected: "#96bde5", faceActive: "#679fda", faceHover: "#b9d3ee", edgeSelected: "#2b6cb0", edgeActive: "#7eaee0", pointSelected: "#2b6cb0", pointActive: "#7eaee0", warn: "#cc3333", keep: false, faces: "fill" }),
  line: Object.freeze({ sketch: true, outline: null, glow: null }),
  pixel: Object.freeze({ mode: "fill", sizePx: 1 }),
  screen: Object.freeze({ panel: Object.freeze({ kind: "none" }), cell: Object.freeze({ shape: "square", gap: 0 }), glow: null, ghostSeconds: 0, shell: null }),
}) as Look;

/** 「照文档」的环境还没有来处（根定义上还没有天空盒、光照）时照这个画。 */
const FALLBACK_ENVIRONMENT = { kind: "override", background: toHex(PALETTE.background), sky: null, ground: null, occlusion: null } as const;

export function compileLook(look: Look): CompiledLook {
  const gaps: string[] = [];
  const s = look.surface, sel = look.marks, line = look.line;

  // ---- 环境 ----
  let env: Extract<LookEnvironment, { kind: "override" }>;
  if (look.environment.kind === "document") { gaps.push("环境「照文档」：根定义上还没有天空盒和光照，照纸色背景、不带天和地面画"); env = FALLBACK_ENVIRONMENT; }
  else env = look.environment;
  let sky: Recipe["light"]["env"] = null;
  if (env.sky) {
    if (hasOwn(ENV_RECIPES, env.sky.recipe)) sky = { recipe: env.sky.recipe as EnvRecipeId, amount: env.sky.amount, exposure: env.sky.exposure, sunAz: env.sky.sunAzimuthDeg, sunEl: env.sky.sunElevationDeg };
    else gaps.push(`环境的天：引擎里没有「${env.sky.recipe}」这种天，不画天`);
  }

  // ---- 表面 ----
  const colorize = s.kind === "model" ? "model" : s.kind === "part" ? "part" : "none";
  const layers: SurfaceLayer[] = [];
  for (const l of s.layers) {
    if (hasOwn(SURFACE_RECIPES, l.recipe)) layers.push({ recipe: l.recipe as SurfaceRecipeId, amount: l.amount, color: hex(l.color) });
    else gaps.push(`表面层：引擎里没有「${l.recipe}」这种表面层，不画它`);
  }

  // ---- 光照 ----
  let shade: Recipe["material"]["shade"], flat: Recipe["material"]["flat"] = null, rim: Recipe["material"]["rim"] = null, pbr: Recipe["material"]["pbr"] = null;
  const L = look.lighting;
  if (L.kind === "full" && !sky) gaps.push("光照「全量」要环境里有天：照跟相机的平光画");
  const kind = L.kind === "full" && !sky ? "camera" : L.kind;
  if (kind === "unlit" || kind === "camera") {
    shade = kind === "unlit" ? "none" : "camera";
    if (s.kind !== "model") gaps.push("表面：「不打光」「跟相机的平光」现在只照模型的颜色画");
    if (hex(s.base) !== PALETTE.face) gaps.push("表面的底色：「不打光」「跟相机的平光」时没上色的面照引擎的灰画");
  } else if (L.kind === "bands") {
    shade = "flat";
    flat = { base: hex(s.base), shadowTint: hex(L.shadowTint), contrast: L.contrast, ramp: L.ramp, steps: Math.max(1, Math.round(L.bands) - 1), soft: L.soft, lightAz: L.azimuthDeg, lightEl: L.elevationDeg };
  } else if (L.kind === "rim") {
    shade = "rim";
    if (s.kind !== "override") gaps.push("表面：轮廓光不借模型的颜色，照表面的底色画");
    rim = { face: hex(s.base), back: hex(s.back ?? s.base), shade: L.shade, rim: L.rim, rimPower: L.rimPower, rimColor: hex(L.rimColor), select: hex(sel.edgeSelected) };
  } else {
    shade = "pbr";
    pbr = { base: hex(s.base), metal: s.metal, rough: s.rough, coat: s.coat, coatRough: s.coatRough, spec: s.spec };
  }
  if (shade !== "pbr" && layers.length) gaps.push("表面层：只在全量光照下画");
  if (shade !== "rim" && s.back !== null) gaps.push("表面的背面色：只在轮廓光下画");

  // ---- 线 ----
  const glow = line.glow ? { line: hex(line.glow.color), core: line.glow.core, widthPx: line.glow.widthPx, profile: line.glow.profile, hidden: line.glow.hidden } : null;
  const pixelOutline = line.outline ? { side: line.outline.side, color: hex(line.outline.color), tint: line.outline.followBase, shade: line.outline.shade, darkSide: line.outline.darkSide, inner: line.outline.inner, width: line.outline.widthPx } : null;

  // ---- 颜色 ----
  const c = look.color;
  let quantize: Recipe["post"]["quantize"] = null;
  const ordered = c.dither === "ordered-4x4";
  if (c.dither === "n64") gaps.push("颜色：N64 那种抖动还没有，照不抖动画");
  const bits = c.bitsPerChannel !== null ? Math.max(1, Math.min(8, Math.round(c.bitsPerChannel))) : null;
  if (c.palette) {
    if (c.palette.length === 2) quantize = { levels: 2, dark: hex(c.palette[0]!), light: hex(c.palette[1]!), dither: ordered, bits: null };
    else gaps.push("颜色：色板现在只画两色");
    if (c.levels !== null) gaps.push("颜色：有色板时不看「能显示几档」");
  } else if (c.levels !== null) quantize = { levels: Math.max(2, Math.round(c.levels)), dark: 0x000000, light: 0xffffff, dither: ordered, bits: null };
  else if (ordered && bits === null) gaps.push("颜色：抖动要有色板、档数或者色深");
  if (!quantize && bits !== null && bits < 8) quantize = { levels: null, dark: 0x000000, light: 0xffffff, dither: ordered, bits };
  /** 两色（色板两色，或者只有两档）：没有中间调可用——网格线画成最暗那一色的点线。 */
  const twoTone = quantize !== null && quantize.levels === 2;

  // ---- 像素、屏幕 ----
  const P = look.pixel, S = look.screen;
  let pixelate = 1, fixed: ScreenRecipe["fixed"] = null;
  if (P.mode === "fill") pixelate = Math.max(1, P.sizePx);
  else fixed = { width: Math.max(1, Math.round(P.width)), height: Math.max(1, Math.round(P.height)) };
  const PANEL: Readonly<Record<Look["screen"]["panel"]["kind"], PanelMode>> = { none: 0, "crt-tv": 1, "crt-pc": 2, backlit: 3, "reflective-mono": 4, "reflective-color": 5 };
  const panel = PANEL[S.panel.kind], lcd = panel >= 3;
  if (panel !== 0 && P.mode === "fill" && P.sizePx < 2) gaps.push("屏幕的面板：像素是原生的，面板的格子、扫描线看不出来（配固定屏或者像素 ×2 以上）");
  if (!lcd && (S.cell.shape === "ring" || S.cell.gap > 0)) gaps.push("屏幕的像素形状：只有液晶的面板画（CRT 的条纹归面板，没有面板时不画）");
  if (S.shell && P.mode === "fill") gaps.push("屏幕的塑料壳：铺满时没有地方画，只有固定屏画");
  const G = S.glow;
  const bloom = G ? { amount: G.amount, radius: G.radius, cap: G.cap, vignette: G.vignette } : null;
  if (bloom && pixelOutline) gaps.push("线：有辉光时不画像素描边");
  if (bloom && quantize) { gaps.push("颜色：有辉光时不收档数、色深，也不抖动"); quantize = null; }

  const recipe: Recipe = {
    colors: { paper: hex(env.background), warn: hex(sel.warn) },
    marks: { faceSelected: hex(sel.faceSelected), faceActive: hex(sel.faceActive), faceHover: hex(sel.faceHover), edgeSelected: hex(sel.edgeSelected), edgeActive: hex(sel.edgeActive), pointSelected: hex(sel.pointSelected), pointActive: hex(sel.pointActive) },
    ownMarks: sel.keep,
    facesAsEdges: sel.faces === "edges",
    material: { shade, edges: line.sketch || glow ? "all" : "none", colorize, flat, rim, glow, pbr, surface: layers },
    light: {
      ground: env.ground !== null ? { color: hex(env.ground) } : null, ao: env.occlusion ? { ...env.occlusion } : null, env: sky,
      ...(twoTone && quantize ? { gridColor: quantize.dark, gridStipple: true } : glow ? { gridColor: scale(glow.line, 0.5) } : {}),
      ...(glow ? { axisColors: [glow.line, glow.line, glow.line] as const } : {}),
    },
    post: { pixelOutline, bloom, quantize },
    screen: {
      pixelate, fixed, panel, off: S.panel.kind === "reflective-mono" ? hex(S.panel.off) : 0xffffff, on: S.panel.kind === "reflective-mono" ? hex(S.panel.on) : 0x000000,
      gap: lcd && S.cell.shape === "square" ? Math.max(0, Math.min(0.5, S.cell.gap)) : 0, ring: lcd && S.cell.shape === "ring",
      ghost: Math.max(0, S.ghostSeconds), shell: S.shell && fixed ? { frame: hex(S.shell.frame), body: hex(S.shell.body), depth: Math.max(0, Math.min(1, S.shell.depth)) } : null,
    },
  };
  return { recipe, gaps };
}

/** 这一份画风里引擎画不出来、会照最近的画的几样（每样一句话；空 = 都照着画）。和 setLook 之后的 lookGaps() 是同一份话；纯函数，画风那一层的面板照它说（画风工单第 3 刀，2026-12-10）。 */
export function lookGapsOf(look: Look): readonly string[] { return compileLook(look).gaps; }
