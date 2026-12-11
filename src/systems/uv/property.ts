// src/systems/uv/property.ts —— UV 系统定义的 property：uv_layout（住 mesh 的定义）。名字、号、值长什么样、怎么读一个条目。
// created 2026-12-10 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 10 刀；设计在对话里给 user 看过，工单第二节第 20、21 条）。
// user 12-10：「开始画是一个操作，可以马后炮设置铺的方法，然后记住后面也这样」「密度和铺的方法继承 UV 系统定义的一个 property 可以」「手动也是一种，手动的话就是说它不会自动铺。要用户自己编辑」。
// 样子：
//   "uv_layout": { "items": { "UVMap": { "method": "per_face", "texel_density": 64 }, "UVMap.001": { "method": "manual" } } }
//     · items 里一个键 = 角上一列的列名；值 = 一个条目。一个条目 = 一次指派：「这一列由 UV 系统照这个方法、这个密度自动 pack」。
//     · method：per_face = 每张面一个 chart（./flatten.ts 摊平，小库 uv-packing 找地方）；manual = UV 系统不自动 pack，人自己编辑。
//     · density：面上每一米对着这一列的多少个单位（这一列的单位写在列自己的声明里；单位是 px 的列 = texel density，一米多少像素）。正的有限的数；可以不写。
//     · 没有条目的列 = 没有指派：UV 系统不对它自动做任何事（user 12-10：没有条目的列当成手动）。条目不说「这一列是 UV」——哪一列是 UV 只有 image_mapping 说。
//     · 条目里别的键这个程序不认识：不读，留在原处（写的时候只写 method、density 两个键）。
// 元婴只知道它是 property（真相，进文件、进撤销），不知道意思。意思是 UV 系统定的，所以定义（名字 → 号）写在这里，随登记单交给文档的口。
// 读到不对劲的不替人修：整个值、items、这一个条目的样子不对 = "unreadable"，uv.layout 一格不写、说一句。
// 这个文件不碰浏览器，不 import 用户态，不认识图、image_mapping、绘制系统。
import { version, type Version } from "../../backward-compatibility/index.ts";

/** 定义上的 property：角上的哪一列 → 怎么自动 pack。 */
export const UV_LAYOUT = "uv_layout";
export const UV_LAYOUT_VERSION: Version = version(2, 0, 0);   // 2.0.0（2026-12-11，改名施工）：条目里的 density 改叫 texel_density（和 uv.layout 的参数同一个词），没有转换
/** 一个一个条目放在值里的哪个键。 */
export const UV_LAYOUT_ITEMS = "items";
/** 条目里的键。 */
export const LAYOUT_ENTRY = Object.freeze({ method: "method", density: "texel_density" } as const);
/** method 的两个词。 */
export const LAYOUT_METHOD = Object.freeze({ perFace: "per_face", manual: "manual" } as const);
export const isLayoutMethod = (m: unknown): boolean => m === LAYOUT_METHOD.perFace || m === LAYOUT_METHOD.manual;

type Dict = { readonly [k: string]: unknown };
const isDict = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);

/** 读出来的一个条目：没写的那一格 = undefined。method 是文件里写的词，原样（这个程序认不认识由用它的人看）。 */
export interface UvLayoutEntry { readonly method: string | undefined; readonly density: number | undefined }

/** uv_layout 的值里这一列的条目。
 *  · property 没写、items 里没有这一列 = null（没有指派）；`written` 说 property 写着没有（写条目的人要知道往哪一级写）。
 *  · 整个值不是字典、items 不是字典、条目不是字典、method 不是字符串、density 不是正的有限的数 = "unreadable"。 */
export function readUvLayoutEntry(value: unknown, column: string): { readonly entry: UvLayoutEntry | null; readonly written: boolean } | "unreadable" {
  if (value === undefined) return { entry: null, written: false };
  if (!isDict(value) || !isDict(value[UV_LAYOUT_ITEMS])) return "unreadable";
  const items = value[UV_LAYOUT_ITEMS] as Dict;
  if (!Object.prototype.hasOwnProperty.call(items, column)) return { entry: null, written: true };
  const raw = items[column];
  if (!isDict(raw)) return "unreadable";
  const method = raw[LAYOUT_ENTRY.method], density = raw[LAYOUT_ENTRY.density];
  if (method !== undefined && typeof method !== "string") return "unreadable";
  if (density !== undefined && !(typeof density === "number" && Number.isFinite(density) && density > 0)) return "unreadable";
  return { entry: { method: method as string | undefined, density: density as number | undefined }, written: true };
}

/** 文档的登记单：uv_layout 的定义。只住定义：部件的覆盖里写了不起作用，写覆盖的命令拒（和 image_mapping、modifiers 同一个做法）。 */
export const UV_REGISTRATION = Object.freeze({
  name: "uv",
  properties: Object.freeze({ [UV_LAYOUT]: UV_LAYOUT_VERSION }),
  definitionOnly: Object.freeze([UV_LAYOUT]),
});
