// tools/convert-legacy/builtins.ts —— 老文件里那几个「全零加序号」的内置东西怎么认。
// 第三十七节（2026-11-17，Claude Opus 5.5，Catsup小弟；提案 c9970547 第二节）：内置的正面 / 背面材质拿掉。
//   新文件里「没上材质」= 那一格 .has 是假、值写 0；老文件材质槽里指着老的内置正面 / 背面的，那一格转成空。画成什么样归画风，不补偿。
// 第四十一节（刀 5 丁，2026-11-18，Claude Opus 5.5，Catsup小弟）：没有默认层。第二段丙铸的那个新的默认层 GUID 和「老 → 新」的对照表拿掉；
//   老文件的默认层那一行不转，在它上面的部件不写 in_layer（convert.ts）。这里只留认它用的老 GUID。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟，第二段丙）
import { BUILTIN_BACK_GUID, BUILTIN_FRONT_GUID, DEFAULT_LAYER_GUID } from "../../src/identity/guid.ts";
import type { Guid } from "./mint.ts";

/** 老文件的默认层（现行读法给层表 id 0 那一行的 GUID）。新文件里没有它。 */
export const OLD_DEFAULT_LAYER: Guid = DEFAULT_LAYER_GUID;
/** 老文件里的内置正面 / 背面材质（现行读法 src/identity/guid.ts 那两个）：材质槽里指着它们的，新文件里那一格是空。 */
export const OLD_BUILTIN_MATERIALS: ReadonlySet<Guid> = new Set([BUILTIN_FRONT_GUID, BUILTIN_BACK_GUID]);
/** 老材质槽号 v 在新文件里指着哪个材质：负数、内置材质 = 空（null）。槽号越界 / 空槽照旧由调的人拒。 */
export const isRealMaterial = (g: Guid | null | undefined): g is Guid => typeof g === "string" && !OLD_BUILTIN_MATERIALS.has(g);
