// tools/convert-legacy/builtins.ts —— 内置的东西在新文件里怎么写，和老文件里那几个「全零加序号」怎么认。
// 契约第三稿第三节、第六节最后一行（定，1.52）：程序里写死的 GUID 也是写代码时随机铸的一个，不用全零加序号；转老文件时照这张表换。
// 施工单第十六节第 3 条：「新的那几个你现在随机铸，写成常数」——默认层那个是 2026-11-17 用 crypto.randomUUID() 铸的，以后不再改。
// 第三十七节（2026-11-17，Claude Opus 5.5，Catsup小弟；提案 c9970547 第二节）：内置的正面 / 背面材质拿掉。
//   新文件里「没上材质」= 那一格 .has 是假、值写 0；老文件材质槽里指着老的内置正面 / 背面的，那一格转成空。画成什么样归画风，不补偿。
// 现在只有转换工具用；app 改读第三稿的文件时，默认层这个常数搬到 app 认内置东西的那一层（搬，不另铸）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟，第二段丙）
import { BUILTIN_BACK_GUID, BUILTIN_FRONT_GUID } from "../../src/identity/guid.ts";
import type { Guid } from "./mint.ts";

/** 默认层（老文件的层表里本来就有这一行：id 0，名字「默认」）。 */
export const DEFAULT_LAYER: Guid = "51a5affc-dee2-4945-8512-fae5f7143f02";

/** 老 GUID → 新 GUID（只剩默认层）。 */
export const OLD_TO_NEW: ReadonlyMap<Guid, Guid> = new Map([
  ["00000000-0000-4000-8000-000000000000", DEFAULT_LAYER],
]);
/** 写进新文件的 GUID：内置的照表换，别的原样。 */
export const newGuidOf = (g: Guid): Guid => OLD_TO_NEW.get(g) ?? g;
/** 老文件里的内置正面 / 背面材质（现行读法 src/identity/guid.ts 那两个）：材质槽里指着它们的，新文件里那一格是空。 */
export const OLD_BUILTIN_MATERIALS: ReadonlySet<Guid> = new Set([BUILTIN_FRONT_GUID, BUILTIN_BACK_GUID]);
/** 老材质槽号 v 在新文件里指着哪个材质：负数、内置材质 = 空（null）。槽号越界 / 空槽照旧由调的人拒。 */
export const isRealMaterial = (g: Guid | null | undefined): g is Guid => typeof g === "string" && !OLD_BUILTIN_MATERIALS.has(g);
