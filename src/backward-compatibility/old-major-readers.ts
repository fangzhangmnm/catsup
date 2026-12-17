// src/backward-compatibility/old-major-readers.ts —— 「读旧 major」的代码的登记处。现在一条：几何类型 mesh 2 → 3（列的默认值工单第 3 刀，2026-12-17）。
// created 2026-12-03 by Claude Fable 5.2（上岸表第 164 件；文件协议大局图第二组、第三组「放在哪」）。
//
// 这个文件夹里只为 major 放代码，按客户分子文件夹：src/backward-compatibility/<客户>/。
// patch 和 minor 不放升级代码。模块几乎不升 major（意思要变就换一个新名字）；真升了，
// 那个客户的子文件夹里写一个 OldMajorReader，在下面的表里登记一行。
// 任何客户升 major、加一个「读旧 major」的代码，都要 user 先批（大局图第四组）。
// edited 2026-12-17 by Claude Opus 5.5（列的默认值工单第 2 刀）：登记多一栏 said（弹框里给人看的话）；这条路接通到弹框：
//   有要转的 → src/catsup-file/read.ts 交回单子 → 文档的生命周期问人一次 → 同意 = 带着「同意了」重读，不同意 = 不打开、文件不动。在这里登记一行就有框，别处不用改。
// 还没做的：一个客户要转、它里面的租客也要转（比如内核和 mesh 同时升 major）——单子上只有外面那一条，里面那一条同意之后照转、没有问到。
//   现在只登记着 mesh 一条（几何类型没有租客），碰不到；头一次出现里外都有「读旧 major」的代码时，先改 tree.ts 的 open 让单子列全。

import type { Version } from "./version.ts";
import { MESH_FROM_2 } from "./mesh/from-2.ts";

/** 把一个客户某个旧 major 的内容，直接转成现在这个 major 的样子（不经过中间的 major）。 */
export interface OldMajorReader {
  /** 哪个客户。 */
  readonly who: string;
  /** 读哪个旧 major。 */
  readonly fromMajor: number;
  /** 给人看的说明，写在弹框里：这一条转换改文件里的什么、不改什么。一段中文，由登记的人写；号不用写（弹框自己写从哪一版到哪一版）。 */
  readonly said: string;
  /** 旧的内容 → 现在这个 major 的内容，和它最低需要的号。旧的内容不许改动。旧的内容读不懂 = 抛 Unreadable（这一格算坏了，和别的读不懂的一样办）。 */
  convert(raw: unknown): { readonly raw: unknown; readonly version: Version };
}

export const OLD_MAJOR_READERS: readonly OldMajorReader[] = [MESH_FROM_2];
