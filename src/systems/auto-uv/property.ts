// src/systems/auto-uv/property.ts —— auto uv 定义的 property：uv_policy（住 mesh 的定义）。名字、号、值长什么样、怎么读一个条目。
// created 2026-12-10 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 10 刀，那时叫 uv_layout，住 UV 系统）。
// 2026-12-12 改成 uv_policy（绘制工单第 15 刀，Claude Fable 5.2；user 12-12：「uv_policy可以」）：unwrap 的设置和 pack 的设置分成两组住同一个条目。
// 2026-12-13 从 src/systems/uv/ 搬到这里（绘制工单第 26 刀，Claude Fable 5.2；user 12-13：「自动uv应该是一个专门的系统，不是uv系统」）：
//   名字、号、样子都没变，换了主人——照条目办事的是 auto uv（./commands.ts），UV 系统不再读它。
// user 12-10：「开始画是一个操作，可以马后炮设置铺的方法，然后记住后面也这样」「手动也是一种，手动的话就是说它不会自动铺。要用户自己编辑」。
// 样子：
//   "uv_policy": { "items": { "UVMap": { "unwrap": { "method": "per_face", "texel_density": 64 }, "pack": { "margin": 2 } }, "UVMap.001": { "unwrap": { "method": "manual" }, "pack": { "margin": 2 } } } }
//     · items 里一个键 = 一个 UV map（角上一列的列名）；值 = 一个条目 = 一次指派：「这个 UV map 由 auto uv 照这些设置 unwrap、pack」。
//     · unwrap.method：manual = auto uv 不碰这个 UV map，人自己编辑（auto uv 自己的词）；别的词 = UV 系统的 unwrap 方法，原样递给 uv.unwrap_pack、uv.pack
//       （现在只有 per_face = 每张 face 一个 chart；认不认识由 UV 系统说）。
//     · unwrap.texel_density：面上每一米对着这一列的多少个单位（单位是 px 的列 = 一米多少 texel）。正的有限的数；可以不写（不写 = auto uv 不做，不估）。
//     · unwrap.texel_density_scale_attribute（1.1.0，2026-12-17，绘制工单第 66 刀，Claude Opus 5.5）：密度倍数读面上的哪一列（列名）。这张面的密度 = texel_density × 这一列在这张面上的数。
//       没有这一格 = 不乘。列自己没有角色，名字叫什么都不算数，只认这一格指派的（user 12-10 的四句）。
//     · pack.margin：UV pack margin，atlas 里两个 chart 之间至少隔几个单位。不为负的整数。
//     · 默认值在这个 UV map 第一次交给 auto uv 管的那一下（条目新建）明写进条目：pack.margin = DEFAULT_PACK_MARGIN。之后读的时候没有「没写 = 某个数」。
//     · 没有条目的 UV map = 没有指派 = 手动的：auto uv 不对它做任何事（user 12-10：没有条目的列当成手动）。条目不说「这一列是 UV」——哪一列是 UV 只有 image_mapping 说。
//     · 条目里、组里别的键这个程序不认识：不读，留在原处（写的时候只写认识的键）。
// 元婴只知道它是 property（真相，进文件、进撤销），不知道意思。意思是 auto uv 定的，所以定义（名字 → 号）写在这里，随登记单交给文档的口。
// 读到不对劲的不替人修：整个值、items、条目、组的样子不对 = "unreadable"，命令一格不写、说一句。
// 这个文件不碰浏览器，不 import 用户态，不认识图、image_mapping、绘制系统、UV 系统。
import { version, type Version } from "../../backward-compatibility/index.ts";
import type { Json } from "../../document-model/undo/index.ts";

/** 定义上的 property：哪个 UV map → 怎么 unwrap、怎么 pack。 */
export const UV_POLICY = "uv_policy";
/** 1.0.0（2026-12-12，绘制工单第 15 刀）：取代 uv_layout（2.0.0，退役）。 */
export const UV_POLICY_VERSION: Version = version(1, 1, 0);   // 1.1.0（2026-12-17，绘制工单第 66 刀）：unwrap 多可以省的 texel_density_scale_attribute
/** 一个一个条目放在值里的哪个键。 */
export const UV_POLICY_ITEMS = "items";
/** 条目里的两组、组里的键。 */
export const POLICY_GROUP = Object.freeze({ unwrap: "unwrap", pack: "pack" } as const);
export const UNWRAP_KEY = Object.freeze({ method: "method", density: "texel_density", densityScaleAttribute: "texel_density_scale_attribute" } as const);
export const PACK_KEY = Object.freeze({ margin: "margin" } as const);
/** unwrap.method 里这个程序会写的两个词：manual 是 auto uv 自己的词（不碰）；per_face 是 UV 系统的 unwrap 方法的名字（auto uv 原样递下去，认不认识由 UV 系统说）。 */
export const UNWRAP_METHOD = Object.freeze({ perFace: "per_face", manual: "manual" } as const);
/** 条目新建时写进 pack.margin 的数：留 2 个 texel，平滑取样之外再保一级 mipmap 时两个 chart 的颜色不混（user 2026-12-13「margin 2. 我抠。但是这个是auto pack可以调的」；绘制工单第 31 刀。只管新建的条目，文件里写着别的数的不动）。 */
export const DEFAULT_PACK_MARGIN = 2;

type Dict = { readonly [k: string]: unknown };
const isDict = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);

