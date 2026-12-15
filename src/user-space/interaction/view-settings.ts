// src/user-space/interaction/view-settings.ts —— 视图设置：右上角的 X 光钮、视图设置钮、视图设置那扇窗里每一项做什么、写到哪（display.viewSettings ↔ 工作台）。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 3 刀；user：「开worktree做，做好合」；范围 = 工单第 3 刀那一行，12-10 验收第 2 刀时改过）。
//
// 窗里两页：
//   · 渲染：
//     ① 画风：一个选择器（2026-12-10 改，user「画风应该是下拉而不是占用一大堆panel空间」「按了出tabs，然后是一个文本框，如果你换了就会变成自定义」）：
//        钮面 = 现在的画风名，和哪一份都不一样 = 「自定义」；点开 = 带分页的菜单，大类一页（入口树 src/look/tree.ts，子分类是小标题），「我存的」一页（视图的 look_presets）。
//        点一片叶子 = 视图的 look（这个编辑器场景的那一份）换成只写这个画风模板的名字：模板填的几格都跟模板，程序改了模板跟着变（2026-12-14，user「如果你选了某个模板…是会跟着更新一起动的」）；
//        改过模板填的哪几格 = 钮面写「自定义」、说明里写照哪个模板改过哪几格，多一颗「都跟「它」」。点存的一份 = 换成它存的那一份（它自己可以是「模板 + 改过的几格」）。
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
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { LOOK, LOOK_PRESETS, QUANT_CURVE, SCREEN_FILL, SHOW_OVERLAYS, XRAY } from "../workbench/keys.ts";
import { DISPLAY_GROUP, SELECTION_COLOR, SELECTION_COLOR_DEF } from "../workbench/config-groups.ts";
import { LOOK_TREE, lookLeaves, type LookEntry } from "../../look/tree.ts";
import type { LookPreset } from "../../look/check.ts";
import { ENV_RECIPES } from "../../minccino/index.ts";
import { ENVIRONMENTS, ENV_BLOCKS, environmentName } from "../../look/environments.ts";
import { LINE_ART_BEFORE_2_14, CREASE_BEFORE_2_8, DEVICE_BLOCKS, deviceFill, resolveLook, fillTemplate, followDevice, followTemplate, lookGaps, lookTemplate, overriddenBlocks, overriddenSlots, type FilledLook, type StoredLook, type TemplateSlot } from "../../look/stored.ts";
import { DEVICES, DEVICE_CATEGORIES, NO_DEVICE, deviceName } from "../../look/devices.ts";
import { PANEL_PALETTES } from "../../look/palettes.ts";
import { BLOCK_FIELDS, DITHER_CHOICES, OTHER_CHOICE, blockChoiceOf, describeBlock, sameValue } from "../../look/choices.ts";
import type { OptionDef, OptionValue } from "../../controller/tool-options.ts";
import {
  VIEW_SETTINGS_FOLD, VIEW_SETTINGS_GROUP, VIEW_SETTINGS_PAGES, VIEW_SETTINGS_PAGE_KEY, VIEW_SETTINGS_WINDOW, VIEW_XRAY,
  type InteractionActionItem, type InteractionPickerNode, type ViewSettingsDisplay, type InteractionSection,
} from "./ui-interface.ts";

