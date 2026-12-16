// src/user-space/interaction/color-panel.ts —— 取色面板：开没开、指着哪个字段。
// created 2026-12-12 by Claude Fable 5.2（绘制工单第 24 刀；user 12-12：取色面板是一扇新的浮窗「对」；从 WeebPaint 搬，家族规矩：灯的取色面板也用这一份）。
// 取色面板不是某一把工具、某一扇窗的：它指着界面上这一刻露着的一个声明是颜色的字段（工具仪表盘、快捷按键面板、马后炮、弹窗、物件设置窗口、视图设置里的任何一格），
//   色轮上的颜色 = 那个字段的值，人改了 = 照那个字段自己的路写回去（界面叫 set(它的 group, key, 值)）。这里不读、不写任何颜色的值。
//   （WeebPaint 的做法 = 一个 color 窗口可以指向不同的 color 值，后登记的 target 优先；这里把「指向谁」做成一个显式的指针，同物件设置窗口「一个窗口只盯一个指针」。）
// 规矩（都是视图态：不进撤销、不算改过文档；开没开跟着文件走，写手 = window-places.ts）：
//   · 点了一格颜色的色块 = 指着那一格、开窗。
//   · 指着的那一格这一刻不在界面上（换了工具、关了那扇窗、马后炮收了）= 这一刻改指手上那把工具的第一个颜色选项（工具仪表盘那一栏里声明是颜色的第一格）；指针留着，那一格回来又是它。
//   · 指着的可以是一格的值里的一部分（路径；哪些部分是颜色照数据类型查，field-parts.ts，这里不认识任何一种）。那一格里点着的换了 = follow：指针本来就在那一格才跟过去，不开窗；点着的没有了 = 指针留着、这一刻算不在界面上。
//   · 手上那把工具也没有颜色选项 = 没有可以指的（界面上色轮灰着、说一句）。窗不自己关。
//   · 指针不存进文件：打开一份文档时窗照存着的开，指的是手上那把工具的颜色。
// 【AI 定的】后两条里的「改指手上那把工具的颜色」「窗不自己关」user 没有逐字说过；依据 = WeebPaint 里取色面板没有 target 时改的是笔刷色。
import { partOf, type PartPath } from "../../controller/field-parts.ts";
import type { ColorPanelDisplay, InteractionField } from "./ui-interface.ts";

export interface ColorPanel {
  readonly open: boolean;
  setOpen(on: boolean): void;
  /** 指着这个字段（path = 值里的哪一部分，空 = 整个值）、开窗。 */
  point(group: string, key: string, path?: PartPath): void;
  /** 这个字段里点着的换成了这一部分（null = 没有点着的）：指针本来就在它身上才跟过去，不开窗。 */
  follow(group: string, key: string, path: PartPath | null): void;
  /** 这一刻的样子。all = 界面上这一刻露着的全部字段；tool = 工具仪表盘那一栏的字段（照先后）。窗没开 = null。 */
  display(all: () => Iterable<InteractionField>, tool: () => Iterable<InteractionField>): ColorPanelDisplay | null;
}

/** 指着这一格的这一部分是什么样；不是颜色、只读、路径指空 = null。 */
function pointed(f: InteractionField, path: PartPath | null): ColorPanelDisplay | null {
  if (f.readOnly || path === null) return null;
  if (!path.length) return f.def.kind === "color" ? { field: f, part: null } : null;
  const p = partOf(f.def, f.value, path);
  return p?.def.kind === "color" ? { field: f, part: { path, label: p.def.label, value: String(p.value) } } : null;
}

export function openColorPanel(): ColorPanel {
  let open = false;
  let target: { readonly group: string; readonly key: string; readonly path: PartPath | null } | null = null;
  return {
    get open() { return open; },
    setOpen(on) { open = on; },
    point(group, key, path = []) { target = { group, key, path }; open = true; },
    follow(group, key, path) { if (target?.group === group && target.key === key) target = { group, key, path }; },
    display(all, tool) {
      if (!open) return null;
      if (target) for (const f of all()) if (f.group === target.group && f.key === target.key) { const o = pointed(f, target.path); if (o) return o; }
      for (const f of tool()) { const o = pointed(f, []); if (o) return o; }
      return { field: null, part: null };
    },
  };
}