/** 读出来的一个条目：没写的那一格 = undefined；没写的组 = 那一组的格都是 undefined。method 是文件里写的词，原样（认不认识由用它的人看）。 */
export interface UvPolicyEntry {
  readonly method: string | undefined;
  readonly density: number | undefined;
  readonly margin: number | undefined;
  /** 密度倍数读面上的哪一列；没写 = 不乘。 */
  readonly densityScaleAttribute: string | undefined;
  /** 条目里写着这一组没有（写的人要知道往哪一级写）。 */
  readonly hasUnwrap: boolean;
  readonly hasPack: boolean;
}

/** uv_policy 的值里这个 UV map 的条目。
 *  · property 没写、items 里没有这个 UV map = null（没有指派）；`written` 说 property 写着没有。
 *  · 整个值、items、条目、组不是字典，method 不是字符串，texel_density 不是正的有限的数，texel_density_scale_attribute 不是不空的字符串，margin 不是不为负的整数 = "unreadable"。 */
export function readUvPolicyEntry(value: unknown, column: string): { readonly entry: UvPolicyEntry | null; readonly written: boolean } | "unreadable" {
  if (value === undefined) return { entry: null, written: false };
  if (!isDict(value) || !isDict(value[UV_POLICY_ITEMS])) return "unreadable";
  const items = value[UV_POLICY_ITEMS] as Dict;
  if (!Object.prototype.hasOwnProperty.call(items, column)) return { entry: null, written: true };
  const raw = items[column];
  if (!isDict(raw)) return "unreadable";
  const u = raw[POLICY_GROUP.unwrap], p = raw[POLICY_GROUP.pack];
  if ((u !== undefined && !isDict(u)) || (p !== undefined && !isDict(p))) return "unreadable";
  const method = u?.[UNWRAP_KEY.method], density = u?.[UNWRAP_KEY.density], scale = u?.[UNWRAP_KEY.densityScaleAttribute], margin = p?.[PACK_KEY.margin];
  if (method !== undefined && typeof method !== "string") return "unreadable";
  if (density !== undefined && !(typeof density === "number" && Number.isFinite(density) && density > 0)) return "unreadable";
  if (scale !== undefined && !(typeof scale === "string" && scale)) return "unreadable";
  if (margin !== undefined && !(typeof margin === "number" && Number.isInteger(margin) && margin >= 0)) return "unreadable";
  return { entry: { method: method as string | undefined, density: density as number | undefined, margin: margin as number | undefined, densityScaleAttribute: scale as string | undefined, hasUnwrap: u !== undefined, hasPack: p !== undefined }, written: true };
}

/** 往一个 UV map 的条目的一组里写几格要叫的 document.asset.set_property_values（一个调用一份 at、ids、values）。auto_uv.unwrap_pack 记方法和密度、物件设置窗口改一格都走这一份（绘制工单第 22 刀提出来的）。
 *  · property 没写 = 整个 property 写上这一个条目；没有这个条目 = 条目新建；条目里没有这一组 = 这一组写上；不然 = 只写这几格。
 *  · 条目新建 = 交给 auto uv 管的那一下：默认值明写进去（pack.margin = DEFAULT_PACK_MARGIN；给了的格盖过默认）。
 *  · 读不懂 = "unreadable"（不写）。changed 空 = 没有要写的。值合不合法这里不查（写的人照 readUvPolicyEntry 的规矩给）。 */
export function uvPolicyWrites(value: unknown, column: string, group: "unwrap" | "pack", changed: { readonly [k: string]: Json }): readonly { readonly at: string[]; readonly ids: string[]; readonly values: Json[] }[] | "unreadable" {
  const read = readUvPolicyEntry(value, column);
  if (read === "unreadable") return "unreadable";
  const keys = Object.keys(changed);
  if (!keys.length) return [];
  const e = read.entry;
  const g = group === "unwrap" ? POLICY_GROUP.unwrap : POLICY_GROUP.pack;
  const whole: Json = group === "unwrap"
    ? { [POLICY_GROUP.unwrap]: { ...changed }, [POLICY_GROUP.pack]: { [PACK_KEY.margin]: DEFAULT_PACK_MARGIN } }
    : { [POLICY_GROUP.pack]: { [PACK_KEY.margin]: DEFAULT_PACK_MARGIN, ...changed } };
  if (!read.written) return [{ at: [], ids: [UV_POLICY], values: [{ [UV_POLICY_ITEMS]: { [column]: whole } }] }];
  if (!e) return [{ at: [UV_POLICY, UV_POLICY_ITEMS], ids: [column], values: [whole] }];
  if (!(group === "unwrap" ? e.hasUnwrap : e.hasPack)) return [{ at: [UV_POLICY, UV_POLICY_ITEMS, column], ids: [g], values: [{ ...changed }] }];
  return [{ at: [UV_POLICY, UV_POLICY_ITEMS, column, g], ids: keys, values: keys.map((k) => changed[k]!) }];
}

/** 文档的登记单：uv_policy 的定义。只住定义：部件的覆盖里写了不起作用，写覆盖的命令拒（和 image_mapping、modifiers 同一个做法）。 */
export const AUTO_UV_REGISTRATION = Object.freeze({
  name: "auto_uv",
  properties: Object.freeze({ [UV_POLICY]: UV_POLICY_VERSION }),
  definitionOnly: Object.freeze([UV_POLICY]),
});
