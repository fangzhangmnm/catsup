// src/app/kernel-versions.ts —— 每种 property、每种几何类型现在的号（文件协议大局图第一组：它们是三维内核的客户，各有各的号）。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 165 件）。
// 这张表为什么住 app 壳：property 的名字、意思的主人是元婴那一层各自的模块（部件和展开、几何类型……），元婴没有一张「有哪些 property」的名单；
//   文件库只认识类型、文件、字节，不认识 property 的名字。号在包里怎么放归文件库，由 app 壳的 src/app/document-file.ts 把这张表递给它。
//   这张表要不要搬到元婴里（每个模块自己交号），等 user 定；搬之前加 property 在这里加一行。
// 名单上没有的 property = 这个程序不认识的：值照旧交给元婴带着（元婴的 property 制度本来就带着不认识的），文件里它那一行的号原样带着。
// 多一种 property = 这里加一行，做完说一声；多一种几何类型要先批（大局图第四组）。升哪一位看大局图第二组；任何一行升 major 要 user 先批。
// 守卫：公共的随机乱走存出来的包里，每个 property 都得在这张表上（test/document-walk-kit.ts）——程序自己写的 property 漏登记会红。
import { version, type Version } from "../backward-compatibility/index.ts";

/** 一种 property 一个名字，放在哪种 asset 上都是它。 */
export const PROPERTY_VERSIONS: Readonly<Record<string, Version>> = Object.freeze({
  name: version(1, 0, 0),
  geometry_type: version(1, 0, 0),
  parts: version(1, 0, 0),
  transform: version(1, 0, 0),
  hidden: version(1, 0, 0),
  locked: version(1, 0, 0),
  select_locked: version(1, 0, 0),
  layer: version(1, 0, 0),
  smooth_default: version(1, 0, 0),
  root: version(1, 0, 0),
  view_layer: version(1, 0, 0),
});

/** 元婴登记着的几何类型（src/document-model/geometry-type）。geometry.safetensors 没有自己的号，跟着这样东西的几何类型的那一行。 */
export const GEOMETRY_TYPE_VERSIONS: Readonly<Record<string, Version>> = Object.freeze({
  mesh: version(1, 0, 0),
  brep: version(1, 0, 0),
  empty: version(1, 0, 0),
});
