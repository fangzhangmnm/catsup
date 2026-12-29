// src/user-space/interaction/view-settings.ts —— 视图设置：右上角的 X 光钮、视图设置钮、视图设置那扇窗里每一项做什么、写到哪（display.viewSettings ↔ 工作台）。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 3 刀；user：「开worktree做，做好合」；范围 = 工单第 3 刀那一行，12-10 验收第 2 刀时改过）。
//
// 窗里三页（2026-12-16 把渲染页拆成画风、编辑视图；Claude Opus 5.5）：
//   · 编辑视图：编辑器专用的东西画不画、怎么画（叠加层、X 光、网格、主题色、像素化的三档），见 editViewPage。
//   · 画风：
//     ① 画风：一个选择器（2026-12-10 改，user「画风应该是下拉而不是占用一大堆panel空间」「按了出tabs，然后是一个文本框，如果你换了就会变成自定义」）：
//        钮面 = 现在的画风名，和哪一份都不一样 = 「自定义」；点开 = 带分页的菜单，大类一页（入口树 src/look/tree.ts，子分类是小标题），「我存的」一页（视图的 look_presets）。
//        点一片叶子 = 视图的 look（这个编辑器场景的那一份）换成只写这个画风模板的名字：模板填的几格都跟模板，程序改了模板跟着变（2026-12-14，user「如果你选了某个模板…是会跟着更新一起动的」）；
//        改过模板填的哪几格 = 钮面写「自定义」、说明里写照哪个模板改过哪几格，多一颗「都跟「它」」。点存的一份 = 换成它存的那一份（它自己可以是「模板 + 改过的几格」）。
//     （2026-12-15 起：环境、渲染、屏幕各一节（主题色 2026-12-16 起在编辑视图页），预设在各节标题行右边，链条 = 文件里写的 → 这一节的预设 → 画风点名的预设；见 lookPage。下面 ②⑤ 是之前的样子。）
//     ② 设备（2026-12-10 Fable；user「一个是整体的画风预设…还有一个是设备的预设，但它填一些东西之后，你还能 override…一编辑之后，它就变成自定义了」）：
//        设备一格（设备表 src/look/devices.ts）；它填的七块（像素、几档、面板、像素形状、辉光、残影、塑料壳）各一格，第一档「跟设备」、选别的 = 这一块写自己的值；
//        改过哪一块，设备那一格显示「自定义」，多一颗「都跟设备」。抖动一格（画风自己的）。几档在 src/look/choices.ts；值不是哪一档 = 多一档「文件里的值」灰着。
//     ③ 没照着画的：照 lookGaps()（引擎的规矩，src/minccino/recipe/compile.ts）一样一句；都照着画了 = 这一节不出现。
//     ④ 存成我的：名字一格 + 一颗钮；名字空着 = 「我的画风 N」。同名的 = 换成现在的值（说一句）。现在的就是我存的某一份 = 多一颗「删掉「它」」。
//     ⑤ 选中色：配置里住本机那一家的一格（配置组 display 的 selection_color），总接线照它整组换掉画风写明的那一套；画风标了 keep 的（1-bit、Tron）不换，这里写一句。
//   · 单位：单位制、栅格面、尺度参考摆出来、灰着（「还没接」）；吸附长度不放（工单第 3 刀）。
// X 光：视图里的一格（子模块 xray），按编辑器场景各记一份；开 = 派生数据「选中的标记」给画着的每份摆放打被挡住的边的标记（总接线递），渲染引擎不认识 X 光。
//   拾取没跟着透过去（老程序 X 光下能点中被挡住的边，新程序的工具底座还没接这一样）。
// 不做的（工单第 3 刀）：逐条轴展开来改、降档的口。窗开没开、开着哪一页只在这里记着（不进视图、不进文件）。
import { englishUI, uiText } from "../../controller/ui-language.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { cameraFollowsLook } from "./look-camera.ts";
import { EDITOR_CAMERA, ELEMENT_TIER, GIZMO_TIER, GRID_COPLANAR, LOOK, LOOK_PRESETS, PIXEL_PRESETS, QUANT_CURVE, SCREEN_FILL, SHOW_OVERLAYS, XRAY, type EditAidTier, type GridCoplanar } from "../workbench/keys.ts";
import { DISPLAY_GROUP, SELECTION_COLOR, SELECTION_COLOR_DEF } from "../workbench/config-groups.ts";
import { LOOK_TREE, lookLeaves, type LookEntry } from "../../look/tree.ts";
import { ENGINE_PLAIN_LOOK, type LookShading } from "../../look/render-engine.ts";
import type { LookPreset, PixelPreset } from "../../look/check.ts";
import { ENVIRONMENTS, ENVIRONMENT_CATEGORIES, environmentFill, environmentName, skyName } from "../../look/environments.ts";
import { RENDER_STRATEGIES, renderStrategyName } from "../../look/render-strategies.ts";
import { THEMES, themeName, themeOf } from "../../look/themes.ts";
import type { StoredPixel } from "../../look/stored.ts";
import { minimizeLook, LINE_ART_BEFORE_2_14, DEVICE_BLOCKS, deviceFill, resolveLook, fillTemplate, followDevice, followTemplate, lookGaps, lookTemplate, overriddenBlocks, overriddenSlots, lookFovYRecommendation, ownCamera, screenFovYRecommendation, type FilledLook, type StoredLook } from "../../look/stored.ts";
import { DEVICES, DEVICE_CATEGORIES, NO_DEVICE, deviceName } from "../../look/devices.ts";
import { PANEL_PALETTES } from "../../look/palettes.ts";
import { BLOCK_FIELDS, DITHER_CHOICES, FOV_PRESETS, OTHER_CHOICE, blockChoiceOf, describeBlock, describePixel, sameValue } from "../../look/choices.ts";
import type { OptionDef, OptionValue } from "../../controller/tool-options.ts";
import {
  VIEW_SETTINGS_FOLD, VIEW_SETTINGS_GROUP, VIEW_SETTINGS_PAGES, VIEW_SETTINGS_PAGE_KEY, VIEW_SETTINGS_WINDOW, VIEW_XRAY,
  type InteractionActionItem, type InteractionPickerNode, type ViewSettingsDisplay, type InteractionSection,
} from "./ui-interface.ts";

const LEAF = "look.leaf:", PRESET = "look.preset:", DELETE_PRESET = "look.deletePreset:", SAVE_PRESET = "look.savePreset";
const NOT_YET = uiText("还没接", "Unavailable");
const PALETTE_KEY = "panelPalette", PANEL_COLOR_KEY = "panelColor:", PALETTE_CUSTOM = "custom";
/** 反射屏的几格颜色（配色）：单色液晶三格、彩色反射屏一格。 */
const PANEL_COLOR_FIELDS = { reflective_mono: [["off", "玻璃"], ["dot", "没亮的点"], ["on", "亮的点"]], emissive_mono: [["off", "黑玻璃"], ["dot", "没亮的点"], ["on", "亮的点"]], reflective_color: [["tint", "偏色"]], backlit: [["tint", "偏色"]] } as const;
const CHAR_COLS_KEY = "charCols", CHAR_ROWS_KEY = "charRows";
/** 分辨率自己填、存成我的（2026-12-15，user「分辨率应该也能自己设置和保存预设（参考画风预设保存的格式）」「分辨率和aspect也是一起的」）：宽、高、像素的高宽比三格一起是一份分辨率。 */
const PIXEL_W_KEY = "pixelW", PIXEL_H_KEY = "pixelH", PIXEL_ASPECT_KEY = "pixelAspect", PIXEL_SIZE_KEY = "pixelSize", PIXEL_NAME_KEY = "pixelName";
/** 两份分辨率一样（固定屏比宽、高、像素的高宽比，不比 pixel_size；铺满比像素大小；只定比例比比例）。 */
const samePixel = (a: StoredPixel, b: StoredPixel): boolean => a.mode === "fixed" ? b.mode === "fixed" && a.width === b.width && a.height === b.height && (a.pixel_aspect ?? 1) === (b.pixel_aspect ?? 1)
  : a.mode === "fill" ? b.mode === "fill" && (a.pixel_size ?? 1) === (b.pixel_size ?? 1) : b.mode === "ratio" && a.aspect === b.aspect;
const PIXEL_MINE = "pixel.mine:", PIXEL_CUSTOM = "pixel.custom", PIXEL_SAVE = "pixel.save", PIXEL_DELETE = "pixel.delete:";   // 字符屏：一行几个字、几行（写进像素那一块：点数 = 字数 × (字宽 + 1) − 1）
const SHOW_OVERLAYS_KEY = "overlays", SHOW_OVERLAYS_DEF: OptionDef = { kind: "bool", label: uiText("叠加层", "Overlays"), def: true, scope: "doc" };   // Overlays：编辑线、选中的标记、把手、网格、坐标轴一起开关（和画风正交；名字照 Blender）
const XRAY_KEY = "xray", XRAY_DEF: OptionDef = { kind: "bool", label: uiText("X 光", "X-ray"), def: false, scope: "doc" };   // 和右上角那颗、Alt+Z 是同一格
// 编辑辅助照哪一档画、网格贴着面时谁在前（接口工单第 9 刀，2026-12-16）
const TIER_KEYS = { gizmoTier: { key: GIZMO_TIER, label: uiText("把手", "Pivot"), group: "gizmo" }, elementTier: { key: ELEMENT_TIER, label: uiText("点线面", "Geometry"), group: "element" } } as const;
const TIER_NAMES: Readonly<Record<Exclude<EditAidTier, "auto">, readonly [string, string]>> = {
  unpixelated: [uiText("不像素化", "Native"), "照窗口的分辨率画在模拟屏幕上面"], pixelated: [uiText("像素化", "Pixelated"), "画成画面的像素，颜色不受屏幕的色板限制"], pixelated_quantized: [uiText("像素化并量化", "Pixelated and quantized"), "和模型一起画，颜色也收进屏幕的色板"] };