const LEAF = "look.leaf:", PRESET = "look.preset:", DELETE_PRESET = "look.deletePreset:", SAVE_PRESET = "look.savePreset";
const NOT_YET = "还没接";
const PALETTE_KEY = "panelPalette", PANEL_COLOR_KEY = "panelColor:", PALETTE_CUSTOM = "custom";
/** 反射屏的几格颜色（配色）：单色液晶三格、彩色反射屏一格。 */
const PANEL_COLOR_FIELDS = { reflective_mono: [["off", "玻璃"], ["dot", "没亮的点"], ["on", "亮的点"]], emissive_mono: [["off", "黑玻璃"], ["dot", "没亮的点"], ["on", "亮的点"]], reflective_color: [["tint", "偏色"]], backlit: [["tint", "偏色"]] } as const;
const CHAR_COLS_KEY = "charCols", CHAR_ROWS_KEY = "charRows";   // 字符屏：一行几个字、几行（写进像素那一块：点数 = 字数 × (字宽 + 1) − 1）
const SHOW_OVERLAYS_KEY = "overlays", SHOW_OVERLAYS_DEF: OptionDef = { kind: "bool", label: "叠加层", def: true, scope: "doc" };   // Overlays：编辑线、选中的标记、把手、网格、坐标轴一起开关（和画风正交；名字照 Blender）
const SCREEN_FILL_KEY = "screenFill", SCREEN_FILL_DEF: OptionDef = { kind: "bool", label: "全屏", def: false, scope: "doc" };
const DEVICE_PICK = "device.pick:";
/** 像素描边的结构线角度（绘制工单第 53 刀；user 12-14「看法画风里面可以调」）：只在怎么画 = 像素描边、画哪些边带结构线时露出来。 */
const CREASE_KEY = "creaseDeg", LINE_COLOR_KEY = "lineColor";
const CURVE_KEY = "quantCurve";
/** 色阶量化曲线的几档（伽马；二值屏的等效阈值 = 0.5^(1/g)，写在说明里；user 12-14「这一格的说明里直接写出等效的阈值 同意」「自动先试一下」）。 */
const CURVE_STEPS = [0.4, 0.55, 0.7, 0.85, 1, 1.2, 1.5, 2] as const;
const curveLabel = (g: number): string => g === 1 ? "1（不动）" : `${g}（${g < 1 ? "提亮暗部" : "压暗"}）`;
const curveHint = (g: number): string => `二值屏的阈值 ≈ ${Math.pow(0.5, 1 / g).toFixed(2)}（亮度低于它的点亮成墨）`;
const ENV_PRESET_KEY = "environmentPreset";   // 环境预设那一格（2026-12-15，屏幕和画风工单第 54 件）
const NAME_KEY = "presetName", SHOW_TEXTURES_KEY = "showTextures", DEVICE_KEY = "device", DITHER_KEY = "dither", BLOCK_KEY = "block:", AXIS_KEY = "axis:", MINE_TAB = "mine";
/** 前一半能单独换的几条轴（2026-12-10；user：「轴永远都可以编辑」）：每条一格，几档 = 入口树里出现过的值，一个值一档，标签写「是什么（哪几个画风用它）」。 */
type AxisId = "lighting" | "surface" | "environment" | "edges" | "edge_style" | "palette";
const AXES: readonly { readonly id: AxisId; readonly label: string }[] = [
  { id: "lighting", label: "光照" }, { id: "surface", label: "表面" }, { id: "environment", label: "环境" }, { id: "edges", label: "画哪些边" }, { id: "edge_style", label: "怎么画线" }, { id: "palette", label: "色板" },
];
/** 表面「显示贴图」是表面那条轴上的一个开关，自己一格（绘制工单第 34 刀）：表面那一格的几档不比它、换表面那一档时它不跟着变。 */
const showTexturesOf = (l: FilledLook): boolean => l.surface.show_textures ?? true;
const surfaceWithout = (s: FilledLook["surface"]): FilledLook["surface"] => { const { show_textures: _, ...rest } = s; return rest; };
/** 线的两格（画哪些边、怎么画；绘制工单第 51 刀）各是一条轴，写的时候只换线里那一格。 */
const axisValue = (l: FilledLook, a: AxisId): unknown => (a === "palette" ? l.color.palette : a === "surface" ? surfaceWithout(l.surface) : a === "edges" || a === "edge_style" ? l.line[a] : l[a]);
/** 改一条轴：写进存的那一份（s），这一格从此不跟模板；同一格里没改的部分从填满的那一份（f）抄。 */
const withAxis = (s: StoredLook, f: FilledLook, a: AxisId, v: unknown): StoredLook => (a === "palette" ? { ...s, color: { ...f.color, palette: v as FilledLook["color"]["palette"] } }
  : a === "surface" ? { ...s, surface: { ...(v as FilledLook["surface"]), show_textures: showTexturesOf(f) } }
  : a === "edges" || a === "edge_style" ? { ...s, line: { ...f.line, [a]: v } } as StoredLook : { ...s, [a]: v } as StoredLook);
/** 画风模板填的几格给人看的名字。 */
const SLOT_LABEL: Readonly<Record<TemplateSlot, string>> = { lighting: "光照", surface: "表面", environment: "环境", line: "线", marks: "选中的那一套", color: "色板和抖动", device: "模拟屏幕", environment_preset: "环境预设" };
const RESET_TEMPLATE = "look.followTemplate";
const SHOW_TEXTURES_DEF: OptionDef = { kind: "bool", label: "显示贴图", def: true, scope: "doc" };
/** 画哪些边的四档（美术的说法；user 12-14 pinned）。 */
const EDGES_SAID: Readonly<Record<FilledLook["line"]["edges"], string>> = { none: "不画", silhouette: "轮廓", silhouette_structure: "轮廓 + 结构线", wireframe: "线框" };
/** 一条轴上一个值的说法（只说是哪一种；同一种的几个值靠后面的画风名分开）。 */
function axisSaid(a: AxisId, v: unknown): string {
  const x = v as Record<string, unknown> | null;
  switch (a) {
    case "lighting": { const k = x!.kind; return k === "unlit" ? "不打光" : k === "headlight" ? "平光（跟相机）" : k === "quantized" ? `色阶 ${String(x!.bands)} 阶` : k === "rim" ? "轮廓光" : "全量"; }
    case "surface": { const k = x!.kind; return k === "model" ? "照模型" : k === "part" ? "一件一色" : "覆盖成一种材质"; }
    case "environment": {   // 叫具体的名字（user 12-15「环境为什么都叫覆盖。而是应该叫具体的名字，比如像素云海之类的」）：和哪个环境预设一样 = 它的名字；不然有天 = 天的名字，没天 = 纯色
      if (x!.kind === "document") return "照文档";
      const k = JSON.stringify(v), e = ENVIRONMENTS.find((p) => JSON.stringify(p.fill.environment) === k);
      if (e) return e.name;
      const sky = x!.sky as { recipe: string } | null;
      return sky ? (ENV_RECIPES as Record<string, { name: string }>)[sky.recipe]?.name ?? sky.recipe : `纯色 ${String(x!.background)}`;
    }
    case "edges": return EDGES_SAID[v as FilledLook["line"]["edges"]];
    case "edge_style": { const k = (v as FilledLook["line"]["edge_style"]).kind; return k === "line_art" ? "线稿" : k === "pixel_outline" ? "像素描边" : "发光"; }
    case "palette": return v === null ? "不限" : `${(v as readonly string[]).length} 色`;
  }
}
/** 一条轴的几档：入口树里每片叶子的值，一样的并成一档。 */
function axisChoices(a: AxisId): readonly { readonly id: string; readonly label: string; readonly value: unknown }[] {
  if (a === "edges") return (Object.keys(EDGES_SAID) as FilledLook["line"]["edges"][]).map((e) => ({ id: e, value: e, label: EDGES_SAID[e] }));   // 四档固定（user 12-14 pinned），不从画风预设里收
  const seen = new Map<string, { value: unknown; names: string[] }>();
  for (const leaf of lookLeaves()) { const v = axisValue(fillTemplate(leaf.look).filled, a), k = JSON.stringify(v); const e = seen.get(k); if (e) e.names.push(leaf.name); else seen.set(k, { value: v, names: [leaf.name] }); }
  return [...seen.values()].map((e, i) => ({ id: `v${i}`, value: e.value, label: `${axisSaid(a, e.value)}（${e.names.slice(0, 2).join("、")}${e.names.length > 2 ? " 等" : ""}）` }));
}
/** 设备填的一块那一格下拉里的第一档：不写自己的值、跟设备。 */
const FOLLOW = "follow";
/** 设备那一格：改过设备填的块之后亮着的那一档（选不了）。 */
const DEVICE_CUSTOM = "custom";
const RESET_DEVICE = "look.followDevice";
/** 模板的名字（「无」那一台叫「不用模板」）。 */
const templateName = (id: string): string => (id === "none" ? "不模拟" : deviceName(id));
/** 画风选择器的钮面：现在的画风不是哪一份现成的。 */
const CUSTOM = "自定义";
/** 存成我的时名字空着用的名字：「我的画风」+ 一个还没用过的数。 */
const DEFAULT_NAME = "我的画风";

