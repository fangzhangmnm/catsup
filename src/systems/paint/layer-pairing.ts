// src/systems/paint/layer-pairing.ts —— 两张 image 的图层怎么配（best effort）：一张 image 的 texel 搬进另一张时，源的哪一层进目的的哪一层。
// created 2026-12-13 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 28 刀；规矩 = 工单第四节「图层 best effort」，user 12-13 定）。
//
// 层次控件工单第 5 刀（2026-12-17，Claude Opus 5.5）：吃的是图层树（Painting.tree()），组也配；目的没有的图层和组由绘制系统先建好（./remap.ts 的 makeMissing），画的底座的 warp 只收现成的图层。
//
// 这是三维这个产品的规矩，所以住绘制系统：画画内核只收明写的配对表（warpByRegions 的 source.layers），画的底座只交图层树、原样转手。
// 纯函数，不读文档、不碰像素。规矩：
//   1. 两边都只有一层、都没有组 = 并进那一层（名字不看）。
//   2. 别的 = 照整条路「组名 / … / 图层名」配：一级一级地配，源的这一级从下到上，各找目的对应那一级里头一个同名、同是图层或者同是组、还没配出去的；没找到 = 在目的那一级的最上面新建，
//      名字、混合模式、不透明度、看不看得见、剪贴蒙版、锁定不透明度照源的（后两样绘制工单第 90 刀，2026-12-17 Claude Opus 5.5）；新建的组里面的也都新建。
//   3. 配上了而混合模式、不透明度、剪贴蒙版不一样（锁定不透明度不一样不算：它不改画面，照目的的） = 照目的那一层（组）的设置并进去（目的的不改），这几对列在 differing 里：
//      做之前要不要问人是用户态的事（工单第四节第 3 条；命令自己不问人），问的人先叫这个函数、看 differing。
//   4. 参考层（漫延照它判颜色，一张画至多一个）：目的的画是这一下新建的 = 源的参考层配到哪一层，那一层就是参考层；并进已有的画 = 照那张画自己的，不动。
//      这一条由搬的那一处（./remap.ts）照配对表做，这个函数不看参考层。（绘制工单第 94 刀重新打开的第 1 处，2026-12-17 Claude Opus 5.5；改法是 AI 提的，user 回的是「一口气做」。）
// 「全部新建图层」那一档（第 30 刀，2026-12-13；user 12-13：马后炮里一格「照名字合 /全部新建图层」）= how 给 "all_new"：源的每一层、每个组都在目的最上面新建，不配现成的。
// 一样的输入 = 一样的结果。

/** 图层树的一个节点给配对用的几样（= 画的底座 Painting.tree() 的一个节点）；有 children = 组。 */
export interface PairingLayer { readonly id: number; readonly name: string; readonly mode: string; readonly opacity: number; readonly visible: boolean; readonly clippingMask: boolean; readonly lockAlpha: boolean; readonly children?: readonly PairingLayer[] }
/** 新建的照着写的设置（组没有 lock_alpha）。 */
export interface PairingSettings { readonly name: string; readonly mode: string; readonly opacity: number; readonly visible: boolean; readonly clipping_mask: boolean; readonly lock_alpha?: boolean }
/** 配对表的一行：对上目的现成的一个，或者新建一个。group = 这一行是组；into = 新建在源的哪个组对着的那个组里（源的组的 id；没有 = 最外面一级）。 */
export type LayerPairingRow =
  | { readonly from: number; readonly group?: true; readonly to: number }
  | { readonly from: number; readonly group?: true; readonly into?: number; readonly new: PairingSettings };
export interface LayerPairing {
  /** 组在它里面的前面，同一级从下到上；照这个先后新建，先后就和源一样。 */
  readonly rows: readonly LayerPairingRow[];
  /** 进了目的现成的图层的有几层、新建的有几层（只数图层，不数组）。 */
  readonly matched: number;
  readonly created: number;
  /** 配上了而混合模式、不透明度或者剪贴蒙版不一样的几对（照目的那一个的设置并）；name = 整条路。 */
  readonly differing: readonly { readonly from: number; readonly to: number; readonly name: string; readonly source: { readonly mode: string; readonly opacity: number; readonly clippingMask: boolean }; readonly target: { readonly mode: string; readonly opacity: number; readonly clippingMask: boolean } }[];
}

/** 图层怎么配的两档：照名字合（默认）、全部新建图层。 */
export type LayerPairingHow = "by_name" | "all_new";
export const LAYER_PAIRING_HOWS: readonly LayerPairingHow[] = ["by_name", "all_new"];
/** 源的图层树、目的的图层树（都是从下到上）→ 配对表。 */
export function pairLayers(source: readonly PairingLayer[], target: readonly PairingLayer[], how: LayerPairingHow = "by_name"): LayerPairing {
  const rows: LayerPairingRow[] = [], differing: LayerPairing["differing"][number][] = [];
  let matched = 0, created = 0;
  const single = source.length === 1 && target.length === 1 && !source[0].children && !target[0].children;
  /** target = 目的对应的那一级；null = 那个组是新建的。 */
  const level = (from: readonly PairingLayer[], to: readonly PairingLayer[] | null, into: number | null, path: string): void => {
    const taken = new Set<number>();
    for (const s of from) {
      const group = s.children ? { group: true as const } : {};
      const t = how === "all_new" ? undefined : single ? target[0] : to?.find((x) => x.name === s.name && !x.children === !s.children && !taken.has(x.id));
      if (!s.children) { if (t) matched++; else created++; }
      if (t) {
        taken.add(t.id); rows.push({ from: s.id, ...group, to: t.id });
        if (s.mode !== t.mode || s.opacity !== t.opacity || s.clippingMask !== t.clippingMask) differing.push({ from: s.id, to: t.id, name: path + t.name, source: { mode: s.mode, opacity: s.opacity, clippingMask: s.clippingMask }, target: { mode: t.mode, opacity: t.opacity, clippingMask: t.clippingMask } });
      } else rows.push({ from: s.id, ...group, ...(into !== null ? { into } : {}), new: { name: s.name, mode: s.mode, opacity: s.opacity, visible: s.visible, clipping_mask: s.clippingMask, ...(s.children ? {} : { lock_alpha: s.lockAlpha }) } });
      if (s.children) level(s.children, t?.children ?? null, s.id, `${path}${s.name} / `);
    }
  };
  level(source, target, null, "");
  return { rows, matched, created, differing };
}
