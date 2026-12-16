// minccino/recipe/compile.ts —— 七条轴的值 → 引擎的旋钮（Recipe）。纯函数，node 里能跑。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 2 刀）
//
// 引擎只收轴的值（contract/look.ts），这里是唯一把轴翻成旋钮的地方。引擎画不出来的组合：照最近的画，交回一句话说哪一样没照着画（gaps），
// 文件里的值不动（自适应 / 降档不改文件，设计第二节）。每一条 gap 只说引擎这一侧的事实，说给人看的那一句由界面定（画风工单第 3 刀）。
// 几样跟着别的轴走、不另开一格的（照现有七种画风原样搬，规则写在这里，不按画风的名字分路）：
//   · 画面只有两色（色板两色，或者只能显示两档）→ 网格线画成最暗那一色的点线（两色的屏没有中间调可用）；
//   · 发光的线 → 网格线 = 线色的一半亮、地面三色轴 = 线色（Tron 10-29 user「tron三色轴换成主色调」「tron的网络用我们自己的网络」）；
//   · 面的着色四档走引擎里四条现成的面 shader 中的哪一条，只在这里定（第 82 件）：无明暗、照模型的颜色 = 线稿那条；无明暗、别的表面 = 平涂那条、明暗强度 0；分阶光照、half_lambert = 平涂那条；
//     two_sided = 线稿那条；全量渲染 = PBR 那条；rim = Tron 那条。四条并成一条 = 第 94 件；
//   · 轮廓光的面里，选中的面被拉向选中的边的颜色（Tron 的 Clu 橙）。
import { BEVEL_MAX, type Look, type LookColor, type LookEnvironment, type LookShading } from "../contract/look.ts";
import { ENV_RECIPES, SURFACE_RECIPES, type EnvRecipeId, type SurfaceRecipeId } from "../paintshop/index.ts";
import { PALETTE } from "../palette.ts";
import { PALETTE_MAX, type FlatShade, type PanelMode, type Recipe, type ScreenRecipe, type SurfaceLayer } from "./index.ts";

export interface CompiledLook { readonly recipe: Recipe; readonly gaps: readonly string[] }