export interface ViewSettingsDeps {
  readonly wb: Workbench;
  readonly scene: Guid;
  /** 提示行说一句。 */
  readonly say: (text: string) => void;
  /** 色阶量化曲线这一屏统计出来的推荐值（不量化、还没画 = null）。 */
  readonly suggestedCurve?: () => number | null;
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
  let open = false, page = VIEW_SETTINGS_PAGES[0]!.id, presetName = "";
  /** 展开着的几节（只在这扇窗里记着，不进视图、不进文件；开窗时都折着）。 */
  const unfolded = new Set<string>();
  const look = (): StoredLook => wb.view.get(LOOK, scene);
  /** 填上画风模板之后的那一份（读用；写照旧写 look()）。 */
  const filled = (): FilledLook => fillTemplate(look()).filled;
  const presets = (): readonly LookPreset[] => wb.view.get(LOOK_PRESETS);
  const leaves = new Map<string, Extract<LookEntry, { kind: "leaf" }>>();
  const walk = (es: readonly LookEntry[]): void => { for (const e of es) if (e.kind === "leaf") leaves.set(e.id, e); else walk(e.children); };
  walk(LOOK_TREE);

  const useLook = (l: StoredLook, name: string): void => { wb.view.set(LOOK, l, scene); say(`画风：${name}`); };
  const freeName = (): string => { const taken = new Set(presets().map((p) => p.name)); let n = 1; while (taken.has(`${DEFAULT_NAME} ${n}`)) n++; return `${DEFAULT_NAME} ${n}`; };

  function savePreset(): void {
    const name = presetName.trim() || freeName(), list = presets(), i = list.findIndex((p) => p.name === name), now = look();
    if (i >= 0) { wb.view.set(LOOK_PRESETS, list.map((p, j) => (j === i ? { name, look: now } : p))); say(`「${name}」换成了现在的画风`); }
    else { wb.view.set(LOOK_PRESETS, [...list, { name, look: now }]); say(`存成了「${name}」`); }
    presetName = "";
  }
  function deletePreset(i: number): void {
    const list = presets(), p = list[i];
    if (!p) return;
    wb.view.set(LOOK_PRESETS, list.filter((_, j) => j !== i));
    say(`删掉了「${p.name}」`);
  }

