// src/user-space/interaction/view-settings.ts —— 视图设置：右上角的 X 光钮、视图设置钮、视图设置那扇窗里每一项做什么、写到哪（display.viewSettings ↔ 工作台）。
// created 2026-12-10 by Claude Opus 5.5（画风工单第 3 刀；user：「开worktree做，做好合」；范围 = 工单第 3 刀那一行，12-10 验收第 2 刀时改过）。
//
// 窗里两页：
//   · 渲染：
//     ① 画风：一个选择器（2026-12-10 改，user「画风应该是下拉而不是占用一大堆panel空间」「按了出tabs，然后是一个文本框，如果你换了就会变成自定义」）：
//        钮面 = 现在的画风名，和哪一份都不一样 = 「自定义」；点开 = 带分页的菜单，大类一页（入口树 src/look/tree.ts，子分类是小标题），「我存的」一页（视图的 look_presets）。
//        点一片叶子 / 存的一份 = 把视图的 look（这个编辑器场景的那一份）整份换成它的值（文件里只存轴的值，不记「来自哪片叶子」；user 12-09）。
//     ② 像素、屏幕两格（这两条轴在引擎里和别的独立）：几档在 src/look/choices.ts；文件里的值不是哪一档 = 下拉里多一档「文件里的值」灰着。
//     ③ 没照着画的：照 lookGaps()（引擎的规矩，src/minccino/recipe/compile.ts）一样一句；都照着画了 = 这一节不出现。
//     ④ 存成我的：名字一格 + 一颗钮；名字空着 = 「我的画风 N」。同名的 = 换成现在的值（说一句）。现在的就是我存的某一份 = 多一颗「删掉「它」」。
//     ⑤ 选中色：配置里住本机那一家的一格（配置组 display 的 selection_color），总接线照它整组换掉画风写明的那一套；画风标了 keep 的（1-bit、Tron）不换，这里写一句。
//   · 单位：单位制、栅格面、尺度参考摆出来、灰着（「还没接」）；吸附长度不放（工单第 3 刀）。
// X 光：视图里的一格（子模块 xray），按编辑器场景各记一份；开 = 派生数据「选中的标记」给画着的每份摆放打被挡住的边的标记（总接线递），渲染引擎不认识 X 光。
//   拾取没跟着透过去（老程序 X 光下能点中被挡住的边，新程序的工具底座还没接这一样）。
// 不做的（工单第 3 刀）：逐条轴展开来改、降档的口。窗开没开、开着哪一页只在这里记着（不进视图、不进文件）。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { LOOK, LOOK_PRESETS, XRAY } from "../workbench/keys.ts";
import { DISPLAY_GROUP, SELECTION_COLOR, SELECTION_COLOR_DEF } from "../workbench/config-groups.ts";
import { LOOK_TREE, type LookEntry } from "../../look/tree.ts";
import { lookGaps, type Look, type LookPreset } from "../../look/check.ts";
import { OTHER_CHOICE, PIXEL_CHOICES, SCREEN_CHOICES, pixelChoiceOf, sameValue, screenChoiceOf } from "../../look/choices.ts";
import type { OptionDef, OptionValue } from "../../controller/tool-options.ts";
import {
  VIEW_SETTINGS_GROUP, VIEW_SETTINGS_PAGES, VIEW_SETTINGS_PAGE_KEY, VIEW_SETTINGS_WINDOW, VIEW_XRAY,
  type InteractionActionItem, type ViewSettingsDisplay, type ViewSettingsSection,
} from "./ui-interface.ts";

const LEAF = "look.leaf:", PRESET = "look.preset:", DELETE_PRESET = "look.deletePreset:", SAVE_PRESET = "look.savePreset";
const NOT_YET = "还没接";
const NAME_KEY = "presetName", PIXEL_KEY = "pixel", SCREEN_KEY = "screen", MINE_TAB = "mine";
/** 画风选择器的钮面：现在的画风不是哪一份现成的。 */
const CUSTOM = "自定义";
/** 存成我的时名字空着用的名字：「我的画风」+ 一个还没用过的数。 */
const DEFAULT_NAME = "我的画风";