const hex = (c: LookColor): number => parseInt(c.slice(1), 16);
const toHex = (n: number): LookColor => `#${n.toString(16).padStart(6, "0")}`;
/** 一个颜色乘一个系数（逐通道，sRGB 的数，四舍五入）。 */
const scale = (c: number, f: number): number => {
  const ch = (sh: number): number => Math.min(255, Math.round(((c >> sh) & 255) * f));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
/** 这种天是像素天（涂装车间里 pixel = true 的配方）：只当背景画，不当光照。 */
const isPixelSky = (recipe: EnvRecipeId): boolean => !!(ENV_RECIPES[recipe] as { pixel?: boolean }).pixel;
const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** 跟相机的平光（建模时的默认那盏灯）：相机的右上方一点（方向 = 朝相机 1、往上 0.55、往右 0.35）。天里没有太阳、光源却写着太阳时也照它。 */
const HEADLIGHT = Object.freeze({ kind: "lamp", follow_camera: true, azimuth_deg: 19.290046, elevation_deg: 27.434823 } as const);

/** 引擎自己的那一份：跟相机的平光 + 线稿，所有旋钮都是「不动」的那一条渲染（截图基线 0 像素差）。VR 里、拍缩略图时照这一份画；setLook 之前也是这一份。 */
export const ENGINE_PLAIN_LOOK: Look = Object.freeze({
  light: HEADLIGHT,
  shading: Object.freeze({ kind: "fixed_function", falloff: "two_sided", contrast: 0.34, shadow_tint: "#000000" }),
  surface: Object.freeze({ kind: "model", color: "#ffffff", back: null, metallic: 0, roughness: 0.6, coat: 0, coat_roughness: 0.05, specular: 1, layers: Object.freeze([]), show_textures: true, bevel: 0 }),
  environment: Object.freeze({ kind: "override", background: toHex(PALETTE.background), sky: null, ground: null, ambient_occlusion: null }),
  color: Object.freeze({ palette: null, levels: null, bits_per_channel: null, dither: "none", curve: 1 }),
  marks: Object.freeze({ face_selected: "#96bde5", face_active: "#679fda", face_hover: "#b9d3ee", edge_selected: "#2b6cb0", edge_active: "#7eaee0", point_selected: "#2b6cb0", point_active: "#7eaee0", warn: "#cc3333", keep: false, faces: "tint" }),
  line: Object.freeze({ edges: "silhouette_structure", edge_style: Object.freeze({ kind: "line_art", color: toHex(PALETTE.edge) }) }),
  pixel: Object.freeze({ mode: "fill", pixel_size: 1 }),
  screen: Object.freeze({ panel: Object.freeze({ kind: "none" }), cell: Object.freeze({ shape: "square", gap: 0 }), vignette: 0, bloom: null, ghost_seconds: 0, shell: null }),
}) as Look;

/** 「照文档」的环境还没有来处（根定义上还没有天空盒、光照）时照这个画。 */
const FALLBACK_ENVIRONMENT = { kind: "override", background: toHex(PALETTE.background), sky: null, ground: null, ambient_occlusion: null } as const;

export function compileLook(look: Look): CompiledLook {
  const gaps: string[] = [];
  const s = look.surface, sel = look.marks, line = look.line;

  // ---- 环境 ----
  let env: Extract<LookEnvironment, { kind: "override" }>;
  if (look.environment.kind === "document") { gaps.push("环境「照文档」：根定义上还没有天空盒和光照，照纸色背景、不带天和地面画"); env = FALLBACK_ENVIRONMENT; }
  else env = look.environment;
  let sky: Recipe["light"]["env"] = null;
  if (env.sky) {
    if (hasOwn(ENV_RECIPES, env.sky.recipe)) sky = { recipe: env.sky.recipe as EnvRecipeId, amount: env.sky.amount, exposure: env.sky.exposure, sunAz: env.sky.sun_azimuth_deg, sunEl: env.sky.sun_elevation_deg };
    else gaps.push(`环境的天：引擎里没有「${env.sky.recipe}」这种天，不画天`);
  }

  // ---- 表面 ----
  const colorize = s.kind === "model" ? "model" : s.kind === "part" ? "part" : "none";
  const layers: SurfaceLayer[] = [];
  for (const l of s.layers) {
    if (hasOwn(SURFACE_RECIPES, l.recipe)) layers.push({ recipe: l.recipe as SurfaceRecipeId, amount: l.amount, color: hex(l.color) });
    else gaps.push(`表面层：引擎里没有「${l.recipe}」这种表面层，不画它`);
  }

  // ---- 光源 ----
  // 太阳 = 天里写的方向（钉在世界里）。像素天只当背景画、不当光照，但它写着太阳在哪，光源点名太阳照样照它的方向。
  let key: Recipe["light"]["key"] = { followCamera: HEADLIGHT.follow_camera, az: HEADLIGHT.azimuth_deg, el: HEADLIGHT.elevation_deg };
  if (look.light.kind === "lamp") key = { followCamera: look.light.follow_camera, az: look.light.azimuth_deg, el: look.light.elevation_deg };
  else if (sky) key = { followCamera: false, az: sky.sunAz, el: sky.sunEl };
  else gaps.push("光源「天里的太阳」要环境里有天：照跟相机的平光照");

  // ---- 面的着色 ----
  let shade: Recipe["material"]["shade"], flat: Recipe["material"]["flat"] = null, rim: Recipe["material"]["rim"] = null, pbr: Recipe["material"]["pbr"] = null;
  const skyLights = sky !== null && !isPixelSky(sky.recipe);   // 像素天不当光照
  let sh: LookShading = look.shading;
  if (sh.kind === "standard" && !skyLights) { gaps.push(`面的着色「全量渲染」要环境里有${sky ? "当光照的天（像素天只当背景）" : "天"}：照固定管线光照画`); sh = ENGINE_PLAIN_LOOK.shading; }
  const flatOf = (contrast: number, tint: LookColor, ramp: number, bands: number, soft: number): FlatShade => ({ base: hex(s.color), shadowTint: hex(tint), contrast, ramp, steps: Math.max(1, Math.round(bands) - 1), soft, shadow: null });
  if (sh.kind === "shadeless") {
    shade = s.kind === "model" ? "none" : "flat";
    if (s.kind !== "model") flat = flatOf(0, "#ffffff", 1, 2, 0);
  } else if (sh.kind === "quantized") { shade = "flat"; flat = flatOf(sh.contrast, sh.shadow_tint, 0, sh.bands, sh.soft); }
  else if (sh.kind === "fixed_function") {
    if (sh.falloff === "half_lambert") { shade = "flat"; flat = flatOf(sh.contrast, sh.shadow_tint, 1, 2, 0); }
    else {
      shade = "camera";
      if (s.kind !== "model") gaps.push("表面：固定管线光照里正反两面一样亮的那一种现在只照模型的颜色画");
      if (sh.contrast !== 0.34 || sh.shadow_tint !== "#000000") gaps.push("面的着色：固定管线光照里正反两面一样亮的那一种，明暗强度固定是 0.34、影子是黑的");
    }
  } else if (sh.kind === "rim") {
    shade = "rim";
    if (s.kind !== "override") gaps.push("表面：轮廓光不借模型的颜色，照表面的底色画");
    rim = { face: hex(s.color), back: hex(s.back ?? s.color), shade: sh.shade, rim: sh.rim, rimPower: sh.rim_power, rimColor: hex(sh.rim_color), select: hex(sel.edge_selected) };
  } else {
    shade = "pbr";
    pbr = { base: hex(s.color), metal: s.metallic, rough: s.roughness, coat: s.coat, coatRough: s.coat_roughness, spec: s.specular, bevel: Math.max(0, Math.min(BEVEL_MAX, s.bevel)) };
    if (look.light.kind !== "sun") gaps.push("光源：全量渲染照天里的太阳打光，不看这一盏灯");
  }
  if (shade !== "pbr" && skyLights) gaps.push("环境的天：这种天现在只在全量渲染下画，背景照背景色画");
  if (shade !== "pbr" && layers.length) gaps.push("表面层：只在全量渲染下画");
  if (shade !== "pbr" && s.bevel > 0) gaps.push("表面的倒角：只在全量渲染下画");
  if (s.bevel > BEVEL_MAX) gaps.push(`表面的倒角：最大画到 ${BEVEL_MAX}`);
  // 画盖在这种表面自己的底色上，三种 kind 一条规矩（绘制工单第 49 刀）；轮廓光那条 shader 还没有接画
  const showTextures = s.show_textures && shade !== "rim";
  if (shade === "rim" && s.show_textures) gaps.push("显示贴图：轮廓光下还不画贴图");
  if (shade !== "rim" && s.back !== null) gaps.push("表面的背面色：只在轮廓光下画");

  // ---- 线 ----
  // 画哪些边 × 怎么画（绘制工单第 51、53 刀，2026-12-14）。矢量线（线稿 / 发光）：轮廓、轮廓 + 结构线、线框都画（线的着色器按 lineEdges 收）。
  // 像素描边：轮廓 = 画面上的深度跳变；结构线 = 线稿那一套边照几何画（render3 的 renderStructure）；线框画不出来（画面上看不出软边）、照轮廓 + 结构线画。
  const st = line.edge_style, drawn = line.edges !== "none";
  const lineEdges = line.edges === "none" ? "silhouette_structure" : line.edges;
  const glow = drawn && st.kind === "glow" ? { line: hex(st.color), core: st.core, widthPx: st.width_px, profile: st.profile, hidden: st.hidden } : null;
  const pixelOutline = drawn && st.kind === "pixel_outline" ? { side: st.side, color: hex(st.color), tint: st.follow_base, shade: st.shade, darkSide: st.dark_side, inner: st.inner, width: 1 as const, structure: line.edges !== "silhouette" } : null;
  /** 矢量线画不画：线稿、发光画；像素描边不画矢量线（结构线在描边那一遍里找）。 */
  const vectorLines = drawn && st.kind !== "pixel_outline";
  if (line.edges === "wireframe" && st.kind === "pixel_outline") gaps.push("线：像素描边画不出线框（画面上看不出软边），照轮廓 + 结构线画");

  // ---- 颜色 ----
  const c = look.color;
  let quantize: Recipe["post"]["quantize"] = null;
  const ordered = c.dither === "ordered_4x4";
  if (c.dither === "n64") gaps.push("颜色：N64 那种抖动还没有，照不抖动画");
  const bits = c.bits_per_channel !== null ? Math.max(1, Math.min(8, Math.round(c.bits_per_channel))) : null;
  if (c.palette) {
    const colors = c.palette.colors.map(hex);
    if (colors.length === 2) quantize = { levels: 2, dark: colors[0]!, light: colors[1]!, colors: null, dither: ordered, bits: null, curve: c.curve };
    else {
      if (colors.length > PALETTE_MAX) gaps.push(`颜色：色板只用前 ${PALETTE_MAX} 个颜色`);
      if (ordered) gaps.push("颜色：多于两色的色板不抖动");
      quantize = { levels: null, dark: colors[0]!, light: colors[colors.length - 1]!, colors: colors.slice(0, PALETTE_MAX), dither: false, bits: null, curve: c.curve };
    }
    if (c.levels !== null) gaps.push("颜色：有色板时不看「能显示几档」");
  } else if (c.levels !== null) quantize = { levels: Math.max(2, Math.round(c.levels)), dark: 0x000000, light: 0xffffff, colors: null, dither: ordered, bits: null, curve: c.curve };
  else if (ordered && bits === null) gaps.push("颜色：抖动要有色板、档数或者色深");
  if (!quantize && bits !== null && bits < 8) quantize = { levels: null, dark: 0x000000, light: 0xffffff, colors: null, dither: ordered, bits, curve: c.curve };
  /** 两色（色板两色，或者只有两档）：没有中间调可用——网格线画成最暗那一色的点线。 */
  const twoTone = quantize !== null && quantize.levels === 2;

  // ---- 像素、屏幕 ----
  const P = look.pixel, S = look.screen;
  let pixelate = 1, fixed: ScreenRecipe["fixed"] = null, ratio: ScreenRecipe["ratio"] = null;
  if (P.mode === "fill") pixelate = Math.max(1, P.pixel_size);
  else if (P.mode === "ratio") { pixelate = Math.max(1, P.pixel_size); ratio = { aspect: P.aspect > 0 ? P.aspect : 1 }; }
  else fixed = { width: Math.max(1, Math.round(P.width)), height: Math.max(1, Math.round(P.height)), aspect: P.pixel_aspect > 0 ? P.pixel_aspect : 1, fit: P.fit };
  const PANEL: Readonly<Record<Look["screen"]["panel"]["kind"], PanelMode>> = { none: 0, "crt_tv": 1, "crt_pc": 2, backlit: 3, "reflective_mono": 4, "reflective_color": 5, "crt_rgb": 6, "emissive_mono": 7 };
  const panel = PANEL[S.panel.kind], lcd = (panel >= 3 && panel <= 5) || panel === 7;
  if (panel !== 0 && P.mode !== "fixed" && P.pixel_size < 2) gaps.push("屏幕的面板：像素是原生的，面板的格子、扫描线看不出来（配固定屏或者像素 ×2 以上）");
  if (!lcd && (S.cell.shape !== "square" || S.cell.gap > 0)) gaps.push("屏幕的像素形状：只有液晶的面板画（CRT 的条纹归面板，没有面板时不画）");
  if (S.shell && S.shell.cutouts.length > MAX_CUTOUTS) gaps.push(`塑料壳：屏上盖着的只画前 ${MAX_CUTOUTS} 块`);
  const G = S.bloom;
  const bloom = G ? { amount: G.amount, radius: G.radius, cap: G.cap } : null;
  if (bloom && pixelOutline) gaps.push("线：有辉光时不画像素描边");
  if (bloom && quantize) { gaps.push("颜色：有辉光时不收档数、色深，也不抖动"); quantize = null; }
  // 影子照色板画（第 85 件）：分阶光照、色板有影子表。面自己过曲线、吸到色板、查表，后处理的量化只保底（不再过曲线）。几档灰的影子表 = 往暗走一档。
  const shadows = !quantize ? null : c.palette ? c.palette.shadows?.slice(0, PALETTE_MAX).map((i) => Math.min(i, PALETTE_MAX - 1)) ?? null : quantize.levels !== null ? Array.from({ length: quantize.levels }, (_, i) => Math.max(0, i - 1)) : null;
  if (flat && quantize && shadows && shadows.length <= PALETTE_MAX && sh.kind === "quantized") {
    if (sh.soft > 0 || (sh.contrast > 0 && sh.contrast < 1)) gaps.push("面的着色：影子照屏幕的色板画，是硬边，没有浓淡");
    flat = { ...flat, shadow: { palette: quantize, curve: quantize.curve, shadows } };
    quantize = { ...quantize, curve: 1 };
  }

  const recipe: Recipe = {
    colors: { paper: hex(env.background) },
    facesTint: sel.faces === "tint",
    material: { shade, edges: vectorLines ? "all" : "none", lineEdges, lineColor: line.edge_style.kind === "line_art" ? hex(line.edge_style.color) : PALETTE.edge, colorize, showTextures, flat, rim, glow, pbr, surface: layers },
    light: {
      key,
      ground: env.ground !== null ? { color: hex(env.ground) } : null, ao: env.ambient_occlusion ? { amount: env.ambient_occlusion.amount, radius: env.ambient_occlusion.radius, groundRadius: env.ambient_occlusion.ground_radius, soft: env.ambient_occlusion.soft } : null, env: sky,
      ...(twoTone && quantize ? { gridColor: quantize.dark, gridStipple: true } : glow ? { gridColor: scale(glow.line, 0.5) } : {}),
      ...(env.kind === "override" && env.grid ? { gridColor: hex(env.grid) } : {}),   // 画风写了网格颜色 = 用它（环境那一格，2026-12-15）
      ...(glow ? { axisColors: [glow.line, glow.line, glow.line] as const } : {}),
    },
    post: { pixelOutline, bloom, quantize },
    screen: {
      pixelate, fixed, ratio, panel, dot: (S.panel.kind === "reflective_mono" || S.panel.kind === "emissive_mono") && S.panel.dot ? hex(S.panel.dot) : null,
      reflTint: S.panel.kind === "reflective_color" || S.panel.kind === "backlit" ? hex(S.panel.tint) : 0xffffff, reflBlack: S.panel.kind === "reflective_color" ? S.panel.black : 0, lineDoubling: S.panel.kind === "crt_pc" && S.panel.line_doubling, backlit: S.panel.kind === "backlit" ? { saturation: S.panel.saturation, black: S.panel.black } : { saturation: 1, black: 0 }, vignette: Math.max(0, Math.min(1, S.vignette)), off: S.panel.kind === "reflective_mono" || S.panel.kind === "emissive_mono" ? hex(S.panel.off) : 0xffffff, on: S.panel.kind === "reflective_mono" || S.panel.kind === "emissive_mono" ? hex(S.panel.on) : 0x000000,
      gap: lcd && S.cell.shape !== "ring" ? Math.max(0, Math.min(0.5, S.cell.gap)) : 0, ring: lcd && S.cell.shape === "ring", binary: (S.panel.kind === "reflective_mono" || S.panel.kind === "emissive_mono") && look.color.levels === 2, charCell: lcd && S.cell.shape === "char" ? [Math.max(1, Math.round(S.cell.char_w)), Math.max(1, Math.round(S.cell.char_h))] : null,
      ghost: Math.max(0, S.ghost_seconds), shell: S.shell ? { frame: hex(S.shell.bezel), body: hex(S.shell.body), depth: Math.max(0, Math.min(1, S.shell.depth)), corner: Math.max(0, Math.min(0.5, S.shell.corner)), cutouts: S.shell.cutouts.slice(0, MAX_CUTOUTS).map((c) => ({ x: c.x, y: c.y, w: Math.max(0, c.w), h: Math.max(0, c.h), color: hex(c.color) })) } : null,
    },
  };
  return { recipe, gaps };
}

/** 屏上盖着的几块（刘海、挖孔、底部横条）最多画几块（着色器里的数组一样长）。 */
export const MAX_CUTOUTS = 4;

/** 这一份画风里引擎画不出来、会照最近的画的几样（每样一句话；空 = 都照着画）。和 setLook 之后的 lookGaps() 是同一份话；纯函数，画风那一层的面板照它说（画风工单第 3 刀，2026-12-10）。 */
export function lookGapsOf(look: Look): readonly string[] { return compileLook(look).gaps; }