  // ---------- 渲染页 ----------
  /** 画风的选择器：大类一页（页里的子分类是小标题，子子分类接在后面写成「像素 · …」），「我存的」一页。 */
  function lookPicker(now: StoredLook): InteractionSection {
    let current: { id: string; name: string } | null = null;
    const over = overriddenSlots(now), template = now.preset !== undefined ? lookTemplate(now.preset) : null;
    const nodeOf = (e: LookEntry): InteractionPickerNode => {
      if (e.kind === "group") return { id: `look.group.${e.id}`, label: e.name, children: e.children.map(nodeOf) };
      const on = now.preset === e.id && !over.length;   // 跟着这个模板、一格都没改
      if (on && !current) current = { id: `${LEAF}${e.id}`, name: e.name };
      return { id: `${LEAF}${e.id}`, label: e.name, hint: e.note };
    };
    const tree: InteractionPickerNode[] = LOOK_TREE.map(nodeOf);
    const mine = presets().map((p, i) => ({ p, i })).sort((a, b) => a.p.name.localeCompare(b.p.name, "zh"));
    tree.push({ id: `look.group.${MINE_TAB}`, label: "我存的", children: mine.length
      ? mine.map(({ p, i }) => { if (!current && sameValue(p.look, now)) current = { id: `${PRESET}${i}`, name: p.name }; return { id: `${PRESET}${i}`, label: p.name }; })
      : [{ id: "look.mine.none", label: "还没有", disabled: "面板上「存成我的」存一份" }] });
    const cur = current as { id: string; name: string } | null;
    const customHint = template && over.length ? `照「${template.name}」，改过：${over.map((k) => SLOT_LABEL[k]).join("、")}；没改的几格跟着模板`
      : now.preset !== undefined ? `画风模板「${now.preset}」这个程序不认识` : "这一份不跟哪个画风模板（这之前存的文件、或者改过之后存的）：每一格都是文件里写的值";
    return { id: "look", title: null, fields: [], note: null, picker: {
      label: "画风", key: "look", value: cur?.name ?? CUSTOM, current: cur?.id ?? null, tree,
      hint: cur ? `画风：${cur.name}` : customHint,
    }, items: template && over.length ? [{ id: RESET_TEMPLATE, label: `都跟「${template.name}」`, hint: "改过的几格都去掉自己的值，重新跟这个画风模板（屏幕的几块不动）" }] : [] };
  }
  /** 一格下拉：几档照表；现在的值不是哪一档 = 多一档灰着的「文件里的值」，值就是它。 */
  const choiceDef = (label: string, values: readonly { id: string; label: string; hint?: string; group?: string; disabled?: string }[], current: string): OptionDef => ({
    kind: "enum", label, def: values[0]!.id, scope: "doc",
    values: [...values.map((v) => ({ id: v.id, label: v.label, ...(v.hint ? { hint: v.hint } : {}), ...(v.group ? { group: v.group } : {}), ...(v.disabled ? { disabled: v.disabled } : {}) })),
      ...(current === OTHER_CHOICE ? [{ id: OTHER_CHOICE, label: "文件里的值", disabled: "文件里的值不是这几档之一" }] : [])],
  });
  /** 复古屏幕模板（以前叫设备；user 12-10：「设备这个词不精确，应该叫复古屏幕模板」）一格：换一台 = 它填的七块都重新跟它。 */
  function templateSection(stored: StoredLook): InteractionSection {
    const now = fillTemplate(stored).filled, over = overriddenBlocks(stored), known = DEVICES.some((d) => d.id === now.device);
    const devValue = over.length ? DEVICE_CUSTOM : now.device;
    const devices = [
      ...DEVICES.map((d) => ({ id: d.id, label: templateName(d.id), hint: d.note })),
      ...(known ? [] : [{ id: now.device, label: now.device, disabled: "这个程序不认识的模拟屏幕（跟屏幕的几块照「不模拟」画）" }]),
      ...(over.length ? [{ id: DEVICE_CUSTOM, label: "自定义", disabled: `照「${templateName(now.device)}」，改过：${over.map((b) => BLOCK_FIELDS.find((f) => f.block === b)?.label ?? b).join("、")}` }] : []),
    ];
    const devNode = (d: (typeof DEVICES)[number]): InteractionPickerNode => ({ id: `${DEVICE_PICK}${d.id}`, label: templateName(d.id), hint: d.note });
    const tree: InteractionPickerNode[] = [...DEVICES.filter((d) => !d.category).map(devNode),
      ...DEVICE_CATEGORIES.map((c) => ({ id: `device.group.${c.id}`, label: c.name, short: c.short, children: DEVICES.filter((d) => d.category === c.id).map(devNode) }))];
    const devCur = devices.find((d) => d.id === devValue) as { id: string; label: string; hint?: string; disabled?: string } | undefined;
    const sug = curveField(stored).length ? d.suggestedCurve?.() ?? null : null;   // 色阶量化曲线这一屏的推荐值常驻一行（user「最好能显示当前屏幕统计的推荐值？」）
    return { id: "template", title: null, note: sug !== null ? `色阶量化曲线：这一屏推荐 ≈ ${sug.toFixed(2)}（${curveHint(sug)}）` : null, inline: true,   // 模拟屏幕、全屏排一排（user 12-15）
      picker: { label: "模拟屏幕", key: "device", value: devCur?.label ?? devValue, current: known && !over.length ? `${DEVICE_PICK}${now.device}` : null, tree,
        hint: (over.length ? devCur?.disabled : devCur?.hint) ?? "" },
      fields: [
        ...(now.device !== "none" ? [{ group: VIEW_SETTINGS_GROUP, key: SCREEN_FILL_KEY, def: SCREEN_FILL_DEF, value: wb.view.get(SCREEN_FILL, scene) }] : []), ...curveField(stored)],   // 色阶量化曲线和模拟屏幕、全屏排一排（user 12-15）   // 全屏：和画风正交，存在视图的另一格
      items: over.length ? [{ id: RESET_DEVICE, label: `都跟「${templateName(now.device)}」`, hint: "改过的几块都去掉自己的值，重新跟这块模拟屏幕" }] : [] };
  }
  /** 模板填的一块一格：第一档「跟模板（模板现在的值）」，选别的 = 这一块写自己的值。 */
  function blockField(stored: StoredLook, block: string) {
    const now = fillTemplate(stored).filled, f = BLOCK_FIELDS.find((x) => x.block === block)!, fill = deviceFill(now.device) ?? NO_DEVICE;
    const mine = (stored as unknown as Record<string, unknown>)[f.block], cur = mine !== undefined ? blockChoiceOf(f, mine) : FOLLOW;
    const byTemplate = (now as unknown as Record<string, unknown>)[f.block];   // 画风模板写了这一块（像素描边写了像素多大）= 跟模板的值
    const follow = byTemplate !== undefined
      ? { id: FOLLOW, label: `跟画风模板（${describeBlock(f, byTemplate)}）`, hint: "不写自己的值：照画风模板写的，模板改了跟着变" }
      : { id: FOLLOW, label: `跟屏幕（${describeBlock(f, fill[f.block])}）`, hint: "不写自己的值：照模拟屏幕表里这台机器的，表改了跟着变" };
    return { group: VIEW_SETTINGS_GROUP, key: `${BLOCK_KEY}${f.block}`, def: choiceDef(f.label, [follow, ...f.choices], cur), value: cur };
  }
  /** 环境预设一格：第一档「跟画风模板」（模板写的那个，或者模板没写 = 光照、环境、选中的那一套照模板）；选一个 = 这三格都去掉自己的值、跟它。 */
  function envPresetField(stored: StoredLook) {
    const t = stored.preset !== undefined ? lookTemplate(stored.preset) : null, byTemplate = t?.look.environment_preset;
    const follow = { id: FOLLOW, label: byTemplate !== undefined ? `跟画风模板（${environmentName(byTemplate)}）` : "跟画风模板（不用环境预设）", hint: "不写自己的：照画风模板的，模板改了跟着变" };
    const own = stored.environment_preset, cur = own ?? FOLLOW;
    const values = [follow, ...ENVIRONMENTS.map((e) => ({ id: e.id, label: e.name, hint: e.note })), ...(own !== undefined && !ENVIRONMENTS.some((e) => e.id === own) ? [{ id: own, label: own, disabled: "这个程序不认识的环境预设" }] : [])];
    return { group: VIEW_SETTINGS_GROUP, key: ENV_PRESET_KEY, def: choiceDef("环境预设", values, cur), value: cur };
  }
  function axisField(now: FilledLook, a: (typeof AXES)[number]) {
    const cs = axisChoices(a.id), k = JSON.stringify(axisValue(now, a.id)), cur = cs.find((c) => JSON.stringify(c.value) === k)?.id ?? OTHER_CHOICE;
    return { group: VIEW_SETTINGS_GROUP, key: `${AXIS_KEY}${a.id}`, def: choiceDef(a.label, cs, cur), value: cur };
  }
  const ditherField = (now: FilledLook) => { const v = DITHER_CHOICES.some((d) => d.id === now.color.dither) ? now.color.dither : OTHER_CHOICE; return { group: VIEW_SETTINGS_GROUP, key: DITHER_KEY, def: choiceDef("抖动", DITHER_CHOICES, v), value: v }; };
  /** 折起来的一节：折着时标题后面写每格现在的值。 */
  function folded(id: string, title: string, fields: InteractionSection["fields"], rest: Partial<InteractionSection> = {}): InteractionSection {
    const said = (f: InteractionSection["fields"][number]): string => { if (f.def.kind === "bool") return `${f.def.label}${f.value ? "开" : "关"}`; const d = f.def as { values?: readonly { id: string; label: string }[] }; return d.values?.find((v) => v.id === f.value)?.label.replace(/（.*$/, "") ?? String(f.value); };
    return { id, title, fields, items: [], note: null, ...rest, fold: { open: unfolded.has(id), summary: [...new Set(fields.map(said).filter(Boolean))].join(" · ") } };
  }
  /** 渲染页（2026-12-10 照管线分节，user：「渲染这边是不是应该折叠一下。。。太长了」）：
   *  常露 = 画风、模拟屏幕、没照着画的；折着 = 渲染（光照 表面 环境 线）、屏幕（颜色：几档 色板 抖动｜像素化｜效果：面板 像素形状 辉光 残影｜塑料壳）、主题色、存成我的（同日第三轮，user 定的两半和名字）。
   *  先后 = 管线的先后（user 12-10 第十一轮：渲染器 → 颜色和抖动 → 像素 | 屏幕效果、塑料壳）。以后的叠加层（gizmo、overlay 的开关）另开一节。 */
  /** 配色（反射屏才有）：预设 = 存名字、跟着程序的配色表变；改了哪一格颜色 = 颜色写进面板那一块、不再跟预设（自定义）。 */
  function paletteFields(stored: StoredLook): InteractionSection["fields"] {
    const panel = resolveLook(stored).look.screen.panel;
    if (panel.kind !== "reflective_mono" && panel.kind !== "emissive_mono" && panel.kind !== "reflective_color" && panel.kind !== "backlit") return [];
    const own = stored.panel_palette, custom = !own && stored.panel !== undefined;
    const cur = own ?? (custom ? PALETTE_CUSTOM : FOLLOW);
    const values = [
      { id: FOLLOW, label: "跟屏幕", hint: "照模拟屏幕表里这台机器自己的颜色" },
      ...PANEL_PALETTES.filter((p) => p.kind === panel.kind).map((p) => ({ id: p.id, label: p.name, hint: "预设：存的是名字，程序改了这套配色跟着变" })),
      ...(own && !PANEL_PALETTES.some((p) => p.id === own) ? [{ id: own, label: own, disabled: "这个程序不认识的配色（照屏幕自己的颜色画）" }] : []),
      ...(custom ? [{ id: PALETTE_CUSTOM, label: "自定义", disabled: "下面几格颜色是自己填的" }] : []),
    ];
    const colorOf = (k: string): string => k === "dot" && (panel.kind === "reflective_mono" || panel.kind === "emissive_mono") ? (panel.dot ?? panel.off) : String((panel as Record<string, unknown>)[k]);
    return [
      { group: VIEW_SETTINGS_GROUP, key: PALETTE_KEY, def: choiceDef("配色", values, cur), value: cur },
      ...PANEL_COLOR_FIELDS[panel.kind].map(([k, label]) => ({ group: VIEW_SETTINGS_GROUP, key: `${PANEL_COLOR_KEY}${k}`, def: { kind: "color", label, def: colorOf(k), scope: "doc" } as OptionDef, value: colorOf(k) })),
    ];
  }
  /** 字符屏（像素形状按字分格）：一行几个字、几行两格（user 12-14「1602你先就做一个最知名的1602，然后可以配置」）。 */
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
  /** 色阶量化曲线：只在量化的时候露（有档数、色深限制、两色色板）；量化之前对亮度做的伽马，和屏幕面板的伽马不是一回事。 */
  function curveField(stored: StoredLook): InteractionSection["fields"] {
    const c = resolveLook(stored).look.color;
    if (c.levels === null && c.bits_per_channel === null && !(c.palette && c.palette.length >= 2)) return [];
    const g = wb.view.get(QUANT_CURVE, scene), cur = g === "auto" ? "auto" : CURVE_STEPS.includes(g as (typeof CURVE_STEPS)[number]) ? String(g) : OTHER_CHOICE;   // 不在画风里：视图的一格（user 12-15「是和内容有关的调整」）
    const sug = d.suggestedCurve?.() ?? null, sugText = sug === null ? "" : `这一屏推荐 ≈ ${sug.toFixed(2)}（${curveHint(sug)}）`;
    const values = [{ id: "auto", label: sug === null ? "自动" : `自动（现在 ≈ ${sug.toFixed(2)}）`, hint: `每一帧照画面自己挑：两档用大津法挑阈值，多档用亮度的中位数，都让它落到正中间${sugText ? "；" + sugText : ""}` },
      ...CURVE_STEPS.map((g) => ({ id: String(g), label: curveLabel(g), hint: curveHint(g) }))];
    return [{ group: VIEW_SETTINGS_GROUP, key: CURVE_KEY, def: { ...choiceDef("色阶量化曲线", values, cur), ...(sugText ? { hint: sugText } : {}) } as OptionDef, value: cur }];
  }
  function renderPage(): InteractionSection[] {
    const stored = look(), now = fillTemplate(stored).filled, gaps = lookGaps(stored);
    const out: InteractionSection[] = [lookPicker(stored), templateSection(stored)];
    if (gaps.length) out.push({ id: "gaps", title: "没照着画的", fields: [], items: [], note: gaps.join("\n"), warn: true });
    // 主题色：专门改颜色的一节（user 12-10「选中色这个其实就是一个专门编辑色彩的选项…你先把ui框架搭好」）。现在只有选中色。
    const accent = wb.config.get(DISPLAY_GROUP, SELECTION_COLOR);
    const showTextures = { group: VIEW_SETTINGS_GROUP, key: SHOW_TEXTURES_KEY, def: SHOW_TEXTURES_DEF, value: showTexturesOf(now) };   // 紧跟在表面后面（照 Blender 视口着色的开关；只在表面照模型的颜色时有用）
    const showOverlays = { group: VIEW_SETTINGS_GROUP, key: SHOW_OVERLAYS_KEY, def: SHOW_OVERLAYS_DEF, value: wb.view.get(SHOW_OVERLAYS, scene) };
    const es = now.line.edge_style, crease: InteractionSection["fields"] = es.kind === "pixel_outline" && now.line.edges !== "none" && now.line.edges !== "silhouette"
      ? [{ group: VIEW_SETTINGS_GROUP, key: CREASE_KEY, def: { kind: "number", label: "结构线的角度（°）", def: CREASE_BEFORE_2_8, min: 0, max: 90, step: 1, scope: "doc" } as OptionDef, value: es.crease_deg ?? CREASE_BEFORE_2_8 }] : [];   // 紧跟在怎么画线后面
    const lineColor: InteractionSection["fields"] = es.kind === "line_art" && now.line.edges !== "none"   // 线稿的颜色（2026-12-15）：轮廓和结构线一个颜色
      ? [{ group: VIEW_SETTINGS_GROUP, key: LINE_COLOR_KEY, def: { kind: "color", label: "线的颜色", def: es.color ?? LINE_ART_BEFORE_2_14, scope: "doc" } as OptionDef, value: es.color ?? LINE_ART_BEFORE_2_14 }] : [];
    // 环境从渲染里拆出来（user 12-15「环境从渲染里面拆出来」）：环境预设 + 它填的光照、环境两条轴；选中的那一套在「主题色」那一节
    out.push(folded("environment", "环境", [envPresetField(stored), axisField(now, AXES.find((a) => a.id === "lighting")!), axisField(now, AXES.find((a) => a.id === "environment")!)]));
    out.push(folded("render", "渲染", [showOverlays, ...AXES.filter((a) => a.id !== "palette" && a.id !== "lighting" && a.id !== "environment").flatMap((a): InteractionSection["fields"] => a.id === "surface" ? [axisField(now, a), showTextures] : a.id === "edge_style" ? [axisField(now, a), ...lineColor, ...crease] : [axisField(now, a)])]));
    // 屏幕 = 一块屏的事（user 12-10：「屏幕？因为我们主观上就是一块屏？」「不管是壳还是发色数都是一块屏，然后里面有子话题是可以的」）：一个折叠组，展开 = 四个小话题（只有标题、不单独折）
    // 只有一格的小话题不写小标题（那一格的标签就是它）
    const topics: readonly (readonly [string, string | null, InteractionSection["fields"]])[] = [
      ["screen-color", "颜色", [blockField(stored, "tones"), axisField(now, AXES.find((a) => a.id === "palette")!), ditherField(now)]],
      ["screen-pixel", null, [blockField(stored, "pixel"), ...charFields(stored)]],
      ["screen-panel", "效果", ["panel", "cell", "bloom", "ghost_seconds"].map((b) => blockField(stored, b))],
      ["screen-palette", "配色", paletteFields(stored)],
      ["screen-shell", null, [blockField(stored, "shell")]],
    ];
    const screen = folded("screen", "屏幕", topics.flatMap((t) => t[2]));
    out.push({ ...screen, fields: [] });
    if (screen.fold!.open) for (const [id, title, fields] of topics) out.push({ id, title, fields, items: [], note: null, sub: true });
    out.push(folded("theme", "主题色", [{ group: DISPLAY_GROUP, key: SELECTION_COLOR, def: SELECTION_COLOR_DEF, value: accent }],
      { note: now.marks.keep ? "这个画风的选中色是它自己的一部分，选中色不换它" : null }));
    const mineNow = presets().findIndex((p) => sameValue(p.look, stored));
    const save = folded("save", "存成我的", [{ group: VIEW_SETTINGS_GROUP, key: NAME_KEY, def: { kind: "text", label: "名字", placeholder: freeName() }, value: presetName }],
      { items: [{ id: SAVE_PRESET, label: "存成我的", hint: "把现在的画风存进这一份文件（同名的换掉）" },
        ...(mineNow >= 0 ? [{ id: `${DELETE_PRESET}${mineNow}`, label: `删掉「${presets()[mineNow]!.name}」`, icon: "trash-can", hint: "从「我存的」里删掉现在这一份（画面不变）" }] : [])] });
    out.push({ ...save, fold: { open: save.fold!.open, summary: mineNow >= 0 ? `现在是「${presets()[mineNow]!.name}」` : "" } });
    return out;
  }
  // ---------- 单位页 ----------
  const UNIT_ITEMS: readonly InteractionActionItem[] = [
    { id: "units.system", label: "单位制", hint: "公制、英制……", disabled: NOT_YET },
    { id: "units.gridPlane", label: "栅格面", hint: "地面的网格画在哪个面上", disabled: NOT_YET },
    { id: "units.scaleRef", label: "尺度参考", hint: "拿熟悉的东西对照现在看到的大小", disabled: NOT_YET },
  ];
  const unitsPage = (): InteractionSection[] => [{ id: "units", title: "单位", fields: [], items: UNIT_ITEMS, note: null }];