export interface ViewSettingsDeps {
  readonly wb: Workbench;
  readonly scene: Guid;
  /** 提示行说一句。 */
  readonly say: (text: string) => void;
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
  const look = (): Look => wb.view.get(LOOK, scene);
  const presets = (): readonly LookPreset[] => wb.view.get(LOOK_PRESETS);
  const leaves = new Map<string, Extract<LookEntry, { kind: "leaf" }>>();
  const walk = (es: readonly LookEntry[]): void => { for (const e of es) if (e.kind === "leaf") leaves.set(e.id, e); else walk(e.children); };
  walk(LOOK_TREE);

  const useLook = (l: Look, name: string): void => { wb.view.set(LOOK, l, scene); say(`画风：${name}`); };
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
  function lookPicker(now: Look): ViewSettingsSection {
    const tabs: { id: string; label: string }[] = [], items: { item: InteractionActionItem; tab: string; heading?: string }[] = [];
    let current: { name: string; tab: string } | null = null;
    const walkTab = (tab: string, es: readonly LookEntry[], path: string): void => {
      let first = true;
      for (const e of es) {
        if (e.kind === "group") { walkTab(tab, e.children, path ? `${path} · ${e.name}` : e.name); first = true; continue; }
        const on = sameValue(e.look, now);
        if (on && !current) current = { name: e.name, tab };
        items.push({ item: { id: `${LEAF}${e.id}`, label: e.name, hint: e.note, ...(on ? { state: "on" as const } : {}) }, tab, ...(first && path ? { heading: path } : {}) });
        first = false;
      }
    };
    for (const e of LOOK_TREE) {
      if (e.kind === "leaf") { tabs.length || tabs.push({ id: "top", label: "画风" }); walkTab("top", [e], ""); continue; }
      tabs.push({ id: e.id, label: e.name }); walkTab(e.id, e.children, "");
    }
    tabs.push({ id: MINE_TAB, label: "我存的" });
    const mine = presets().map((p, i) => ({ p, i })).sort((a, b) => a.p.name.localeCompare(b.p.name, "zh"));
    if (!mine.length) items.push({ item: { id: "look.mine.none", label: "还没有", disabled: "面板上「存成我的」存一份" }, tab: MINE_TAB });
    for (const { p, i } of mine) {
      const on = sameValue(p.look, now);
      if (on && !current) current = { name: p.name, tab: MINE_TAB };
      items.push({ item: { id: `${PRESET}${i}`, label: p.name, ...(on ? { state: "on" as const } : {}) }, tab: MINE_TAB });
    }
    const cur = current as { name: string; tab: string } | null;
    return { id: "look", title: null, fields: [], items: [], note: null, picker: {
      label: "画风", value: cur?.name ?? CUSTOM, tab: cur?.tab ?? tabs[0]!.id, tabs, items,
      hint: cur ? `画风：${cur.name}` : "现在的画风不是哪一份现成的（改过像素、屏幕，或者文件里存的值）",
    } };
  }
  /** 像素、屏幕的下拉：几档照表；文件里的值不是哪一档 = 多一档灰着的「文件里的值」，值就是它。 */
  const choiceDef = (label: string, values: readonly { id: string; label: string; hint?: string; group?: string }[], current: string): OptionDef => ({
    kind: "enum", label, def: values[0]!.id, scope: "doc",
    values: [...values.map((v) => ({ id: v.id, label: v.label, ...(v.hint ? { hint: v.hint } : {}), ...(v.group ? { group: v.group } : {}) })), ...(current === OTHER_CHOICE ? [{ id: OTHER_CHOICE, label: "文件里的值", disabled: "文件里的值不是这几档之一（这一期面板只放这几档）" }] : [])],
  });
  function renderPage(): ViewSettingsSection[] {
    const now = look(), px = pixelChoiceOf(now), sc = screenChoiceOf(now), gaps = lookGaps(now);
    const out: ViewSettingsSection[] = [lookPicker(now)];
    out.push({ id: "pixelScreen", title: null, items: [], note: null, fields: [
      { group: VIEW_SETTINGS_GROUP, key: PIXEL_KEY, def: choiceDef("像素", PIXEL_CHOICES, px), value: px },
      { group: VIEW_SETTINGS_GROUP, key: SCREEN_KEY, def: choiceDef("屏幕", SCREEN_CHOICES, sc), value: sc },
    ] });
    if (gaps.length) out.push({ id: "gaps", title: "没照着画的", fields: [], items: [], note: gaps.join("\n"), warn: true });
    const mineNow = presets().findIndex((p) => sameValue(p.look, now));
    out.push({ id: "save", title: "存成我的", note: null,
      fields: [{ group: VIEW_SETTINGS_GROUP, key: NAME_KEY, def: { kind: "text", label: "名字", placeholder: freeName() }, value: presetName }],
      items: [{ id: SAVE_PRESET, label: "存成我的", hint: "把现在的画风存进这一份文件（同名的换掉）" },
        ...(mineNow >= 0 ? [{ id: `${DELETE_PRESET}${mineNow}`, label: `删掉「${presets()[mineNow]!.name}」`, icon: "trash-can", hint: "从「我存的」里删掉现在这一份（画面不变）" }] : [])] });
    const accent = wb.config.get(DISPLAY_GROUP, SELECTION_COLOR);
    out.push({ id: "accent", title: null, items: [],
      fields: [{ group: DISPLAY_GROUP, key: SELECTION_COLOR, def: SELECTION_COLOR_DEF, value: accent }],
      note: now.marks.keep ? "这个画风的选中色是它自己的一部分，选中色不换它" : null });
    return out;
  }
  // ---------- 单位页 ----------
  const UNIT_ITEMS: readonly InteractionActionItem[] = [
    { id: "units.system", label: "单位制", hint: "公制、英制……", disabled: NOT_YET },
    { id: "units.gridPlane", label: "栅格面", hint: "地面的网格画在哪个面上", disabled: NOT_YET },
    { id: "units.scaleRef", label: "尺度参考", hint: "拿熟悉的东西对照现在看到的大小", disabled: NOT_YET },
  ];
  const unitsPage = (): ViewSettingsSection[] => [{ id: "units", title: "单位", fields: [], items: UNIT_ITEMS, note: null }];

