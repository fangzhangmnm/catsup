// tools/convert-legacy/builtins.ts —— 内置的东西在新文件里的 GUID，和老文件里那几个「全零加序号」的对照表。
// 契约第三稿第三节、第六节最后一行（定，1.52）：程序里写死的 GUID 也是写代码时随机铸的一个，不用全零加序号；转老文件时照这张表换。
// 施工单第十六节第 3 条：「新的那几个你现在随机铸，写成常数」——下面三个是 2026-11-17 用 crypto.randomUUID() 铸的，以后不再改。
// 现在只有转换工具用；app 改读第三稿的文件时，这三个常数搬到 app 认内置东西的那一层（搬，不另铸）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟，第二段丙）
import type { Guid } from "./mint.ts";

/** 默认层（老文件的层表里本来就有这一行：id 0，名字「默认」）。 */
export const DEFAULT_LAYER: Guid = "51a5affc-dee2-4945-8512-fae5f7143f02";
/** 内置的默认正面材质（老的写入器从来不写它：默认正面 = 槽缺；读到了也照表换）。 */
export const BUILTIN_FRONT: Guid = "31426322-7b25-4769-bd58-90d56bd14f58";
/** 内置的默认背面材质（几何的材质槽里明着写；不进材质的表，common 里没有它这一行）。 */
export const BUILTIN_BACK: Guid = "905b1f3f-fa65-4c08-9d65-7d90f524a411";

/** 老 GUID → 新 GUID（src/identity/guid.ts 里那三个）。 */
export const OLD_TO_NEW: ReadonlyMap<Guid, Guid> = new Map([
  ["00000000-0000-4000-8000-000000000000", DEFAULT_LAYER],
  ["00000000-0000-4000-8000-000000000001", BUILTIN_FRONT],
  ["00000000-0000-4000-8000-000000000002", BUILTIN_BACK],
]);
/** 写进新文件的 GUID：内置的照表换，别的原样。 */
export const newGuidOf = (g: Guid): Guid => OLD_TO_NEW.get(g) ?? g;
/** 新文件里允许指着、但 common 里不占行的（几何的材质槽里的内置材质）。 */
export const BUILTIN_NOT_IN_COMMON: ReadonlySet<Guid> = new Set([BUILTIN_FRONT, BUILTIN_BACK]);