  return {
    display() {
      const xrayOn = wb.view.get(XRAY, scene);
      return {
        xray: { id: VIEW_XRAY, label: "X 光", icon: "xray", hint: "被挡住的边也淡淡地画出来（Alt+Z）", ...(xrayOn ? { state: "on" as const } : {}) },
        button: { id: VIEW_SETTINGS_WINDOW, label: "视图设置", icon: "view-settings", ...(open ? { state: "on" as const } : {}) },
        window: open ? { page, sections: page === "units" ? unitsPage() : renderPage() } : null,
      };
    },
    act(id) {
      if (id === VIEW_XRAY) { const on = !wb.view.get(XRAY, scene); wb.view.set(XRAY, on, scene); say(on ? "X 光：开" : "X 光：关"); return true; }
      if (id === VIEW_SETTINGS_WINDOW) { open = !open; return true; }
      if (id.startsWith(DEVICE_PICK)) { const d = DEVICES.find((x) => x.id === id.slice(DEVICE_PICK.length)); if (d) { wb.view.set(LOOK, { ...followDevice(look()), device: d.id }, scene); say(`模拟屏幕：${templateName(d.id)}`); } return true; }   // 换一台：它填的七块都重新跟它
      if (id.startsWith(LEAF)) { const l = leaves.get(id.slice(LEAF.length)); if (l) useLook({ preset: l.id }, l.name); return true; }   // 只写模板的名字：跟着模板
      if (id === RESET_TEMPLATE) { const now = look(), t = now.preset !== undefined ? lookTemplate(now.preset) : null; if (t) { wb.view.set(LOOK, followTemplate(now), scene); say(`画风：都跟「${t.name}」`); } return true; }
      if (id.startsWith(PRESET)) { const p = presets()[Number(id.slice(PRESET.length))]; if (p) useLook(p.look, p.name); return true; }
      if (id.startsWith(DELETE_PRESET)) { deletePreset(Number(id.slice(DELETE_PRESET.length))); return true; }
      if (id === SAVE_PRESET) { savePreset(); return true; }
      if (id === RESET_DEVICE) { wb.view.set(LOOK, followDevice(look()), scene); say(`模拟屏幕：都跟「${templateName(filled().device)}」`); return true; }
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
      if (key === PALETTE_KEY) {
        const now = look();
        if (value === FOLLOW) { wb.view.set(LOOK, followDevice(now, ["panel"]), scene); say("配色：跟屏幕"); return true; }
        const p = PANEL_PALETTES.find((x) => x.id === value);
        if (p) { wb.view.set(LOOK, { ...now, panel_palette: p.id }, scene); say(`配色：${p.name}`); }
        return true;
      }
      if (key.startsWith(PANEL_COLOR_KEY) && typeof value === "string") {   // 自己填一格颜色 = 面板那一块写上现在的颜色（改了这一格），去掉预设的名字
        const now = look(), panel = resolveLook(now).look.screen.panel, k = key.slice(PANEL_COLOR_KEY.length);
        if (panel.kind !== "reflective_mono" && panel.kind !== "emissive_mono" && panel.kind !== "reflective_color" && panel.kind !== "backlit") return true;
        const o: Record<string, unknown> = { ...now, panel: { ...panel, [k]: value } };
        delete o.panel_palette;
        wb.view.set(LOOK, o as unknown as StoredLook, scene); say("配色：自定义"); return true;
      }
      if ((key === CHAR_COLS_KEY || key === CHAR_ROWS_KEY) && typeof value === "number") {   // 字符屏换字数 = 像素那一块写上新的点数（别的照现在的）
        const now = look(), L = resolveLook(now).look, c = L.screen.cell, p = L.pixel;
        if (c.shape !== "char" || p.mode !== "fixed") return true;
        const n = Math.max(1, Math.round(value));
        const width = key === CHAR_COLS_KEY ? n * (c.char_w + 1) - 1 : p.width, height = key === CHAR_ROWS_KEY ? n * (c.char_h + 1) - 1 : p.height;
        wb.view.set(LOOK, { ...now, pixel: { mode: "fixed", width, height, pixel_size: p.pixel_size, pixel_aspect: p.pixel_aspect } } as StoredLook, scene);
        say(`字符屏：${Math.round((width + 1) / (c.char_w + 1))} × ${Math.round((height + 1) / (c.char_h + 1))} 个字`); return true;
      }
      if (key === LINE_COLOR_KEY && typeof value === "string") {   // 线稿的颜色：写进线那一格（这一格从此不跟画风模板）
        const l = filled().line;
        if (l.edge_style.kind !== "line_art") return true;
        wb.view.set(LOOK, { ...look(), line: { ...l, edge_style: { kind: "line_art", color: value } } }, scene); say(`线的颜色：${value}`); return true;
      }
      if (key === CREASE_KEY && typeof value === "number") {   // 结构线的角度：写进线那一格（这一格从此不跟画风模板）
        const l = filled().line;
        if (l.edge_style.kind !== "pixel_outline") return true;
        const deg = Math.max(0, Math.min(90, value));
        wb.view.set(LOOK, { ...look(), line: { ...l, edge_style: { ...l.edge_style, crease_deg: deg } } }, scene); say(`结构线的角度：${deg}°`); return true;
      }
      if (key === SHOW_OVERLAYS_KEY) { const on = value === true; wb.view.set(SHOW_OVERLAYS, on, scene); say(on ? "叠加层：开" : "叠加层：关"); return true; }
      if (key === CURVE_KEY && typeof value === "string") {   // 视图里和画风正交的一格（2026-12-15）
        const g = value === "auto" ? "auto" as const : Number(value);
        if (g !== "auto" && !(g > 0)) return true;
        wb.view.set(QUANT_CURVE, g, scene);   // 视图的一格，不进画风
        say(`色阶量化曲线：${g === "auto" ? "自动" : curveLabel(g)}`); return true;
      }
      if (key === SCREEN_FILL_KEY) { const on = value === true; wb.view.set(SCREEN_FILL, on, scene); say(on ? "全屏：开" : "全屏：关"); return true; }
      if (key === SHOW_TEXTURES_KEY) { const on = value === true; wb.view.set(LOOK, { ...look(), surface: { ...filled().surface, show_textures: on } }, scene); say(on ? "显示贴图：开" : "显示贴图：关"); return true; }
      if (key === DEVICE_KEY) {   // 换一台设备：设备填的七块都重新跟它（别的格不动）
        const d = DEVICES.find((x) => x.id === value);
        if (d) { wb.view.set(LOOK, { ...followDevice(look()), device: d.id }, scene); say(`模拟屏幕：${templateName(d.id)}`); }
        return true;
      }
      if (key === DITHER_KEY) {
        const d = DITHER_CHOICES.find((x) => x.id === value);
        if (d) { wb.view.set(LOOK, { ...look(), color: { ...filled().color, dither: d.id as FilledLook["color"]["dither"] } }, scene); say(`抖动：${d.label}`); }
        return true;
      }
      if (key === ENV_PRESET_KEY && typeof value === "string") {   // 换环境预设：光照、环境、选中的那一套都去掉自己的值、跟它；跟画风模板 = 名字也去掉
        const o: Record<string, unknown> = { ...look() };
        for (const b of ENV_BLOCKS) delete o[b];
        if (value === FOLLOW) delete o.environment_preset; else if (ENVIRONMENTS.some((e) => e.id === value)) o.environment_preset = value; else return true;
        wb.view.set(LOOK, o as unknown as StoredLook, scene); say(value === FOLLOW ? "环境预设：跟画风模板" : `环境预设：${environmentName(value)}`); return true;
      }
      if (key.startsWith(AXIS_KEY)) {   // 前一半的一条轴：换成那一档的值、写进文件（这一格从此不跟画风模板，画风那一格变「自定义」）
        const a = AXES.find((x) => x.id === key.slice(AXIS_KEY.length)), c = a ? axisChoices(a.id).find((x) => x.id === value) : undefined;
        if (a && c) { wb.view.set(LOOK, withAxis(look(), filled(), a.id, c.value), scene); say(`${a.label}：${axisSaid(a.id, c.value)}`); }
        return true;
      }
      if (key.startsWith(BLOCK_KEY)) {   // 设备填的一块：跟设备 = 去掉自己的值；别的 = 写上这一档的值
        const f = BLOCK_FIELDS.find((x) => x.block === key.slice(BLOCK_KEY.length)), now = look();
        if (!f || !DEVICE_BLOCKS.includes(f.block)) return true;
        if (value === FOLLOW) { wb.view.set(LOOK, followDevice(now, [f.block]), scene); say(`${f.label}：跟屏幕`); return true; }
        const c = f.choices.find((x) => x.id === value);
        if (c) { wb.view.set(LOOK, { ...now, [f.block]: c.value } as StoredLook, scene); say(`${f.label}：${c.label}`); }
        return true;
      }
      return true;
    },
  };
}
