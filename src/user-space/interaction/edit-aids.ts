// src/user-space/interaction/edit-aids.ts —— 编辑辅助：哪个开关管画面上的哪几族，一张表；几个开关合成只在这里。
// created 2026-12-16 by Claude Opus 5.5（画风和 UX 之间的接口工单第 7 刀）。
// 编辑辅助 = 编辑器专用的东西画不画、被挡住的画不画，住工作台的视图，不进画风的值（user 12-16：「这些东西我觉得都归视图你的编辑辅助和 X 光是同一家」「他们不进画风的任何一节，只是画风我们接得住它」）。
// 开关三个：
//   · 模式（AppState 的 mode）：改像素的模式不画编辑拓扑用的那几族（user 12-14「「编辑线画不画」只有一处：由模式决定」）。
//   · 叠加层（视图的 overlays）= user 12-16 说的「叠加层的总开关」「只看成品」：关 = 编辑器专用的全部不画，只剩画风画出来的。不另立一颗。
//   · X 光（视图的 xray）：被挡住的线也画、被挡住的也拾得到。只管被挡住的那一段，不管一族画不画；所以叠加层关着时它照旧管内容自己的线。
// 一族画出来 = 模式不关它，并且叠加层不关它。
// 这里只说画不画、淡不淡；淡成什么样、什么颜色归画风的函数（src/look/ux/answer.ts）。
// 词表加一个词 = WORD_FAMILY 加一行（漏了编译不过）；加一个模式 = MODE_HIDES 加一行；加一个开关（网格和坐标轴单独一颗，user 说不急）= 加一张「关着时哪几族不画」、在 compose 里并进来。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { UxWord } from "../../look/ux/words.ts";
import type { Workbench } from "../workbench/index.ts";
import { MODE, SHOW_OVERLAYS, XRAY, type EditMode } from "../workbench/keys.ts";

/** 族。前五族是词表里的词；后两族不经词表，是渲染引擎一帧输入上的两格（网格和三色轴、内容自己的线）。 */
export type EditAidFamily = "edit_overlay" | "element_selection" | "part_selection" | "outside" | "interaction_marks" | "grid_and_axes" | "look_lines";

/** 每个词归哪一族。 */
const WORD_FAMILY: { readonly [w in UxWord]: EditAidFamily } = {
  edit_edge: "edit_overlay", soft_edge: "edit_overlay", edit_point: "edit_overlay",                                                        // 正在编辑的那一层的编辑线、软边淡线、全部点
  selected: "element_selection", active: "element_selection", hover: "element_selection", scrub: "element_selection", warn: "element_selection",   // 点、边、面的选区和标记
  selection_box: "part_selection", layer_box: "part_selection",                                                                            // 选中的部件、打开的组件的外框
  outside: "outside",                                                                                                                      // 打开着一个组件时外面变淡
  preselect: "interaction_marks", pick: "interaction_marks", remove: "interaction_marks", gizmo: "interaction_marks", snap: "interaction_marks", lock_axis: "interaction_marks", area_select: "interaction_marks",   // 手上的工具正在说的话
};

/** 这个模式里不画哪几族。绘制：编辑拓扑用的不画；选中的部件的外框照画——绘制里的选择只用来选部件、进出层级，选着哪一个要看得见。 */
const MODE_HIDES: { readonly [m in EditMode]: readonly EditAidFamily[] } = {
  freeform: [],
  paint: ["edit_overlay", "element_selection", "outside"],
};
/** 叠加层关着时不画哪几族：画风自己的线之外全部。 */
const OVERLAYS_OFF_HIDES: readonly EditAidFamily[] = ["edit_overlay", "element_selection", "part_selection", "outside", "interaction_marks", "grid_and_axes"];
/** X 光开着时，哪几族的线被挡住的那一段也画。别的不跟：把手本来就不被挡，预选、外框只说看得见的那一段。 */
const XRAY_REVEALS: readonly EditAidFamily[] = ["edit_overlay", "element_selection", "look_lines"];

/** 这一刻三个开关的样子。 */
export interface EditAidSwitches { readonly mode: EditMode; readonly overlays: boolean; readonly xray: boolean }
/** 合成的结果。同一组开关交回同一个对象。 */
export interface EditAids {
  /** 这个词这一刻画不画。 */
  readonly draws: (word: UxWord) => boolean;
  /** 网格和三色轴画不画。 */
  readonly grid: boolean;
  /** 哪些词的线被挡住的那一段也画（怎么淡归画风的函数）。 */
  readonly reveals_occluded: readonly UxWord[];
  /** 内容自己的线被挡住的那一段画不画。 */
  readonly occluded_look_lines: boolean;
  /** 被挡住的拾不拾得到。 */
  readonly picks_occluded: boolean;
}

function compose(s: EditAidSwitches): EditAids {
  const hidden = new Set<EditAidFamily>([...MODE_HIDES[s.mode], ...(s.overlays ? [] : OVERLAYS_OFF_HIDES)]), revealed = new Set<EditAidFamily>(s.xray ? XRAY_REVEALS : []);
  return Object.freeze({
    draws: (word: UxWord) => !hidden.has(WORD_FAMILY[word]),
    grid: !hidden.has("grid_and_axes"),
    reveals_occluded: Object.freeze((Object.keys(WORD_FAMILY) as UxWord[]).filter((w) => revealed.has(WORD_FAMILY[w]))),
    occluded_look_lines: revealed.has("look_lines"),
    picks_occluded: s.xray,
  });
}
const composed = new Map<string, EditAids>();
/** 三个开关 → 编辑辅助。 */
export function editAids(s: EditAidSwitches): EditAids {
  const key = `${s.mode}|${s.overlays}|${s.xray}`;
  let a = composed.get(key);
  if (!a) composed.set(key, (a = compose(s)));
  return a;
}
/** 工作台这一刻的编辑辅助（按编辑器场景）。叠加层、X 光两格只在这里读成「管什么」；别处读它们只为了拨开关、显示开没开（view-settings.ts）。 */
export const readEditAids = (wb: Workbench, scene: Guid): EditAids => editAids({ mode: wb.appState.get(MODE, scene), overlays: wb.view.get(SHOW_OVERLAYS, scene), xray: wb.view.get(XRAY, scene) });
