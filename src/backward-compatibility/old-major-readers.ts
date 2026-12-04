// src/backward-compatibility/old-major-readers.ts —— 「读旧 major」的代码的登记处。现在是空的。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 164 件；文件协议大局图第二组、第三组「放在哪」）。
//
// 这个文件夹里只为 major 放代码，按客户分子文件夹：src/backward-compatibility/<客户>/。
// patch 和 minor 不放升级代码。模块几乎不升 major（意思要变就换一个新名字）；真升了，
// 那个客户的子文件夹里写一个 OldMajorReader，在下面的表里登记一行。
// 任何客户升 major、加一个「读旧 major」的代码，都要 user 先批（大局图第四组）。

import type { Version } from "./version.ts";

/** 把一个客户某个旧 major 的内容，直接转成现在这个 major 的样子（不经过中间的 major）。 */
export interface OldMajorReader {
  /** 哪个客户。 */
  readonly who: string;
  /** 读哪个旧 major。 */
  readonly fromMajor: number;
  /** 旧的内容 → 现在这个 major 的内容，和它最低需要的号。旧的内容不许改动。 */
  convert(raw: unknown): { readonly raw: unknown; readonly version: Version };
}

export const OLD_MAJOR_READERS: readonly OldMajorReader[] = [];
