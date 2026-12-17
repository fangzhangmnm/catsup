// src/systems/paint/layer-pairing.ts —— 两张 image 的图层怎么配（best effort）：一张 image 的 texel 搬进另一张时，源的哪一层进目的的哪一层。
// created 2026-12-13 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 28 刀；规矩 = 工单第四节「图层 best effort」，user 12-13 定）。
//
// 这是三维这个产品的规矩，所以住绘制系统：画画内核只收明写的配对表（warpByRegions 的 source.layers），画的包装只交图层的单子（Painting.layers()）、原样转手。
// 纯函数，不读文档、不碰像素。规矩：
//   1. 两边都只有一层 = 并进那一层（名字不看）。
//   2. 别的 = 照名字配：源的图层从下到上，各找目的里头一个同名、还没配出去的图层；没找到 = 在目的最上面新建一层，名字、混合模式、不透明度、看不看得见、剪贴蒙版、锁定不透明度照源的那一层（后两样绘制工单第 90 刀，2026-12-17 Claude Opus 5.5）。
//   3. 配上了而混合模式、不透明度、剪贴蒙版不一样（锁定不透明度不一样不算：它不改画面，照目的的） = 照目的那一层的设置并进去（目的的图层不改），这几对列在 differing 里：
//      做之前要不要问人是用户态的事（工单第四节第 3 条；命令自己不问人），问的人先叫这个函数、看 differing。
// 「全部新建图层」那一档（第 30 刀，2026-12-13；user 12-13：马后炮里一格「照名字合 /全部新建图层」）= how 给 "all_new"：源的每一层都在目的最上面新建一层，不配现成的。
// 一样的输入 = 一样的结果。

/** 一个图层给配对用的几样（= 画的包装 Painting.layers() 的一行）。 */
export interface PairingLayer { readonly id: number; readonly name: string; readonly mode: string; readonly opacity: number; readonly visible: boolean; readonly clippingMask: boolean; readonly lockAlpha: boolean }
/** 配对表的一行：进目的现成的一层，或者在目的最上面新建一层。样子 = 画的包装 warp 的 from.layers 的一行。 */
export type LayerPairingRow =
  | { readonly from: number; readonly to: number }
  | { readonly from: number; readonly new: { readonly name: string; readonly mode: string; readonly opacity: number; readonly visible: boolean; readonly clipping_mask: boolean; readonly lock_alpha: boolean } };
export interface LayerPairing {
  /** 照源的图层从下到上，一层一行。 */
  readonly rows: readonly LayerPairingRow[];
  /** 进了目的现成的图层的有几层、新建的有几层。 */
  readonly matched: number;
  readonly created: number;
  /** 配上了而混合模式、不透明度或者剪贴蒙版不一样的几对（照目的那一层的设置并）。 */
  readonly differing: readonly { readonly from: number; readonly to: number; readonly name: string; readonly source: { readonly mode: string; readonly opacity: number; readonly clippingMask: boolean }; readonly target: { readonly mode: string; readonly opacity: number; readonly clippingMask: boolean } }[];
}

/** 图层怎么配的两档：照名字合（默认）、全部新建图层。 */
export type LayerPairingHow = "by_name" | "all_new";
export const LAYER_PAIRING_HOWS: readonly LayerPairingHow[] = ["by_name", "all_new"];
/** 源的图层、目的的图层（都是从下到上）→ 配对表。 */
export function pairLayers(source: readonly PairingLayer[], target: readonly PairingLayer[], how: LayerPairingHow = "by_name"): LayerPairing {
  const rows: LayerPairingRow[] = [], differing: LayerPairing["differing"][number][] = [], taken = new Set<number>();
  let matched = 0, created = 0;
  const single = source.length === 1 && target.length === 1;
  for (const s of source) {
    const t = how === "all_new" ? undefined : single ? target[0] : target.find((x) => x.name === s.name && !taken.has(x.id));
    if (!t) { rows.push({ from: s.id, new: { name: s.name, mode: s.mode, opacity: s.opacity, visible: s.visible, clipping_mask: s.clippingMask, lock_alpha: s.lockAlpha } }); created++; continue; }
    taken.add(t.id); rows.push({ from: s.id, to: t.id }); matched++;
    if (s.mode !== t.mode || s.opacity !== t.opacity || s.clippingMask !== t.clippingMask) differing.push({ from: s.id, to: t.id, name: t.name, source: { mode: s.mode, opacity: s.opacity, clippingMask: s.clippingMask }, target: { mode: t.mode, opacity: t.opacity, clippingMask: t.clippingMask } });
  }
  return { rows, matched, created, differing };
}
