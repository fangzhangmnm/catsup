// src/user-space/interaction/mode-bar.ts —— 顶栏地址树里的模式下拉（绘制工单第 22 刀）。
// created 2026-12-12 by Claude Opus 5.5。设计 = ai-docs/20261209-paint-workorder.md 第四节「第 22 刀」：
//   顶栏 = 地址树（层级 → 物体 → 模式 → 右键；user 12-12）。模式住工作台的 AppState（mode），换模式是写工作台，不是命令、不进撤销、不算改过文档。
// 2026-12-14（绘制工单第 33 刀）：paint target 那一格拿掉了——paint target 改由大纲窗的图层页点着的 image 定（lists/paint-layers.ts），
//   自动 / 手动 UV 的披露挪到工具仪表盘上一格只读的读数（paint-uv-readout.ts）。
// 每样知识的主人：有哪几个模式、存着的样子 = 工作台的键（../workbench/keys.ts 的 MODE、EDIT_MODES）；这个文件只把它排成一格给界面、把点了的那一项写回工作台。
import { englishUI, uiText } from "../../controller/ui-language.ts";
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Workbench } from "../workbench/index.ts";
import { EDIT_MODES, MODE, type EditMode } from "../workbench/keys.ts";
import { MODE_ITEM, type ModeDisplay } from "./ui-interface.ts";

/** 每个模式给人看的名字和图标。 */
/** tool = 进这个模式拿哪一把（user 12-13「每个模式进去是选默认（鼠标，画笔），而不是记上次工具」）。 */
/** 这个模式里画面上不画哪几族（编辑线、选区的标记……）不在这里，在编辑辅助的表里：./edit-aids.ts 的 MODE_HIDES（2026-12-16，接口工单第 7 刀）。 */
/** picksOwnElements = 这个模式里拾取（点选、预选、框选）拾不拾正在编辑的这一层自己的点、边、面：自由建模拾；绘制不拾，绘制里的选择只用来层级导航
 *  （选部件、双击进出；user 12-14「现在选择只是用来层级导航的，等以后做了face mask的时候再加图元的选择」）。组装的那一处照它递给工具的底座。 */
export const MODE_FACES: { readonly [m in EditMode]: { readonly label: string; readonly icon: string; readonly tip: string; readonly tool: string; readonly picksOwnElements: boolean } } = {
  freeform: { label: uiText("自由建模", "Freeform"), icon: "kind-mesh", tip: uiText("点、边、面", "Vertices, edges and faces"), tool: "select", picksOwnElements: true },
  paint: { label: uiText("绘制", "Paint"), icon: "pencil", tip: uiText("在模型上画：画笔画在大纲窗图层页点着的那一层", "Paint directly on the active layer of your model"), tool: "paint_pen", picksOwnElements: false },
};
/** 进模式时这一刻用不了默认那一把（工具的前提不满足，比如这一层没有画布）时拿的那一把（user 12-14：进绘制模式红叉的笔不好看，「还是默认还是选择工具」）。 */
export const TOOL_WHEN_DEFAULT_BLOCKED = "select";
/** 进模式 m 拿哪一把：默认那一把，它的前提这一刻不满足 = 选择。判断只经工具的底座问工具类型声明的前提（ToolBase.premise），不另写一份。
 *  只管进模式那一下；进了模式之后在层级里走到有画布的部件，手上的工具不跟着换（自动只许拦，不许替人管）。 */
export function toolOnEntering(m: EditMode, premise: (tool: string) => unknown): string {
  const t = MODE_FACES[m].tool;
  return premise(t) === null ? t : TOOL_WHEN_DEFAULT_BLOCKED;
}

export interface ModeBarDeps {
  readonly wb: Workbench;
  readonly scene: Guid;
  say(text: string): void;
  /** 拿起一把模式工具（和左栏点的同一个口）。 */
  pickTool(id: string): void;
  /** 一把工具这一刻的前提（工具的底座的 premise）：null = 用得了。 */
  premise(id: string): unknown;
}
export interface ModeBar {
  mode(): ModeDisplay;
  /** 点了一项。不是这一格的 = false。 */
  act(id: string): boolean;
}

export function openModeBar(d: ModeBarDeps): ModeBar {
  const { wb, scene } = d;
  const modeNow = (): EditMode => wb.appState.get(MODE, scene);

  return {
    mode: () => {
      const now = modeNow(), f = MODE_FACES[now];
      return { label: f.label, icon: f.icon, items: EDIT_MODES.map((m) => ({ id: MODE_ITEM + m, label: MODE_FACES[m].label, icon: MODE_FACES[m].icon, tip: MODE_FACES[m].tip, ...(m === now ? { state: "on" as const } : {}) })) };
    },
    act(id) {
      if (id.startsWith(MODE_ITEM)) {
        const m = id.slice(MODE_ITEM.length) as EditMode;
        if (!EDIT_MODES.includes(m)) return false;
        if (m !== modeNow()) { wb.appState.set(MODE, m, scene); d.pickTool(toolOnEntering(m, d.premise)); d.say((englishUI ? `${MODE_FACES[m].label} mode` : `进了${MODE_FACES[m].label}模式`)); }
        return true;
      }
      return false;
    },
  };
}
