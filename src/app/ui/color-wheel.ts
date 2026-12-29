// src/app/ui/color-wheel.ts —— 色轮（界面小部件）：界面零件库 @internal/workbench-elements 的色轮，配上三维这边的字和色表。
// created 2026-12-12 by Claude Fable 5.2（绘制工单第 24 刀；user 12-12「取色面板进界面零件库」）。
// 三维里要色轮的模块都从这里拿，不直接 import 库的色轮（同 float-host.ts 之于浮窗）。这里只做三样：
//   ① 界面上的字（库里不带默认的字）；
//   ② 色表：家族色彩库 `20260730 ColorNames` 的 colors.json 拷来的 ./color-words/colors.json（app 来 pull：`cp "../20260730 ColorNames/colors.json" src/app/ui/color-words/colors.json`；
//      加类加词不用改码），打进主程序的包（三种部署方式都不用在运行时读旁边的文件）；第一次有人要色轮时才建索引；
//   ③ 颜色的值的写法 = "#rrggbb"（和工具选项里颜色那一种的值同一个写法）。
// 吸管钮现在不画（没有递 onPickRequest）：吸管是绘制工单第 25 刀的快捷工具，到时候由叫的人递。
import { uiText } from "../../controller/ui-language.ts";
import { createColorNames, mountColorWheel as mount, type ColorNames, type ColorWords, type ValueControl, type ValueControlOpts } from "@internal/workbench-elements";
import { joinKeyedBlock } from "./keyed-block.ts";
import WORDS from "./color-words/colors.json" with { type: "json" };

let names: ColorNames | null = null;
/** 色表上的问法（解析、联想、起名）；整页一份。 */
export function colorNames(): ColorNames { return names ??= createColorNames(WORDS as unknown as ColorWords); }

/** 给颜色起名的口（按颜色拆图层：新图层的名字 = 色名；绘制工单第 64 刀）：几套色名 = 色表里能起名的词库，一开始用中文界面的那一套（中国传统色）。
 *  第一次真的要起名、要列出来时才建索引。 */
export function colorNaming(): { readonly sets: { id: string; label: string }[]; readonly initial: string; name(set: string, color: string): string } {
  return {
    get sets() { return colorNames().namingCategories(); },
    get initial() { return colorNames().defaultCulture("zh"); },
    name: (set, color) => colorNames().nameIn(set, parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)),
  };
}
/** 挂一个色轮（库的 value-control 那种写法；值 = "#rrggbb"），el 由叫的人放进页面。onPickRequest 给了 = 画吸管钮。 */
export function mountColorWheel(d: ValueControlOpts<string> & { onPickRequest?(): void }): ValueControl<string> {
  const w = mount({
    value: d.value, emit: d.emit, keyboard: "host", ...(d.onPickRequest ? { onPickRequest: d.onPickRequest } : {}),
    text: { svPad: uiText("饱和度和明度", "Saturation and value"), hue: uiText("色相", "Hue"), hex: uiText("颜色：#rrggbb、色名，或者色温（5600k）", "#rrggbb, color name or temperature (5600k)"), pick: uiText("吸管", "Eyedropper") },
    names: colorNames(),
  });
  const leave = joinKeyedBlock(w.el, () => w.keyboard);   // 不经预制块的宿主：自己登记
  return { ...w, dispose() { leave(); w.dispose(); } };
}
