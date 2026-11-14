// app/attribute-names.ts —— 物体窗口「图元」页的显示名（属性地基轮第 3½ 步；统筹 11-13 深夜裁定，规程第九½节末）。created 2026-11-13 by Claude Opus 5.5
// 筑基第一步刀 2a（2026-11-14，Claude Opus 5.5）：硬表面也换成按保留名的列（attr/reserved.ts），两种身体的列名是同一套 → 一张表按列名查；行上都带小灰字原名
//   （这一页的用意 = 让人看见物体是一本「名字 → 数组」的字典，名字就是键）；文件里带来的不认识的列 = 原样显示它的名字。
// 同一个意思同一个名字（不要让人学两套叫法）：两个列名共用一个显示名只许是 SAME_LABEL 里登记过的（守卫 test/attribute-names.test.ts）。
// 叫法沿用界面上已经有的词：手标菜单「标成棱 / 标成平滑」、「接缝」、硬表面的「软边橡皮」「折缝：软边」、「隐藏」、「材质」。硬表面的材质挂在面的一侧，分组标题写「面的一侧」。

import { UV_AT_COL, UV_SET_COL } from "../scene/uv.ts";

/** 列名（保留名 + 贴图坐标那两列；那两列的名字只在 scene/uv.ts 写，守卫 paint-start-guard）→ 显示名。 */
export const ATTR_NAMES: Readonly<Record<string, string>> = {
  sharp_edge: "棱", smooth: "平滑", soft: "软边", uv_seam: "接缝", hide_edge: "隐藏", curve: "曲线", fold: "折线",
  hide_poly: "隐藏", material_index: "材质",
  [UV_SET_COL.id]: "画布代号", [UV_AT_COL.id]: "贴图坐标",
};
/** 意思相同、用同一个显示名的几个列名（挂在不同的图元上）。 */
export const SAME_LABEL: readonly { readonly label: string; readonly ids: readonly string[] }[] = [
  { label: "隐藏", ids: ["hide_edge", "hide_poly"] },
];

/** 一列的显示：中文名 + 原名（小灰字）；不认识的 = 原样的名字、不另带原名。 */
export function attrName(id: string): { label: string; code: string | null } {
  const zh = ATTR_NAMES[id];
  return zh ? { label: zh, code: id } : { label: id, code: null };
}
/** 类型的说法：布尔 = 是 / 否，整数 = 整数，每个几个小数（attr/column-def.ts typeName：bool / int / floats:n）。 */
export function typeSay(type: string): string {
  if (type === "bool") return "是 / 否";
  if (type === "int") return "整数";
  const m = /^floats:(\d+)$/.exec(type);
  return m ? `${m[1]} 个小数` : type;
}
/** 大小：B / KB / MB。 */
export function bytesSay(n: number): string {
  return n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}