  return {
    display() {
      const xrayOn = wb.view.get(XRAY, scene);
      return {
        xray: { id: VIEW_XRAY, label: "X 光", icon: "xray", hint: "被挡住的边也淡淡地画出来（Alt+Z）", ...(xrayOn ? { state: "on" as const } : {}) },
        button: { id: VIEW_SETTINGS_WINDOW, label: "视图设置", icon: "sliders", ...(open ? { state: "on" as const } : {}) },
        window: open ? { page, sections: page === "units" ? unitsPage() : renderPage() } : null,
      };
    },
    act(id) {
      if (id === VIEW_XRAY) { const on = !wb.view.get(XRAY, scene); wb.view.set(XRAY, on, scene); say(on ? "X 光：开" : "X 光：关"); return true; }
      if (id === VIEW_SETTINGS_WINDOW) { open = !open; return true; }
      if (id.startsWith(LEAF)) { const l = leaves.get(id.slice(LEAF.length)); if (l) useLook(l.look, l.name); return true; }
      if (id.startsWith(PRESET)) { const p = presets()[Number(id.slice(PRESET.length))]; if (p) useLook(p.look, p.name); return true; }
      if (id.startsWith(DELETE_PRESET)) { deletePreset(Number(id.slice(DELETE_PRESET.length))); return true; }
      if (id === SAVE_PRESET) { savePreset(); return true; }
      if (id.startsWith("look.group:") || id === "look.mine.none") return true;   // 小标题、「还没有」：点了不做事
      if (UNIT_ITEMS.some((u) => u.id === id)) { say(`${UNIT_ITEMS.find((u) => u.id === id)!.label}：${NOT_YET}`); return true; }
      return false;
    },
    set(group, key, value) {
      if (group === DISPLAY_GROUP && key === SELECTION_COLOR) { wb.config.set(group, key, value); return true; }
      if (group !== VIEW_SETTINGS_GROUP) return false;
      if (key === VIEW_SETTINGS_PAGE_KEY) { if (VIEW_SETTINGS_PAGES.some((p) => p.id === value)) page = String(value); return true; }
      if (key === NAME_KEY) { presetName = String(value); return true; }
      if (key === PIXEL_KEY) { const c = PIXEL_CHOICES.find((x) => x.id === value); if (c) { wb.view.set(LOOK, { ...look(), pixel: c.value }, scene); say(`像素：${c.label}`); } return true; }
      if (key === SCREEN_KEY) { const c = SCREEN_CHOICES.find((x) => x.id === value); if (c) { wb.view.set(LOOK, { ...look(), screen: c.value }, scene); say(`屏幕：${c.label}`); } return true; }
      return true;
    },
  };
}
