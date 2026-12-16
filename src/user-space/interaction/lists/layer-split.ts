// src/user-space/interaction/lists/layer-split.ts —— 图层行的「…」里的「按颜色拆开…」：弹窗里有哪几格、拆出来的颜色怎么写、换了值交哪条命令。
// created 2026-12-15 by Claude Opus 5.5（绘制工单第 64 刀；功能照画画软件的「按颜色拆分图层」，界面照 ai-docs/20261215-ui-panel-conventions.md）。
// 弹窗用现成的（../dialog.ts）：改一格 = 从原来的样子重拆，确定 = 一步，取消 = 像没做过。这里只有声明，不碰像素：
//   挑哪几种代表色 = 绘制系统的读法 paintLayerColors；拆 = paint.split_layer_by_color；颜色叫什么 = 递进来的 ColorNaming（色表住 app 壳，交互不认识它）。
// 新图层的名字就是色名（两种颜色同名 = 后一个加序号）；占得最多的在最底下。
import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { EnumOption, NumberOption, PaletteOption } from "../../../controller/tool-options.ts";
import { writePalette } from "../../../controller/palette-value.ts";
import type { PaintLayerColor } from "../../../systems/paint/index.ts";
import type { LastStepEdit } from "../../tools/tool.ts";

/** 给颜色起名的口（app 壳照家族色表给；测试里可以不给 = 名字写 #rrggbb）。 */
export interface ColorNaming {
  /** 能用来起名的几套色名，第一次开弹窗用哪一套。 */
  readonly sets: readonly { readonly id: string; readonly label: string }[];
  readonly initial: string;
  /** color（"#rrggbb"）在 set 这一套里叫什么。 */
  name(set: string, color: string): string;
}
/** 最多拆几个（画画软件同一个数）。 */
export const MOST_PARTS = 8;
/** 上一次拆几个、用哪一套色名：这一份文档开着时记着，不进文件。 */
export interface SplitChoices { count: number; set: string | null }

const COLORS: PaletteOption = { kind: "palette", label: "拆出来的颜色" };
/** 每种颜色的新图层叫什么：色名；重名的后一个加序号。 */
function namesOf(colors: readonly PaintLayerColor[], name: (color: string) => string): string[] {
  const used = new Map<string, number>();
  return colors.map((c) => { const s = name(c.color), n = (used.get(s) ?? 0) + 1; used.set(s, n); return n > 1 ? `${s} ${n}` : s; });
}

/** 对着一个图层的「按颜色拆开」要开的弹窗。colorsOf(几种) = 这个图层拆之前的代表色；room = 这张画还放得下拆成几个。拆不了 = 交回一句为什么。 */
export function layerSplitEdit(d: {
  readonly asset: Guid; readonly semantic: string; readonly layer: number; readonly layerName: string; readonly room: number;
  colorsOf(count: number): readonly PaintLayerColor[];
  readonly naming: ColorNaming | undefined; readonly choices: SplitChoices;
}): LastStepEdit | string {
  const most = Math.min(MOST_PARTS, d.room), { naming, choices } = d;
  // 拆之前的样子算一次记着：弹窗开着时这个图层在文档里已经是拆开的样子了
  const found = new Map<number, readonly PaintLayerColor[]>();
  const colors = (count: number): readonly PaintLayerColor[] => { let c = found.get(count); if (!c) found.set(count, c = d.colorsOf(count)); return c; };
  const count = Math.max(2, Math.min(most, choices.count)), seen = colors(count);
  if (!seen.length) return `图层「${d.layerName}」上什么都没画，没有可拆的`;
  if (seen.length < 2) return `图层「${d.layerName}」只有一种颜色，没有可拆的`;
  const set = choices.set ?? naming?.initial ?? "";
  const COUNT: NumberOption = { kind: "number", label: "拆几个", def: count, min: 2, max: most, step: 1, scope: "session", control: { name: "slider" } };
  const SET: EnumOption | null = naming ? { kind: "enum", label: "色名", def: set, scope: "session", values: naming.sets.map((s) => ({ id: s.id, label: s.label })) } : null;
  const names = (c: readonly PaintLayerColor[], of: string): string[] => namesOf(c, (color) => naming?.name(of, color) ?? color);
  return {
    title: `按颜色拆开（${d.layerName}）`,
    fields: [{ key: "count", def: COUNT }, ...(SET ? [{ key: "set", def: SET }] : [])],
    values: { count, ...(SET ? { set } : {}) },
    changed(v) {
      const c = colors(Number(v.count)), n = names(c, String(v.set ?? ""));
      choices.count = Number(v.count); if (SET) choices.set = String(v.set);
      if (c.length < 2) throw new Error("只有一种颜色");
      return [{ name: "paint.split_layer_by_color", args: { asset: d.asset, semantic: d.semantic, layer: d.layer, parts: c.map((x, i) => ({ color: x.color, name: n[i]! })) } }];
    },
    computed(v) {
      const c = colors(Number(v.count)), n = names(c, String(v.set ?? "")), all = c.reduce((s, x) => s + x.texels, 0);
      return [{ key: "colors", def: COLORS, value: writePalette(c.map((x, i) => { const p = (100 * x.texels) / all; return { color: x.color, label: n[i]!, note: p < 1 ? "<1%" : `${Math.round(p)}%` }; })) }];
    },
  };
}
