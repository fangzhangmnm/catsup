// src/app/tool-strip.ts —— 改工具选项的那一条（小刀「改工具选项的那一条界面」，施工单 ai-docs/20261121-big-knife-workorder.md 最后几节；user 1.724）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 样子 = 老页面底下那一条（src/app/context-bar.ts 画工具选项的那一段）原样：控件就是现成的 src/app/ui/field-control.ts（统筹 11-26 定：界面零件用现成的，
//   原地接进新的线、不拷；它和它牵着的下拉 / notice / 菜单零件算新的线的文件，单位从新的线里的 src/controller/units.ts 拿 = 页面上只有一份单位状态）。
//   老页面那一条上别的几段（工具的 chip / 动作、拾取开关、选区动作）这一刀不搬。
// 它照配置表（src/controller/tool-config.ts）里手上这把工具那一行自己长：不认识具体哪把工具；那把工具没有选项 = 这一条不出（连同装它的右下小窗）。
// 它是下游（user 1.709 / 1.710：界面不「拿东西」）：
//   · 值住工作台的 tool_options 键（按编辑器场景记）；读、写都只经配置表旁边的纯函数（optionRow / withOption / optionEntries）。改了 = 写工作台，不自己存。
//   · 开两本账：工作台的（tool_options、mode 这两格）和底座的（tool 这一栏），在同步点 take()，账上有它要的才重画；不每帧问。
// 2026-11-28（Claude Opus 5.5）：也看选区的样子（配置表的 forSelection）：插入 / 倒角同一格，有面露插入的、有边 / 点露倒角的。
// 正在就地打字（数值那一格点开了输入框）时不重画：照老的（fieldEditing），重画会把打到一半的字换掉。
import { fieldControl, fieldEditing } from "./ui/field-control.ts";
import type { UiPart } from "./ui-sync.ts";
import type { ToolCursor } from "../interface/tools/base.ts";
import type { Workbench } from "../interface/workbench/index.ts";
import { MODE, TOOL_OPTIONS_KEY } from "../interface/workbench/keys.ts";
import { optionEntries, optionRow, withOption, type SelectionShape } from "../controller/tool-config.ts";

export interface ToolStripDeps {
  /** 画这一条的地方（index.html 的 #toolStrip）。 */
  readonly root: HTMLElement;
  /** 装它的右下小窗（#vcb）：小窗里还有落定后的小窗那一段（afterthought-panel.ts）；几段全藏着 = 小窗也藏。 */
  readonly panel: HTMLElement;
  readonly workbench: Workbench;
  /** 这一页的编辑器场景（工作台的键按它分开记）。 */
  readonly scene: string;
  /** 底座：只看手上是哪把工具、开它的账。 */
  readonly base: { readonly state: { readonly tool: string }; cursor(): ToolCursor };
  /** 选区现在是哪一种样子（有面 / 有边 / 只有点 / 空；配置表的 forSelection 照它挑）。user 11-28「让工具条跟着这一下要做的事换」。 */
  readonly selection: () => SelectionShape;
  /** 文档的账（选中记在文档的列里）：账上有东西 = 重算选区的样子，样子变了才重画。 */
  readonly docCursor: { take(): unknown; close(): void };
  /** 这把工具另外露的别的几行里的几格（行名 + 哪几个键）：变换的手柄朝向住 handles 那一行（2026-11-30，user 11-30「切换对齐方向的按钮也想办法加上去」）。不给 = 只露这把工具自己那一行。 */
  readonly also?: (tool: string) => readonly { readonly row: string; readonly keys: readonly string[] }[];
}

export function toolStripPart(d: ToolStripDeps): UiPart {
  const { root, panel, workbench: wb, scene, base } = d;
  let shape = d.selection();
  const watched = new Set([`${TOOL_OPTIONS_KEY.name}@${scene}`, `${MODE.name}@${scene}`]);
  const wc = wb.cursor(), tc = base.cursor();
  const render = (): void => {
    const tool = base.state.tool, all = wb.get(TOOL_OPTIONS_KEY, scene), mode = wb.get(MODE, scene);
    const entries = [{ row: tool, keys: null as readonly string[] | null }, ...(d.also?.(tool) ?? [])]
      .flatMap((r) => optionEntries(r.row, optionRow(r.row, all), mode, shape).filter((e) => !r.keys || r.keys.includes(e.key)).map((e) => ({ ...e, row: r.row })));
    root.hidden = entries.length === 0;
    panel.hidden = Array.from(panel.children).every((c) => (c as HTMLElement).hidden);
    if (fieldEditing(root)) return;   // 正在就地打字：不重画
    root.replaceChildren();
    for (const e of entries) root.appendChild(fieldControl(e.def, e.value, (v) => {
      const next = withOption(wb.get(TOOL_OPTIONS_KEY, scene), e.row, e.key, v);
      if (next) wb.set(TOOL_OPTIONS_KEY, next, scene);   // 不合法 = 不写（表那一头拒）；写了 = 工作台的账上有，下一次同步点重画
    }));
  };
  render();
  return {
    sync() {
      const w = wc.take(), t = tc.take();
      let moved = false;
      if (d.docCursor.take()) { const s2 = d.selection(); if (s2 !== shape) { shape = s2; moved = true; } }
      if (moved || w?.some((x) => watched.has(x)) || t?.has("tool")) render();
    },
    close() { wc.close(); tc.close(); d.docCursor.close(); },
  };
}