const GRID_COPLANAR_KEY = "gridCoplanar", GRID_COPLANAR_NAMES: Readonly<Record<GridCoplanar, string>> = { faces: uiText("面在前", "Faces first"), grid: uiText("网格在前", "Grid first") };
const SCREEN_FILL_KEY = "screenFill", SCREEN_FILL_DEF: OptionDef = { kind: "bool", label: uiText("全屏", "Full screen"), def: false, scope: "doc" };
const DEVICE_PICK = "device.pick:";
const NOT_MINE = "现在这一份不是自己存的";
/** 像素描边的结构线角度（绘制工单第 53 刀；user 12-14「看法画风里面可以调」）：只在怎么画 = 像素描边、画哪些边带结构线时露出来。 */
const LINE_COLOR_KEY = "lineColor";
const CURVE_KEY = "quantCurve";
/** 色阶量化曲线的几档（伽马；二值屏的等效阈值 = 0.5^(1/g)，写在说明里；user 12-14「这一格的说明里直接写出等效的阈值 同意」）。 */
const CURVE_STEPS = [0.4, 0.55, 0.7, 0.85, 1, 1.2, 1.5, 2] as const;
const curveLabel = (g: number): string => g === 1 ? "1（不动）" : `${g}（${g < 1 ? "提亮暗部" : "压暗"}）`;
const curveHint = (g: number): string => `二值屏的阈值 ≈ ${Math.pow(0.5, 1 / g).toFixed(2)}（亮度低于它的点亮成墨）`;
const NAME_KEY = "presetName", SHOW_TEXTURES_KEY = "showTextures", DEVICE_KEY = "device", DITHER_KEY = "dither", BLOCK_KEY = "block:", AXIS_KEY = "axis:", MINE_TAB = "mine";
/** 前一半能单独换的几条轴（2026-12-10；user：「轴永远都可以编辑」）：每条一格，几档 = 入口树里出现过的值（面的着色 = 渲染策略的表里的），一个值一档，标签写「是什么（哪几个画风用它）」。 */
type AxisId = "light" | "shading" | "surface" | "environment" | "edges" | "edge_style";   // 色板 2026-12-15 搬到屏幕（屏幕填的一块，BLOCK_FIELDS）
const AXES: readonly { readonly id: AxisId; readonly label: string }[] = [
  { id: "light", label: uiText("光源", "Light") }, { id: "shading", label: uiText("面的着色", "Shading") }, { id: "surface", label: uiText("表面", "Surface") }, { id: "environment", label: uiText("环境", "Environment") }, { id: "edges", label: uiText("画哪些边", "Edges") }, { id: "edge_style", label: uiText("怎么画线", "Line style") },
];
/** 表面「显示贴图」是表面那条轴上的一个开关，自己一格（绘制工单第 34 刀）：表面那一格的几档不比它、换表面那一档时它不跟着变。 */
const showTexturesOf = (l: FilledLook): boolean => l.surface.show_textures ?? true;
const surfaceWithout = (s: FilledLook["surface"]): FilledLook["surface"] => { const { show_textures: _, ...rest } = s; return rest; };
/** 线的两格（画哪些边、怎么画；绘制工单第 51 刀）各是一条轴，写的时候只换线里那一格。 */
const axisValue = (l: FilledLook, a: AxisId): unknown => (a === "surface" ? surfaceWithout(l.surface) : a === "edges" || a === "edge_style" ? l.line[a] : l[a]);
/** 改一条轴：写进存的那一份（s），这一格从此不跟模板；同一格里没改的部分从填满的那一份（f）抄。 */
const withAxis = (s: StoredLook, f: FilledLook, a: AxisId, v: unknown): StoredLook => (a === "surface" ? { ...s, surface: { ...(v as FilledLook["surface"]), show_textures: showTexturesOf(f) } }
  : a === "edges" || a === "edge_style" ? { ...s, line: { ...f.line, [a]: v } } as StoredLook : { ...s, [a]: v } as StoredLook);
/** 画风模板填的几格给人看的名字。 */
const SLOT_LABEL: Readonly<Record<string, string>> = { light: uiText("光源", "Light"), surface: uiText("表面", "Surface"), environment: uiText("环境", "Environment"), shading: uiText("面的着色", "Shading"), line: uiText("线", "Lines"), marks: "选中的那一套", color: uiText("抖动", "Dithering"), device: uiText("模拟屏幕", "Screen"), environment_preset: uiText("环境预设", "Environment preset"), render_strategy: uiText("渲染策略", "Shading"), theme_preset: uiText("主题色", "Theme"), camera: uiText("推荐的视场角", "Field of view"), panel_palette: uiText("配色", "Palette"),
  ...Object.fromEntries(BLOCK_FIELDS.map((f) => [f.block, f.label])) };
/** 摄像机那一节（2026-12-16）：标题行的预设、推荐的视场角那一格（界面上是度，画风里存弧度）。 */
const FOV_KEY = "fovY", FOV_PICK = "fov.pick:", FOV_FOLLOW = "fov.follow";
const toRad = (d: number): number => (d * Math.PI) / 180, toDeg = (r: number): number => Math.round((r * 180000) / Math.PI) / 1000;
const RESET_TEMPLATE = "look.followTemplate";
const SHOW_TEXTURES_DEF: OptionDef = { kind: "bool", label: uiText("显示贴图", "Show textures"), def: true, scope: "doc" };
/** 画哪些边的四档（美术的说法；user 12-14 pinned）。 */
const EDGES_SAID: Readonly<Record<FilledLook["line"]["edges"], string>> = { none: "不画", silhouette: "轮廓", silhouette_structure: "轮廓 + 结构线", wireframe: uiText("线框", "Wireframe") };
/** 面的着色的说法（四档的叫法 = 用语规范 G25、G26；固定管线光照后面写是哪一种平滑明暗）。 */
function shadingSaid(v: LookShading): string {
  switch (v.kind) {
    case "shadeless": return "无明暗";
    case "quantized": return `分阶光照 ${v.bands} 阶`;
    case "fixed_function": return v.falloff === "two_sided" ? "固定管线光照 · 两面一样亮" : `固定管线光照 · 强度 ${v.contrast}、影子 ${v.shadow_tint}`;
    case "standard": return "全量渲染";
    case "rim": return "轮廓光";
  }
}
/** 一条轴上一个值的说法（只说是哪一种；同一种的几个值靠后面的画风名分开）。 */
function axisSaid(a: AxisId, v: unknown): string {
  const x = v as Record<string, unknown> | null;
  switch (a) {
    case "light": return x!.kind === "sun" ? "天里的太阳" : x!.follow_camera !== true ? `钉在世界里的灯 ${String(x!.azimuth_deg)}° / ${String(x!.elevation_deg)}°`
      : sameValue(v, ENGINE_PLAIN_LOOK.light) ? "跟相机的灯" : `跟相机的灯 ${String(x!.azimuth_deg)}° / ${String(x!.elevation_deg)}°`;
    case "shading": return shadingSaid(v as LookShading);
    case "surface": { const k = x!.kind; return k === "model" ? "照模型" : k === "part" ? "一件一色" : "覆盖成一种材质"; }
    case "environment": {   // 叫具体的名字（user 12-15「环境为什么都叫覆盖。而是应该叫具体的名字，比如像素云海之类的」）：和哪个环境预设一样 = 它的名字；不然有天 = 天的名字，没天 = 纯色
      if (x!.kind === "document") return "照文档";
      const k = JSON.stringify(v), e = ENVIRONMENTS.find((p) => JSON.stringify(p.fill.environment) === k);
      if (e) return e.name;
      const sky = x!.sky as { recipe: string } | null;
      return sky ? skyName(sky.recipe) : `纯色 ${String(x!.background)}`;
    }
    case "edges": return EDGES_SAID[v as FilledLook["line"]["edges"]];
    case "edge_style": { const k = (v as FilledLook["line"]["edge_style"]).kind; return k === "line_art" ? "线稿" : k === "pixel_outline" ? "像素描边" : "发光"; }
  }
}
/** 一条轴的几档：入口树里每片叶子的值，一样的并成一档。 */
function axisChoices(a: AxisId): readonly { readonly id: string; readonly label: string; readonly value: unknown }[] {
  if (a === "edges") return (Object.keys(EDGES_SAID) as FilledLook["line"]["edges"][]).map((e) => ({ id: e, value: e, label: EDGES_SAID[e] }));   // 四档固定（user 12-14 pinned），不从画风预设里收
  const seen = new Map<string, { value: unknown; names: string[] }>();
  const add = (v: unknown, name: string): void => { const k = JSON.stringify(v), e = seen.get(k); if (e) e.names.push(name); else seen.set(k, { value: v, names: [name] }); };
  if (a === "shading") for (const r of RENDER_STRATEGIES) add(r.fill.shading, r.name);   // 面的着色从渲染策略的表里收（没有画风点名的几个也选得到），括号里是渲染策略的名字
  else for (const leaf of lookLeaves()) add(axisValue(fillTemplate(leaf.look).filled, a), leaf.name);
  return [...seen.values()].map((e, i) => ({ id: `v${i}`, value: e.value, label: `${axisSaid(a, e.value)}（${e.names.slice(0, 2).join("、")}${e.names.length > 2 ? " 等" : ""}）` }));
}
/** 设备填的一块那一格下拉里的第一档：不写自己的值、跟设备。 */
const FOLLOW = "follow";
const RESET_DEVICE = "look.followDevice";
/** 每一节标题行上预设下拉里的几项（2026-12-15）。 */
const ENV_PICK = "env.pick:", ENV_FOLLOW = "env.follow", RESET_ENV = "env.reset", THEME_PICK = "theme.pick:", THEME_FOLLOW = "theme.follow", RESET_THEME = "theme.reset",
  RENDER_PICK = "render.pick:", RENDER_FOLLOW = "render.follow", RESET_RENDER = "render.reset";
/** 模板的名字（「无」那一台叫「不用模板」）。 */
// Only built-in display names pass through this table. Saved presets keep their names.
const STYLE_NAMES: Readonly<Record<string, string>> = {
  "写实": "Realistic", "写实白模": "Clay", "线稿": "Line art", "像素": "Pixel art", "像素描边": "Pixel outlines",
  "1-bit 线稿": "1-bit line art", "1-bit 线稿 · 抖动": "1-bit dither", "游戏机和掌机": "Consoles", "俄罗斯方块机": "Brick game",
  "老电视游戏机": "TV console", "电脑": "Computers", "幻想主机": "Fantasy consoles", "液晶模块和小屏": "Small displays",
  "卡西欧": "Casio", "OLED 小屏": "OLED", "文曲星彩屏": "Color dictionary", "纸": "Paper", "剪纸 · 色纸": "Cut paper",
  "金属": "Metal", "铸铜": "Bronze", "铸铁": "Cast iron", "钢铁雕塑": "Steel sculpture", "纸（线稿）": "Paper",
};
const styleName = (name: string): string => englishUI ? STYLE_NAMES[name] ?? name : name;
const templateName = (id: string): string => (id === "none" ? uiText("不模拟", "Native") : deviceName(id));
/** 画风选择器的钮面：现在的画风不是哪一份现成的。 */
const CUSTOM = uiText("自定义", "Custom");
/** 存成我的时名字空着用的名字：「我的画风」+ 一个还没用过的数。 */
const DEFAULT_NAME = "我的画风";

export interface ViewSettingsDeps {
  readonly wb: Workbench;
  readonly scene: Guid;
  /** 提示行说一句。 */
  readonly say: (text: string) => void;
  /** 编辑辅助的「自动」在现在的画风里是哪一档（kernel.ts 的 autoTier）。 */
  readonly autoTier?: () => { readonly gizmo: Exclude<EditAidTier, "auto">; readonly element: Exclude<EditAidTier, "auto"> } | null;
}
export interface ViewSettings {
  display(): ViewSettingsDisplay;
  /** 这一项归这里 = 做了、交回 true；不归这里 = false。 */
  act(id: string): boolean;
  /** 这一格归这里 = 写了、交回 true；不归这里 = false。 */
  set(group: string, key: string, value: OptionValue): boolean;
}

export function openViewSettings(d: ViewSettingsDeps): ViewSettings {
  const { wb, scene, say } = d;
  let open = false, page = VIEW_SETTINGS_PAGES[0]!.id, presetName = "", pixelName = "";
  /** 展开着的几节（只在这扇窗里记着，不进视图、不进文件；开窗时都折着）。 */
  const unfolded = new Set<string>();
  const look = (): StoredLook => wb.view.get(LOOK, scene);
  /** 写画风只经这里：画风模板、环境预设填的几格只留改了的参数（屏幕和画风工单第 50 件）；相机的视场角换成画风推荐的（look-camera.ts）。 */
  const setLook = (v: StoredLook): void => { wb.view.set(LOOK, minimizeLook(v), scene); cameraFollowsLook(wb, scene); };
  /** 去掉画风自己推荐的视场角（= 重新照屏幕推荐的）。 */
  const withoutCamera = (s: StoredLook): StoredLook => { const { camera: _, ...rest } = s; return rest; };
  /** 换一台模拟屏幕：它填的几块、视场角都重新跟它。 */
  const switchDevice = (id: string): void => { setLook({ ...withoutCamera(followDevice(look())), device: id }); say(`模拟屏幕：${templateName(id)}`); };
  /** 填上画风模板之后的那一份（读用；写照旧写 look()）。 */
  const filled = (): FilledLook => fillTemplate(look()).filled;
  const presets = (): readonly LookPreset[] => wb.view.get(LOOK_PRESETS);
  const leaves = new Map<string, Extract<LookEntry, { kind: "leaf" }>>();
  const walk = (es: readonly LookEntry[]): void => { for (const e of es) if (e.kind === "leaf") leaves.set(e.id, e); else walk(e.children); };
  walk(LOOK_TREE);

  const useLook = (l: StoredLook, name: string): void => { setLook(l); say((englishUI ? `Style: ${name}` : `画风：${name}`)); };
  const freeName = (): string => { const taken = new Set(presets().map((p) => p.name)); let n = 1; while (taken.has(`${DEFAULT_NAME} ${n}`)) n++; return `${DEFAULT_NAME} ${n}`; };

  function savePreset(): void {
    const name = presetName.trim() || freeName(), list = presets(), i = list.findIndex((p) => p.name === name), now = look();
    if (i >= 0) { wb.view.set(LOOK_PRESETS, list.map((p, j) => (j === i ? { name, look: now } : p))); say(`「${name}」换成了现在的画风`); }
    else { wb.view.set(LOOK_PRESETS, [...list, { name, look: now }]); say(`存成了「${name}」`); }
    presetName = "";
  }
  const pixelPresets = (): readonly PixelPreset[] => wb.view.get(PIXEL_PRESETS);
  /** 现在用着的分辨率，存的样子（固定屏的 pixel_size 不存：一个画面像素看上去多大跟着屏幕）。 */
  const pixelNow = (): StoredPixel => { const p = resolveLook(look()).look.pixel; return p.mode === "fixed" ? { mode: "fixed", width: p.width, height: p.height, pixel_aspect: p.pixel_aspect } : p.mode === "ratio" ? { mode: "ratio", aspect: p.aspect } : { mode: "fill", pixel_size: p.pixel_size }; };
  const freePixelName = (): string => { const base = describePixel(pixelNow()), taken = new Set(pixelPresets().map((p) => p.name)); if (!taken.has(base)) return base; let n = 2; while (taken.has(`${base} ${n}`)) n++; return `${base} ${n}`; };
  /** 现在的分辨率是「我存的」第几份（宽、高、高宽比 / 像素大小都一样；-1 = 不是）。 */
  const pixelMineNow = (): number => { const k = pixelNow(); return pixelPresets().findIndex((p) => samePixel(p.pixel, k)); };
  function savePixel(): void {
    const name = pixelName.trim() || freePixelName(), list = pixelPresets(), i = list.findIndex((p) => p.name === name), now = pixelNow();
    if (i >= 0) { wb.view.set(PIXEL_PRESETS, list.map((p, j) => (j === i ? { name, pixel: now } : p))); say(`「${name}」换成了现在的分辨率`); }
    else { wb.view.set(PIXEL_PRESETS, [...list, { name, pixel: now }]); say(`存成了分辨率「${name}」`); }
    pixelName = "";
  }
  function deletePixel(i: number): void {
    const list = pixelPresets(), p = list[i];
    if (!p) return;
    wb.view.set(PIXEL_PRESETS, list.filter((_, j) => j !== i));
    say(`删掉了分辨率「${p.name}」`);
  }
  function deletePreset(i: number): void {
    const list = presets(), p = list[i];
    if (!p) return;
    wb.view.set(LOOK_PRESETS, list.filter((_, j) => j !== i));
    say(`删掉了「${p.name}」`);
  }

  // ---------- 画风页、编辑视图页 ----------
  /** 画风的选择器：大类一页（页里的子分类是小标题，子子分类接在后面写成「像素 · …」），「我存的」一页。 */
  function lookPicker(now: StoredLook): InteractionSection {
    let current: { id: string; name: string } | null = null;
    const over = overriddenSlots(now), template = now.preset !== undefined ? lookTemplate(now.preset) : null;
    const nodeOf = (e: LookEntry): InteractionPickerNode => {
      if (e.kind === "group") return { id: `look.group.${e.id}`, label: styleName(e.name), children: e.children.map(nodeOf) };
      const on = now.preset === e.id && !over.length;   // 跟着这个模板、一格都没改
      if (on && !current) current = { id: `${LEAF}${e.id}`, name: styleName(e.name) };
      return { id: `${LEAF}${e.id}`, label: styleName(e.name), hint: e.note };
    };
    const tree: InteractionPickerNode[] = LOOK_TREE.map(nodeOf);
    const mine = presets().map((p, i) => ({ p, i })).sort((a, b) => a.p.name.localeCompare(b.p.name, "zh"));
    tree.push({ id: `look.group.${MINE_TAB}`, label: uiText("我存的", "My presets"), children: mine.length
      ? mine.map(({ p, i }) => { if (!current && sameValue(p.look, now)) current = { id: `${PRESET}${i}`, name: p.name }; return { id: `${PRESET}${i}`, label: p.name }; })
      : [{ id: "look.mine.none", label: uiText("还没有", "No saved presets"), disabled: "面板上「存成我的」存一份" }] });
    const cur = current as { id: string; name: string } | null;
    const customHint = template && over.length ? `照「${template.name}」，改过：${over.map((k) => SLOT_LABEL[k]).join("、")}；没改的几格跟着模板`
      : now.preset !== undefined ? `画风模板「${now.preset}」这个程序不认识` : "这一份不跟哪个画风模板（这之前存的文件、或者改过之后存的）：每一格都是文件里写的值";
    return { id: "look", title: null, fields: [], note: null, picker: {
      label: uiText("画风", "Style"), key: "look", stayOpen: true, value: cur?.name ?? CUSTOM, current: cur?.id ?? null, tree,
      hint: cur ? (englishUI ? `Style: ${cur.name}` : `画风：${cur.name}`) : customHint,
      // 一直在、没改过就灰着（2026-12-16，user：「让钮不要挪，弹层就不用动 对」）；以前改过了才在下面多出一行，把下面几节的钮往下推、被开着的弹层盖住
      reset: { id: RESET_TEMPLATE, label: uiText("都跟它", "Reset to preset"), hint: template ? `都跟「${template.name}」：改过的几格（含环境、屏幕下面改过的，和编辑视图页的主题色）都去掉自己的值，整份重新跟这个画风模板` : "",
        ...(!template ? { disabled: "这一份不跟哪个画风模板" } : !over.length ? { disabled: `没有改过的，已经都跟着「${template.name}」` } : {}) },
    }, items: [] };
  }
  /** 这一刻用不上的一格：照常占一行、灰着、写「—」（2026-12-16；家族根 CLAUDE.md「快毕业的界面位置要稳」：选了别的不多一行、不少一行）。 */
  const offField = (key: string, label: string, why: string): InteractionSection["fields"][number] => ({ group: VIEW_SETTINGS_GROUP, key: `off:${key}`, def: { kind: "text", label }, value: "—", disabled: why });
  /** 一格下拉：几档照表；现在的值不是哪一档 = 多一档灰着的「文件里的值」，值就是它。 */
  const choiceDef = (label: string, values: readonly { id: string; label: string; hint?: string; group?: string; disabled?: string }[], current: string): OptionDef => ({
    kind: "enum", label, def: values[0]!.id, scope: "doc",
    values: [...values.map((v) => ({ id: v.id, label: v.label, ...(v.hint ? { hint: v.hint } : {}), ...(v.group ? { group: v.group } : {}), ...(v.disabled ? { disabled: v.disabled } : {}) })),
      ...(current === OTHER_CHOICE ? [{ id: OTHER_CHOICE, label: "文件里的值", disabled: "文件里的值不是这几档之一" }] : [])],
  });
  // ---------- 每一节标题行右边的预设（2026-12-15，屏幕和画风工单第 74 件）----------
  // user 12-15：「环境有环境的预设，以后渲染有渲染的预设，屏幕的预设是不是也应该进抽屉」「最好是展开前，就是比如环境右边是一个下拉，自定义，或者预设」；
  // 链条（user「同意」）：文件里写的 → 这一节的预设 → 画风点名用哪个预设；画风不越过子预设直接填子树里的格。
  // 一节的下拉 = 跟画风的那一档 + 这一节的几个预设 + 「都跟『它』」（一直在、没改过就灰着；2026-12-16 之前改过了才在最上面多出两行，选了不关的时候选一项、列表就在手底下跳两行；「自定义」钮面上已经写着，不再排一行）。选一个 = 这一节的格都去掉自己的值、写上预设的名字。
  const headerPicker = (key: string, value: string, current: string | null, tree: InteractionPickerNode[], hint: string): NonNullable<InteractionSection["picker"]> => ({ label: "", key, value, current, tree, hint, stayOpen: true });
  const resetNode = (id: string, label: string, hint: string, over: readonly string[], why: string): InteractionPickerNode => ({ id, label, ...(over.length ? { hint: `${why}；${hint}` } : { disabled: "没有改过的" }) });
  const templateOf = (s: StoredLook) => (s.preset !== undefined ? lookTemplate(s.preset) : null);
  const ownCells = (s: StoredLook, keys: readonly string[]): string[] => keys.filter((k) => (s as unknown as Record<string, unknown>)[k] !== undefined);
  /** 屏幕：模拟屏幕（设备表）。换一台 = 它填的九块都重新跟它。 */
  function screenPicker(stored: StoredLook): NonNullable<InteractionSection["picker"]> {
    const now = fillTemplate(stored).filled, over: string[] = [...overriddenBlocks(stored), ...(stored.panel_palette !== undefined ? ["panel_palette"] : [])], known = DEVICES.some((d) => d.id === now.device);
    const devNode = (d: (typeof DEVICES)[number]): InteractionPickerNode => ({ id: `${DEVICE_PICK}${d.id}`, label: templateName(d.id), hint: d.note });
    const top: InteractionPickerNode[] = DEVICES.filter((d) => !d.category).map(devNode);   // 第一页 = 不模拟、都跟…（不是某一台屏的几行）
    const tree: InteractionPickerNode[] = [{ id: "device.group.none", label: templateName("none"), children: top },
      ...DEVICE_CATEGORIES.map((c) => ({ id: `device.group.${c.id}`, label: c.name, short: c.short, children: DEVICES.filter((d) => d.category === c.id).map(devNode) }))];
    const name = known ? templateName(now.device) : now.device;
    const why = `照「${name}」，改过：${over.map((b) => SLOT_LABEL[b] ?? b).join("、")}`;
    top.push(resetNode(RESET_DEVICE, `都跟「${name}」`, "改过的几块都去掉自己的值，重新跟这块模拟屏幕", over, why));
    return headerPicker("device", over.length ? CUSTOM : name, known && !over.length ? `${DEVICE_PICK}${now.device}` : null, tree,
      over.length ? why : known ? DEVICES.find((d) => d.id === now.device)!.note : "这个程序不认识的模拟屏幕（跟屏幕的几块照「不模拟」画）");
  }
  /** 环境：环境预设。管光源、环境两格（另外推荐一套选中色，归主题色那一节）。 */
  const ENV_CELLS = ["light", "environment"] as const;
  function envPicker(stored: StoredLook): NonNullable<InteractionSection["picker"]> {
    const t = templateOf(stored), byTemplate = t?.look.environment_preset, own = stored.environment_preset, over = ownCells(stored, ENV_CELLS), use = own ?? byTemplate;
    const follow: InteractionPickerNode = { id: ENV_FOLLOW, label: byTemplate !== undefined ? englishUI ? `Style (${styleName(environmentName(byTemplate))})` : `跟画风（${environmentName(byTemplate)}）` : "跟画风（不用环境预设）", hint: "不写自己的：照画风点名的，画风改了跟着变" };
    // 顶上一排页签（2026-12-16，user「环境能也用这种tab吗」）：第一页「跟画风」放不是预设的几行（跟画风、都跟…、不认识的），后面一类一页。
    const top: InteractionPickerNode[] = [follow,
      ...(own !== undefined && !ENVIRONMENTS.some((e) => e.id === own) ? [{ id: `${ENV_PICK}${own}`, label: own, disabled: "这个程序不认识的环境预设" }] : [])];
    const name = use !== undefined ? environmentName(use) : "不用环境预设", why = `照「${name}」，改过：${over.map((k) => SLOT_LABEL[k]).join("、")}`;
    top.splice(1, 0, resetNode(RESET_ENV, `都跟「${name}」`, "光源、环境去掉自己的值，重新跟环境预设", over, why));
    const tree: InteractionPickerNode[] = [{ id: "env.group.follow", label: "跟画风", children: top },
      ...ENVIRONMENT_CATEGORIES.map((c) => ({ id: `env.group.${c.id}`, label: c.name, children: ENVIRONMENTS.filter((e) => e.category === c.id).map((e) => ({ id: `${ENV_PICK}${e.id}`, label: styleName(e.name), hint: e.note })) }))];
    return headerPicker("environment_preset", over.length ? CUSTOM : name, over.length ? null : own !== undefined ? `${ENV_PICK}${own}` : ENV_FOLLOW, tree, over.length ? why : name);
  }
  /** 渲染：渲染策略（src/look/render-strategies.ts；2026-12-16，第 82 件）。管面的着色、线两格。这一节里的表面、显示贴图还由画风自己填（第 88 件搬走），改了它们是画风那一格变「自定义」。 */
  const RENDER_CELLS = ["shading", "line"] as const;
  function renderPicker(stored: StoredLook): NonNullable<InteractionSection["picker"]> {
    const t = templateOf(stored), byTemplate = t?.look.render_strategy, own = stored.render_strategy, over = ownCells(stored, RENDER_CELLS), use = own ?? byTemplate;
    const follow: InteractionPickerNode = { id: RENDER_FOLLOW, label: byTemplate !== undefined ? englishUI ? `Style (${styleName(renderStrategyName(byTemplate))})` : `跟画风（${renderStrategyName(byTemplate)}）` : "跟画风（不用渲染策略）", hint: "不写自己的：照画风点名的，画风改了跟着变" };
    const tree: InteractionPickerNode[] = [follow, ...RENDER_STRATEGIES.map((r) => ({ id: `${RENDER_PICK}${r.id}`, label: r.name, hint: r.note })),
      ...(own !== undefined && !RENDER_STRATEGIES.some((r) => r.id === own) ? [{ id: `${RENDER_PICK}${own}`, label: own, disabled: "这个程序不认识的渲染策略" }] : [])];
    const name = use !== undefined ? renderStrategyName(use) : "不用渲染策略", why = `照「${name}」，改过：${over.map((k) => SLOT_LABEL[k]).join("、")}`;
    tree.splice(1, 0, resetNode(RESET_RENDER, `都跟「${name}」`, "面的着色、线去掉自己的值，重新跟渲染策略", over, why));
    return headerPicker("render_strategy", over.length ? CUSTOM : name, over.length ? null : own !== undefined ? `${RENDER_PICK}${own}` : RENDER_FOLLOW, tree, over.length ? why : name);
  }
  /** 摄像机：推荐的视场角的几档预设。第一档 = 跟屏幕推荐的；选别的、自己填 = 写进画风（画风那一格变「自定义」），存成我的时一起存。 */
  function cameraPicker(stored: StoredLook): NonNullable<InteractionSection["picker"]> {
    const own = ownCamera(stored), cur = own ? FOV_PRESETS.find((p) => p.deg === toDeg(own.fov_y_recommendation)) : undefined, now = fillTemplate(stored).filled;
    const follow = englishUI ? `Screen (${templateName(now.device)}, ${toDeg(screenFovYRecommendation(stored))}°)` : `跟屏幕（${templateName(now.device)} ${toDeg(screenFovYRecommendation(stored))}°）`;
    return headerPicker("camera", !own ? follow : cur ? `${cur.name} ${cur.deg}°` : CUSTOM, !own ? FOV_FOLLOW : cur ? `${FOV_PICK}${cur.id}` : null,
      [{ id: FOV_FOLLOW, label: follow, hint: "不写自己的：照模拟屏幕推荐的，换了屏幕跟着换" }, ...FOV_PRESETS.map((p) => ({ id: `${FOV_PICK}${p.id}`, label: `${p.name} ${p.deg}°`, hint: p.note }))],
      "画风推荐的视场角；在这里改了，相机换过去");
  }
  function cameraFields(stored: StoredLook): InteractionSection["fields"] {
    const v = toDeg(lookFovYRecommendation(stored));
    return [{ group: VIEW_SETTINGS_GROUP, key: FOV_KEY, def: { kind: "number", label: uiText("推荐的视场角", "Field of view"), def: toDeg(screenFovYRecommendation(stored)), min: 5, max: 120, step: 1, unit: "°", scope: "doc", control: { name: "slider" } } as OptionDef, value: v,
      ...(wb.view.get(EDITOR_CAMERA, scene).projection === "ortho" ? { disabled: "现在是正交视图，视场角不起作用；切回透视再调" } : {}) }];
  }
  /** 主题色：主题色预设（选中的那一套）。没点名 = 跟环境推荐的那一套（user 12-15「主题色跟画风然后环境里面有自己的默认主题色」）。 */
  function themePicker(stored: StoredLook): NonNullable<InteractionSection["picker"]> {
    const t = templateOf(stored), byTemplate = t?.look.theme_preset, own = stored.theme_preset, over = ownCells(stored, ["marks"]);
    const env = stored.environment_preset ?? t?.look.environment_preset, envMarks = env !== undefined ? environmentFill(env)?.marks : undefined;
    const envName = envMarks ? themeOf(envMarks)?.name ?? "环境推荐的" : "画风写的";
    const follow: InteractionPickerNode = byTemplate !== undefined
      ? { id: THEME_FOLLOW, label: `跟画风（${themeName(byTemplate)}）`, hint: "照画风点名的主题色" }
      : { id: THEME_FOLLOW, label: `跟环境（${envName}）`, hint: "照环境预设推荐的那一套；换了环境跟着换" };
    const tree: InteractionPickerNode[] = [follow, ...THEMES.map((x) => ({ id: `${THEME_PICK}${x.id}`, label: x.name, hint: x.note })),
      ...(own !== undefined && !THEMES.some((x) => x.id === own) ? [{ id: `${THEME_PICK}${own}`, label: own, disabled: "这个程序不认识的主题色" }] : [])];
    const name = own !== undefined ? themeName(own) : follow.label;
    tree.splice(1, 0, resetNode(RESET_THEME, "去掉自己写的选中色", "重新跟主题色预设", over, "选中的那一套是文件里写的"));
    return headerPicker("theme_preset", over.length ? CUSTOM : name, over.length ? null : own !== undefined ? `${THEME_PICK}${own}` : THEME_FOLLOW, tree, name);
  }
  /** 模板填的一块一格：第一档「跟屏幕（屏幕现在的值）」，选别的 = 这一块写自己的值。 */
  function blockField(stored: StoredLook, block: string) {
    const now = fillTemplate(stored).filled, f = BLOCK_FIELDS.find((x) => x.block === block)!, fill = deviceFill(now.device) ?? NO_DEVICE;
    const mine = (stored as unknown as Record<string, unknown>)[f.block], cur = mine !== undefined ? blockChoiceOf(f, mine) : FOLLOW;
    const follow = { id: FOLLOW, label: `跟屏幕（${describeBlock(f, (fill as unknown as Record<string, unknown>)[f.block] ?? null)}）`, hint: "不写自己的值：照模拟屏幕表里这台机器的，表改了跟着变" };
    return { group: VIEW_SETTINGS_GROUP, key: `${BLOCK_KEY}${f.block}`, def: choiceDef(f.label, [follow, ...f.choices], cur), value: cur };
  }
  function axisField(now: FilledLook, a: (typeof AXES)[number]) {
    const cs = axisChoices(a.id), k = JSON.stringify(axisValue(now, a.id)), cur = cs.find((c) => JSON.stringify(c.value) === k)?.id ?? OTHER_CHOICE;
    return { group: VIEW_SETTINGS_GROUP, key: `${AXIS_KEY}${a.id}`, def: choiceDef(a.label, cs, cur), value: cur };
  }
  const ditherField = (now: FilledLook) => { const v = DITHER_CHOICES.some((d) => d.id === now.color.dither) ? now.color.dither : OTHER_CHOICE; return { group: VIEW_SETTINGS_GROUP, key: DITHER_KEY, def: choiceDef(uiText("抖动", "Dithering"), DITHER_CHOICES.map(c => c.id === "none" ? { ...c, label: uiText("不抖动", "No dithering") } : c), v), value: v }; };
  /** 折起来的一节：折着时标题后面写每格现在的值。 */
  function folded(id: string, title: string, fields: InteractionSection["fields"], rest: Partial<InteractionSection> = {}): InteractionSection {
    const said = (f: InteractionSection["fields"][number]): string => { if (f.def.kind === "bool") return `${f.def.label}${f.value ? uiText("开", "On") : uiText("关", "Off")}`; const d = f.def as { values?: readonly { id: string; label: string }[] }; return d.values?.find((v) => v.id === f.value)?.label.replace(/（.*$/, "") ?? String(f.value); };
    return { id, title, fields, items: [], note: null, ...rest, fold: { open: unfolded.has(id), summary: [...new Set(fields.filter((f) => f.disabled === undefined).map(said).filter(Boolean))].join(" · ") } };
  }
  /** 画风页（2026-12-16 之前叫渲染页；2026-12-10 照管线分节，user：「渲染这边是不是应该折叠一下。。。太长了」）：
   *  常露 = 画风、没照着画的（编辑器专用的东西在编辑视图页）；折着、标题行右边是这一节的预设（2026-12-15）= 环境（光源 环境）、渲染（面的着色 表面 显示贴图｜▸线）、显示变换（抖动 色阶量化曲线）、
   *  屏幕（分辨率 全屏｜▸颜色：几档 色板｜▸塑料壳｜▸效果：辉光 残影 四角暗 面板 像素形状 配色）、存成我的。抽屉 = 能折的小话题。
   *  先后 = 管线的先后（user 12-10 第十一轮：渲染器 → 颜色和抖动 → 像素 | 屏幕效果、塑料壳）。编辑器专用的东西的设置往编辑视图页加（editViewPage），不进这一页。 */
  /** 配色（反射屏、单色发光屏、带背光的屏才有；一直占四行，没有的灰着）：预设 = 存名字、跟着程序的配色表变；改了哪一格颜色 = 颜色写进面板那一块、不再跟预设（自定义）。 */
  function paletteFields(stored: StoredLook): InteractionSection["fields"] {
    const panel = resolveLook(stored).look.screen.panel;
    if (panel.kind !== "reflective_mono" && panel.kind !== "emissive_mono" && panel.kind !== "reflective_color" && panel.kind !== "backlit") {
      const why = "这种屏没有配色可换";
      return [offField("palette", uiText("配色", "Palette"), why), ...PANEL_COLOR_FIELDS.reflective_mono.map(([k, label]) => offField(k, label, why))];
    }
    const own = stored.panel_palette, custom = !own && stored.panel !== undefined;
    const cur = own ?? (custom ? PALETTE_CUSTOM : FOLLOW);
    const values = [
      { id: FOLLOW, label: "跟屏幕", hint: "照模拟屏幕表里这台机器自己的颜色" },
      ...PANEL_PALETTES.filter((p) => p.kind === panel.kind).map((p) => ({ id: p.id, label: p.name, hint: "预设：存的是名字，程序改了这套配色跟着变" })),
      ...(own && !PANEL_PALETTES.some((p) => p.id === own) ? [{ id: own, label: own, disabled: "这个程序不认识的配色（照屏幕自己的颜色画）" }] : []),
      ...(custom ? [{ id: PALETTE_CUSTOM, label: uiText("自定义", "Custom"), disabled: "下面几格颜色是自己填的" }] : []),
    ];
    const colorOf = (k: string): string => k === "dot" && (panel.kind === "reflective_mono" || panel.kind === "emissive_mono") ? (panel.dot ?? panel.off) : String((panel as Record<string, unknown>)[k]);
    return [
      { group: VIEW_SETTINGS_GROUP, key: PALETTE_KEY, def: choiceDef(uiText("配色", "Palette"), values, cur), value: cur },
      ...PANEL_COLOR_FIELDS[panel.kind].map(([k, label]) => ({ group: VIEW_SETTINGS_GROUP, key: `${PANEL_COLOR_KEY}${k}`, def: { kind: "color", label, def: colorOf(k), scope: "doc" } as OptionDef, value: colorOf(k) })),
      ...PANEL_COLOR_FIELDS.reflective_mono.slice(PANEL_COLOR_FIELDS[panel.kind].length).map(([k, label]) => offField(k, label, "这种屏没有这一格颜色")),
    ];
  }
  /** 字符屏（像素形状按字分格）：一行几个字、几行两格（user 12-14「1602你先就做一个最知名的1602，然后可以配置」）。 */
  /** 分辨率一格：出厂的几档 + 「我存的」一组；现在的值哪一档都不是 = 「自定义（宽×高）」。 */
  function pixelField(stored: StoredLook) {
    const base = blockField(stored, "pixel"), own = stored.pixel, mine = pixelPresets();
    const mineValues = mine.map((p, i) => ({ id: `${PIXEL_MINE}${i}`, label: p.name, hint: describePixel(p.pixel), group: uiText("我存的", "My presets") }));
    const def = base.def as Extract<OptionDef, { kind: "enum" }>;
    let cur = base.value as string;
    if (own !== undefined) {
      const i = mine.findIndex((p) => samePixel(p.pixel, own));
      if (i >= 0) cur = `${PIXEL_MINE}${i}`;
      else if (cur === OTHER_CHOICE || (own.mode === "fixed" && (own.pixel_aspect ?? 1) !== 1)) cur = PIXEL_CUSTOM;   // 出厂的几档都是方的像素
    }
    const values = [...def.values.filter((v) => v.id !== OTHER_CHOICE), ...mineValues, ...(cur === PIXEL_CUSTOM ? [{ id: PIXEL_CUSTOM, label: `自定义（${describePixel(own)}）`, disabled: "下面几格是自己填的；要留着就存成我的" }] : [])];
    return { ...base, def: { ...def, values } as OptionDef, value: cur };
  }
  /** 分辨率下面自己填的几格，一直是三行（换屏幕、换分辨率不把下面的钮推走）：固定屏 = 宽、高、像素的高宽比；字符屏 = 一行几个字、几行字；铺满 = 几个像素一格；只定比例 = 三行都灰着。 */
  function sizeRows(stored: StoredLook): InteractionSection["fields"] {
    const L = resolveLook(stored).look, own = [...pixelSizeFields(stored), ...charFields(stored)];
    const why = L.pixel.mode === "fill" ? "铺满的屏只填几个像素一格" : L.pixel.mode === "ratio" ? "只定比例的屏，像素照真机" : "字符屏的宽高照字数算";
    return [...own, ...[["w", uiText("宽", "Width")], ["h", uiText("高", "Height")], ["aspect", "像素的高宽比"]].slice(own.length).map(([k, label]) => offField(k!, label!, why))];
  }
  /** 分辨率自己填的几格里用得上的那些。 */
  function pixelSizeFields(stored: StoredLook): InteractionSection["fields"] {
    const L = resolveLook(stored).look, p = L.pixel;
    const num = (label: string, v: number, min: number, max: number, step: number): OptionDef => ({ kind: "number", label, def: v, min, max, step, scope: "doc" } as OptionDef);
    if (p.mode === "fixed" && L.screen.cell.shape !== "char") return [
      { group: VIEW_SETTINGS_GROUP, key: PIXEL_W_KEY, def: num(uiText("宽", "Width"), p.width, 1, 4096, 1), value: p.width },
      { group: VIEW_SETTINGS_GROUP, key: PIXEL_H_KEY, def: num(uiText("高", "Height"), p.height, 1, 4096, 1), value: p.height },
      { group: VIEW_SETTINGS_GROUP, key: PIXEL_ASPECT_KEY, def: num("像素的高宽比", p.pixel_aspect, 0.25, 4, 0.05), value: p.pixel_aspect },
    ];
    if (p.mode === "fill") return [{ group: VIEW_SETTINGS_GROUP, key: PIXEL_SIZE_KEY, def: num("几个像素一格", p.pixel_size, 1, 32, 1), value: p.pixel_size }];
    return [];
  }
  function charFields(stored: StoredLook): InteractionSection["fields"] {
    const L = resolveLook(stored).look, c = L.screen.cell, p = L.pixel;
    if (c.shape !== "char" || p.mode !== "fixed") return [];
    const cols = Math.round((p.width + 1) / (c.char_w + 1)), rows = Math.round((p.height + 1) / (c.char_h + 1));
    const num = (label: string, v: number, max: number): OptionDef => ({ kind: "number", label, def: v, min: 1, max, step: 1, scope: "doc" } as OptionDef);
    return [
      { group: VIEW_SETTINGS_GROUP, key: CHAR_COLS_KEY, def: num("一行几个字", cols, 80), value: cols },
      { group: VIEW_SETTINGS_GROUP, key: CHAR_ROWS_KEY, def: num("几行字", rows, 16), value: rows },
    ];
  }
  /** 色阶量化曲线：只在量化的时候用得上（有档数、色深限制、两色色板），别的时候灰着；量化之前对亮度做的伽马，和屏幕面板的伽马不是一回事。 */
  function curveField(stored: StoredLook): InteractionSection["fields"] {
    const c = resolveLook(stored).look.color;
    const off = c.levels === null && c.bits_per_channel === null && !(c.palette && c.palette.colors.length >= 2);
    const g = wb.view.get(QUANT_CURVE, scene), cur = CURVE_STEPS.includes(g as (typeof CURVE_STEPS)[number]) ? String(g) : OTHER_CHOICE;   // 不在画风里：视图的一格（user 12-15「是和内容有关的调整」）
    const values = CURVE_STEPS.map((g) => ({ id: String(g), label: curveLabel(g), hint: curveHint(g) }));
    return [{ group: VIEW_SETTINGS_GROUP, key: CURVE_KEY, def: choiceDef("色阶量化曲线", values, cur), value: cur, ...(off ? { disabled: "这一屏没有在量化，曲线不起作用" } : {}) }];
  }
  /** 画风自己定死选中那一套的屏（两色、几档灰）：点线面画在量化之后 / 屏幕之后时颜色不受屏限制，本机的选中色照样换得动（src/look/ux/facts.ts 的 selection_in_color）。 */
  const accentShows = (stored: StoredLook): boolean => { const c = resolveLook(stored).look.color; return (c.palette !== null || c.levels !== null) && wb.view.get(ELEMENT_TIER, scene) !== "pixelated_quantized"; };
  /** 把手、点线面各照哪一档画（edit-aids.ts 说哪个词归哪一组）。画面没有像素化 = 几档一个样子，灰着。 */
  function tierFields(): InteractionSection["fields"] {
    const auto = d.autoTier?.();
    const values = (g: "gizmo" | "element") => [{ id: "auto", label: auto ? `自动（${TIER_NAMES[auto[g]][0]}）` : uiText("自动", "Auto"), hint: "照这块模拟屏幕定：画面像素太粗时不像素化，别的像素化" }, ...(Object.keys(TIER_NAMES) as (keyof typeof TIER_NAMES)[]).map((id) => ({ id, label: TIER_NAMES[id][0], hint: TIER_NAMES[id][1] }))];
    return (Object.keys(TIER_KEYS) as (keyof typeof TIER_KEYS)[]).map((k) => { const v = wb.view.get(TIER_KEYS[k].key, scene); return { group: VIEW_SETTINGS_GROUP, key: k, def: choiceDef(TIER_KEYS[k].label, values(TIER_KEYS[k].group), v), value: v, ...(auto === null ? { disabled: "这个画风的画面没有像素化，几档一个样子" } : {}) }; });
  }
  /** 编辑视图页（2026-12-16 从渲染页拆出来；user：「渲染窗格拆，一个叫画风就是管画风，一个叫编辑视图。然后编辑视图帮我整理一下」）：编辑器专用的东西画不画、怎么画，不进画风。
   *  四节都一直露着、不折，行数固定（用不上的灰着）：显示（叠加层、X 光）、网格和坐标轴、主题色、像素化的画面里（把手、点线面各照哪一档）。先后 = 【AI 定的】常用的在上，只有像素化的画风才用得上的在最下。
   *  开关各管什么 = ./edit-aids.ts 的表。编辑器专用的东西以后的设置往这一页加。
   *  主题色的预设（选中的那一套）现在还存在画风的值里（theme_preset、marks），所以画风页的「都跟它」「存成我的」照旧管它；摘出来 = 屏幕和画风工单第 92 件。本机的选中色是用户偏好、盖在最上面（user 12-15「本机是用户偏好覆盖」）。 */
  function editViewPage(): InteractionSection[] {
    const stored = look(), now = fillTemplate(stored).filled, coplanar = wb.view.get(GRID_COPLANAR, scene);
    const part = (id: string, title: string, fields: InteractionSection["fields"], rest: Partial<InteractionSection> = {}): InteractionSection => ({ id, title, fields, items: [], note: null, ...rest });
    return [
      part("edit-show", uiText("显示", "Show"), [
        { group: VIEW_SETTINGS_GROUP, key: SHOW_OVERLAYS_KEY, def: SHOW_OVERLAYS_DEF, value: wb.view.get(SHOW_OVERLAYS, scene) },
        { group: VIEW_SETTINGS_GROUP, key: XRAY_KEY, def: XRAY_DEF, value: wb.view.get(XRAY, scene) }]),
      part("edit-grid", uiText("网格和坐标轴", "Grid and axes"), [
        { group: VIEW_SETTINGS_GROUP, key: GRID_COPLANAR_KEY, value: coplanar,
          def: choiceDef(uiText("贴着面时", "At surface"), (Object.keys(GRID_COPLANAR_NAMES) as GridCoplanar[]).map((id) => ({ id, label: GRID_COPLANAR_NAMES[id], hint: id === "faces" ? "和面一样高的网格、坐标轴被面盖住" : "和面一样高的网格、坐标轴画在面上；真的在面后面的照旧被挡住" })), coplanar) }]),
      part("theme", uiText("主题色", "Theme"), [
        { group: DISPLAY_GROUP, key: SELECTION_COLOR, def: { ...SELECTION_COLOR_DEF, label: uiText("本机的选中色", "Local selection color") } as OptionDef, value: wb.config.get(DISPLAY_GROUP, SELECTION_COLOR), ...(now.marks.keep && !accentShows(stored) ? { disabled: "这一套是画风自己的一部分，本机的选中色不换它" } : {}) }],
        { picker: { ...themePicker(stored), label: uiText("预设", "Preset") } }),
      part("edit-tiers", uiText("像素化的画面里", "Pixelated view"), tierFields()),
    ];
  }
  function lookPage(): InteractionSection[] {
    const stored = look(), now = fillTemplate(stored).filled, gaps = lookGaps(stored);
    // 常露的只有画风（2026-12-15，屏幕和画风工单第 74 件）：环境、渲染、屏幕各自的预设在各节标题行右边，折着也看得见（user「最好是展开前，就是比如环境右边是一个下拉」）。
    const out: InteractionSection[] = [lookPicker(stored)];
    const axis = (id: AxisId) => axisField(now, AXES.find((a) => a.id === id)!);
    // 环境：环境预设 → 光源、环境
    out.push(folded("environment", uiText("环境", "Environment"), [axis("light"), axis("environment")], { picker: envPicker(stored) }));
    // 摄像机：推荐的视场角（竖直）。
    out.push(folded("camera", uiText("摄像机", "Camera"), cameraFields(stored), { picker: cameraPicker(stored) }));
    // 渲染：渲染策略 → 面的着色、线；另外画风自己填的表面、显示贴图｜▸线。
    const showTextures = { group: VIEW_SETTINGS_GROUP, key: SHOW_TEXTURES_KEY, def: SHOW_TEXTURES_DEF, value: showTexturesOf(now) };   // 紧跟在表面后面（照 Blender 视口着色的开关；只在表面照模型的颜色时有用）
    const es = now.line.edge_style;
    const lineColor: InteractionSection["fields"] = es.kind === "line_art" && now.line.edges !== "none"   // 线稿的颜色（2026-12-15）：轮廓和结构线一个颜色；不是线稿 = 灰着
      ? [{ group: VIEW_SETTINGS_GROUP, key: LINE_COLOR_KEY, def: { kind: "color", label: "线的颜色", def: es.color ?? LINE_ART_BEFORE_2_14, scope: "doc" } as OptionDef, value: es.color ?? LINE_ART_BEFORE_2_14 }] : [offField("line-color", "线的颜色", "只有线稿的线换得了颜色")];
    const lineFields: InteractionSection["fields"] = [axis("edges"), axis("edge_style"), ...lineColor];
    const renderFields = [axis("shading"), axis("surface"), showTextures];
    const render = folded("render", uiText("渲染", "Render"), [...renderFields, ...lineFields], { picker: renderPicker(stored) });
    out.push({ ...render, fields: render.fold!.open ? renderFields : [] });
    if (render.fold!.open) out.push({ ...folded("render-line", uiText("线", "Lines"), lineFields), sub: true });
    // 显示变换（display transform；2026-12-16，屏幕和画风工单第 84 件；12-15 叫「调色」，抖动那时在渲染那一节）：把渲染出来的画面变成这块屏吃得下的信号，先后在渲染和屏幕之间。
    //   抖动 = 画风自己填的一格（color.dither），一直露；色阶量化曲线 = 视图的 quant_curve，不进任何预设，一直占着一行、没在量化时灰着（2026-12-16）。以后的色调映射归不归这里，第 86 件施工前对一次。
    out.push(folded("display-transform", uiText("显示变换", "Display transform"), [ditherField(now), ...curveField(stored)]));
    // 屏幕 = 一块屏能画什么（user 12-10「不管是壳还是发色数都是一块屏」）：模拟屏幕在标题行；分辨率、全屏常露；颜色（几档、色板）、塑料壳、效果各一个抽屉。
    const pixelFields: InteractionSection["fields"] = [pixelField(stored), ...sizeRows(stored),
      { group: VIEW_SETTINGS_GROUP, key: SCREEN_FILL_KEY, def: SCREEN_FILL_DEF, value: wb.view.get(SCREEN_FILL, scene), ...(now.device === "none" ? { disabled: "没有模拟屏幕，本来就是满的" } : {}) }];   // 全屏：和画风正交，存在视图的另一格
    const pixelMine = pixelMineNow();
    const savePixelDrawer = { ...folded("screen-save-pixel", "存成我的分辨率", [{ group: VIEW_SETTINGS_GROUP, key: PIXEL_NAME_KEY, def: { kind: "text", label: uiText("名字", "Name"), placeholder: freePixelName() } as unknown as OptionDef, value: pixelName }],
      { items: [{ id: PIXEL_SAVE, label: "存成我的分辨率", hint: "把现在的分辨率（宽、高、像素的高宽比）存进这一份文件（同名的换掉）" },
        { id: `${PIXEL_DELETE}${pixelMine}`, label: "删掉", icon: "trash-can", ...(pixelMine >= 0 ? { hint: `从「我存的」里删掉「${pixelPresets()[pixelMine]!.name}」（画面不变）` } : { disabled: NOT_MINE }) }] }), sub: true as const };
    const drawers: readonly (readonly [string, string, InteractionSection["fields"]])[] = [
      ["screen-color", uiText("颜色", "Color"), [blockField(stored, "tones"), blockField(stored, "palette")]],
      ["screen-shell", "塑料壳", [blockField(stored, "shell")]],
      ["screen-effects", uiText("效果", "Effects"), [...["bloom", "ghost_seconds", "vignette", "panel", "cell"].map((b) => blockField(stored, b)), ...paletteFields(stored)]],
    ];
    const screen = folded("screen", uiText("屏幕", "Screen"), [...pixelFields, ...drawers.flatMap((d) => d[2])], { picker: screenPicker(stored) });
    out.push({ ...screen, fields: screen.fold!.open ? pixelFields : [] });
    if (screen.fold!.open) { out.push(savePixelDrawer); for (const [id, title, fields] of drawers) out.push({ ...folded(id, title, fields), sub: true }); }
    const mineNow = presets().findIndex((p) => sameValue(p.look, stored));
    const save = folded("save", uiText("存成我的", "Save preset"), [{ group: VIEW_SETTINGS_GROUP, key: NAME_KEY, def: { kind: "text", label: uiText("名字", "Name"), placeholder: freeName() }, value: presetName }],
      { items: [{ id: SAVE_PRESET, label: uiText("存成我的", "Save preset"), hint: "把现在的画风存进这一份文件（同名的换掉）" },
        { id: `${DELETE_PRESET}${mineNow}`, label: "删掉", icon: "trash-can", ...(mineNow >= 0 ? { hint: `从「我存的」里删掉「${presets()[mineNow]!.name}」（画面不变）` } : { disabled: NOT_MINE }) }] });
    out.push({ ...save, fold: { open: save.fold!.open, summary: mineNow >= 0 ? `现在是「${presets()[mineNow]!.name}」` : "" } });
    // 放在最底下（2026-12-16）：换画风时冒出来、没了，上面几节的钮都不动
    if (gaps.length) out.push({ id: "gaps", title: "没照着画的", fields: [], items: [], note: gaps.join("\n"), warn: true });
    return out;
  }
  const setXray = (on: boolean): void => { wb.view.set(XRAY, on, scene); say(on ? "X 光：开" : "X 光：关"); };
  // ---------- 单位页 ----------
  const UNIT_ITEMS: readonly InteractionActionItem[] = [
    { id: "units.system", label: uiText("单位制", "Unit system"), hint: "公制、英制……", disabled: NOT_YET },
    { id: "units.gridPlane", label: uiText("栅格面", "Grid plane"), hint: "地面的网格画在哪个面上", disabled: NOT_YET },
    { id: "units.scaleRef", label: uiText("尺度参考", "Scale reference"), hint: "拿熟悉的东西对照现在看到的大小", disabled: NOT_YET },
  ];
  const unitsPage = (): InteractionSection[] => [{ id: "units", title: uiText("单位", "Units"), fields: [], items: UNIT_ITEMS, note: null }];

  return {
    display() {
      const xrayOn = wb.view.get(XRAY, scene);
      return {
        xray: { id: VIEW_XRAY, label: uiText("X 光", "X-ray"), icon: "xray", hint: uiText("被挡住的边也淡淡地画出来（Alt+Z）", "Show occluded edges (Alt+Z)"), ...(xrayOn ? { state: "on" as const } : {}) },
        button: { id: VIEW_SETTINGS_WINDOW, label: uiText("视图设置", "View settings"), icon: "view-settings", ...(open ? { state: "on" as const } : {}) },
        window: open ? { page, sections: page === "units" ? unitsPage() : page === "edit-view" ? editViewPage() : lookPage() } : null,
      };
    },
    act(id) {
      if (id === VIEW_XRAY) { setXray(!wb.view.get(XRAY, scene)); return true; }
      if (id === VIEW_SETTINGS_WINDOW) { open = !open; return true; }
      if (id.startsWith(DEVICE_PICK)) { const d = DEVICES.find((x) => x.id === id.slice(DEVICE_PICK.length)); if (d) switchDevice(d.id); return true; }   // 换一台：它填的七块都重新跟它
      if (id.startsWith(LEAF)) { const l = leaves.get(id.slice(LEAF.length)); if (l) useLook({ preset: l.id }, l.name); return true; }   // 只写模板的名字：跟着模板
      if (id === RESET_TEMPLATE) { const now = look(), t = now.preset !== undefined ? lookTemplate(now.preset) : null; if (t) { setLook(followTemplate(now)); say(`画风：都跟「${t.name}」`); } return true; }
      if (id.startsWith(PRESET)) { const p = presets()[Number(id.slice(PRESET.length))]; if (p) useLook(p.look, p.name); return true; }
      if (id === `${DELETE_PRESET}-1` || id === `${PIXEL_DELETE}-1`) { say(`删掉：${NOT_MINE}`); return true; }
      if (id.startsWith(DELETE_PRESET)) { deletePreset(Number(id.slice(DELETE_PRESET.length))); return true; }
      if (id === SAVE_PRESET) { savePreset(); return true; }
      if (id === PIXEL_SAVE) { savePixel(); return true; }
      if (id.startsWith(PIXEL_DELETE)) { deletePixel(Number(id.slice(PIXEL_DELETE.length))); return true; }
      if (id === RESET_DEVICE) { setLook(followDevice(look())); say(`模拟屏幕：都跟「${templateName(filled().device)}」`); return true; }
      if (id === FOV_FOLLOW) { setLook(withoutCamera(look())); say(`推荐的视场角：跟屏幕，${toDeg(lookFovYRecommendation(look()))}°`); return true; }
      if (id.startsWith(FOV_PICK)) { const p = FOV_PRESETS.find((x) => x.id === id.slice(FOV_PICK.length)); if (p) { setLook({ ...look(), camera: { fov_y_recommendation: toRad(p.deg) } }); say(`推荐的视场角：${p.name}，${p.deg}°`); } return true; }
      if (id === ENV_FOLLOW || id.startsWith(ENV_PICK) || id === RESET_ENV) {   // 环境预设：光照、环境都去掉自己的值；跟画风 = 名字也去掉；都跟 = 名字不动
        const o: Record<string, unknown> = { ...look() }, env = id.startsWith(ENV_PICK) ? id.slice(ENV_PICK.length) : null;
        for (const k of ENV_CELLS) delete o[k];
        if (id === ENV_FOLLOW) delete o.environment_preset; else if (env !== null) { if (!ENVIRONMENTS.some((e) => e.id === env)) return true; o.environment_preset = env; }
        setLook(o as unknown as StoredLook);
        say(id === ENV_FOLLOW ? "环境预设：跟画风" : env !== null ? `环境预设：${environmentName(env)}` : "环境：都跟环境预设"); return true;
      }
      if (id === THEME_FOLLOW || id.startsWith(THEME_PICK) || id === RESET_THEME) {   // 主题色预设：选中的那一套去掉自己的值；跟 = 名字也去掉
        const o: Record<string, unknown> = { ...look() }, th = id.startsWith(THEME_PICK) ? id.slice(THEME_PICK.length) : null;
        delete o.marks;
        if (id === THEME_FOLLOW) delete o.theme_preset; else if (th !== null) { if (!THEMES.some((x) => x.id === th)) return true; o.theme_preset = th; }
        setLook(o as unknown as StoredLook);
        say(id === THEME_FOLLOW ? "主题色：跟画风 / 环境" : th !== null ? `主题色：${themeName(th)}` : "主题色：去掉自己写的选中色"); return true;
      }
      if (id === RENDER_FOLLOW || id.startsWith(RENDER_PICK) || id === RESET_RENDER) {   // 渲染策略：面的着色、线都去掉自己的值；跟画风 = 名字也去掉；都跟 = 名字不动
        const o: Record<string, unknown> = { ...look() }, rs = id.startsWith(RENDER_PICK) ? id.slice(RENDER_PICK.length) : null;
        if (rs !== null && !RENDER_STRATEGIES.some((r) => r.id === rs)) return true;
        for (const k of RENDER_CELLS) delete o[k];
        if (id === RENDER_FOLLOW) delete o.render_strategy; else if (rs !== null) o.render_strategy = rs;
        setLook(o as unknown as StoredLook);
        say(id === RENDER_FOLLOW ? "渲染策略：跟画风" : rs !== null ? `渲染策略：${renderStrategyName(rs)}` : "渲染：都跟渲染策略"); return true;
      }
      if (id.startsWith("device.group.")) return true;   // 已经是它 / 灰着 / 分类：点了不做事
      if (id.startsWith(VIEW_SETTINGS_FOLD)) { const k = id.slice(VIEW_SETTINGS_FOLD.length); if (unfolded.has(k)) unfolded.delete(k); else unfolded.add(k); return true; }
      if (id.startsWith("look.group:") || id === "look.mine.none") return true;   // 小标题、「还没有」：点了不做事
      if (UNIT_ITEMS.some((u) => u.id === id)) { say(`${UNIT_ITEMS.find((u) => u.id === id)!.label}：${NOT_YET}`); return true; }
      return false;
    },
    set(group, key, value) {
      if (group === DISPLAY_GROUP && key === SELECTION_COLOR) { wb.config.set(group, key, value); return true; }
      if (group !== VIEW_SETTINGS_GROUP) return false;
      if (key === VIEW_SETTINGS_PAGE_KEY) { if (VIEW_SETTINGS_PAGES.some((p) => p.id === value)) page = String(value); return true; }
      if (key === NAME_KEY) { presetName = String(value); return true; }
      if (key === PIXEL_NAME_KEY) { pixelName = String(value); return true; }
      if (key === `${BLOCK_KEY}pixel` && typeof value === "string" && value.startsWith(PIXEL_MINE)) {   // 我存的一份分辨率：像素那一块写上它
        const p = pixelPresets()[Number(value.slice(PIXEL_MINE.length))];
        if (p) { setLook({ ...look(), pixel: p.pixel }); say(`分辨率：${p.name}`); }
        return true;
      }
      if ((key === PIXEL_W_KEY || key === PIXEL_H_KEY || key === PIXEL_ASPECT_KEY) && typeof value === "number") {   // 自己填宽、高、像素的高宽比：像素那一块写上（这一块从此不跟屏幕）
        const now = look(), p = resolveLook(now).look.pixel;
        if (p.mode !== "fixed") return true;
        const own = now.pixel?.mode === "fixed" ? now.pixel.pixel_size : undefined;
        const width = key === PIXEL_W_KEY ? Math.max(1, Math.round(value)) : p.width, height = key === PIXEL_H_KEY ? Math.max(1, Math.round(value)) : p.height, pixel_aspect = key === PIXEL_ASPECT_KEY ? Math.max(0.01, value) : p.pixel_aspect;
        setLook({ ...now, pixel: { mode: "fixed", width, height, ...(own !== undefined ? { pixel_size: own } : {}), pixel_aspect } } as StoredLook);
        say(`分辨率：${describePixel({ mode: "fixed", width, height, pixel_aspect })}`); return true;
      }
      if (key === PIXEL_SIZE_KEY && typeof value === "number") {   // 铺满：几个像素一格
        const now = look(), p = resolveLook(now).look.pixel;
        if (p.mode !== "fill") return true;
        const n = Math.max(1, Math.round(value));
        setLook({ ...now, pixel: { mode: "fill", pixel_size: n } } as StoredLook); say(`分辨率：${describePixel({ mode: "fill", pixel_size: n })}`); return true;
      }
      if (key === FOV_KEY && typeof value === "number") { if (value > 0 && value < 180) setLook({ ...look(), camera: { fov_y_recommendation: toRad(value) } }); return true; }   // 拖着一直交，不往提示行说
      if (key === PALETTE_KEY) {
        const now = look();
        if (value === FOLLOW) { setLook(followDevice(now, ["panel"])); say("配色：跟屏幕"); return true; }
        const p = PANEL_PALETTES.find((x) => x.id === value);
        if (p) { setLook({ ...now, panel_palette: p.id }); say(`配色：${p.name}`); }
        return true;
      }
      if (key.startsWith(PANEL_COLOR_KEY) && typeof value === "string") {   // 自己填一格颜色 = 面板那一块写上现在的颜色（改了这一格），去掉预设的名字
        const now = look(), panel = resolveLook(now).look.screen.panel, k = key.slice(PANEL_COLOR_KEY.length);
        if (panel.kind !== "reflective_mono" && panel.kind !== "emissive_mono" && panel.kind !== "reflective_color" && panel.kind !== "backlit") return true;
        const o: Record<string, unknown> = { ...now, panel: { ...panel, [k]: value } };
        delete o.panel_palette;
        setLook(o as unknown as StoredLook); say("配色：自定义"); return true;
      }
      if ((key === CHAR_COLS_KEY || key === CHAR_ROWS_KEY) && typeof value === "number") {   // 字符屏换字数 = 像素那一块写上新的点数（别的照现在的）
        const now = look(), L = resolveLook(now).look, c = L.screen.cell, p = L.pixel;
        if (c.shape !== "char" || p.mode !== "fixed") return true;
        const n = Math.max(1, Math.round(value));
        const width = key === CHAR_COLS_KEY ? n * (c.char_w + 1) - 1 : p.width, height = key === CHAR_ROWS_KEY ? n * (c.char_h + 1) - 1 : p.height;
        setLook({ ...now, pixel: { mode: "fixed", width, height, pixel_size: p.pixel_size, pixel_aspect: p.pixel_aspect } } as StoredLook);
        say(`字符屏：${Math.round((width + 1) / (c.char_w + 1))} × ${Math.round((height + 1) / (c.char_h + 1))} 个字`); return true;
      }
      if (key === LINE_COLOR_KEY && typeof value === "string") {   // 线稿的颜色：写进线那一格（这一格从此不跟画风模板）
        const l = filled().line;
        if (l.edge_style.kind !== "line_art") return true;
        setLook({ ...look(), line: { ...l, edge_style: { kind: "line_art", color: value } } }); say(`线的颜色：${value}`); return true;
      }
      if (key === SHOW_OVERLAYS_KEY) { const on = value === true; wb.view.set(SHOW_OVERLAYS, on, scene); say(on ? "叠加层：开" : "叠加层：关"); return true; }
      if (key === XRAY_KEY) { setXray(value === true); return true; }
      if (key === "gizmoTier" || key === "elementTier") { const t = TIER_KEYS[key], v = value as EditAidTier; wb.view.set(t.key, v, scene); say(`${t.label}：${v === "auto" ? uiText("自动", "Auto") : TIER_NAMES[v][0]}`); return true; }
      if (key === GRID_COPLANAR_KEY) { const v = value as GridCoplanar; wb.view.set(GRID_COPLANAR, v, scene); say(`网格贴着面时：${GRID_COPLANAR_NAMES[v]}`); return true; }
      if (key === CURVE_KEY && typeof value === "string") {   // 视图里和画风正交的一格（2026-12-15）
        const g = Number(value);
        if (!(g > 0)) return true;
        wb.view.set(QUANT_CURVE, g, scene);   // 视图的一格，不进画风
        say(`色阶量化曲线：${curveLabel(g)}`); return true;
      }
      if (key === SCREEN_FILL_KEY) { const on = value === true; wb.view.set(SCREEN_FILL, on, scene); say(on ? "全屏：开" : "全屏：关"); return true; }
      if (key === SHOW_TEXTURES_KEY) { const on = value === true; setLook({ ...look(), surface: { ...filled().surface, show_textures: on } }); say(on ? "显示贴图：开" : "显示贴图：关"); return true; }
      if (key === DEVICE_KEY) {   // 换一台设备：设备填的七块都重新跟它（别的格不动）
        const d = DEVICES.find((x) => x.id === value);
        if (d) switchDevice(d.id);
        return true;
      }
      if (key === DITHER_KEY) {
        const d = DITHER_CHOICES.find((x) => x.id === value);
        if (d) { setLook({ ...look(), color: { ...filled().color, dither: d.id as FilledLook["color"]["dither"] } }); say(`抖动：${d.label}`); }
        return true;
      }
      if (key.startsWith(AXIS_KEY)) {   // 前一半的一条轴：换成那一档的值、写进文件（这一格从此不跟画风模板，画风那一格变「自定义」）
        const a = AXES.find((x) => x.id === key.slice(AXIS_KEY.length)), c = a ? axisChoices(a.id).find((x) => x.id === value) : undefined;
        if (a && c) { setLook(withAxis(look(), filled(), a.id, c.value)); say(`${a.label}：${axisSaid(a.id, c.value)}`); }
        return true;
      }
      if (key.startsWith(BLOCK_KEY)) {   // 设备填的一块：跟设备 = 去掉自己的值；别的 = 写上这一档的值
        const f = BLOCK_FIELDS.find((x) => x.block === key.slice(BLOCK_KEY.length)), now = look();
        if (!f || !DEVICE_BLOCKS.includes(f.block)) return true;
        if (value === FOLLOW) { setLook(followDevice(now, [f.block])); say(`${f.label}：跟屏幕`); return true; }
        const c = f.choices.find((x) => x.id === value);
        if (c) { setLook({ ...now, [f.block]: c.value } as StoredLook); say(`${f.label}：${c.label}`); }
        return true;
      }
      return true;
    },
  };
}
