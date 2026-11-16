// tools/convert-legacy/read-legacy.ts —— 用现行读法（readCatsup）读老文件，但让它现铸的 GUID 能重现。
// 为什么：definitions 7.0 之前存的文件里，定义（和别的一些条目）没写身份，现行读法每次打开都随机铸一个（src/identity/guid.ts mintGuid）。
// 契约稿第六节要「新铸的要能重现（同一份文件转两次结果一样）」，所以这里借身份层本来就有的录音带：
//   ① recordMints 读一遍，数出这份文件要铸几个；② 按「文件字节的 sha256 + 第几个」算出同样多个 v4；③ replayMints 放回去再读一遍。
// replayMints 铸多铸少都会抛 = 现行读法要是有别的不确定，这里当场露出来，不会悄悄换成随机的。src/ 一行不改。
// created 2026-11-16 by Claude Opus 5.5（统筹 11-16 夜契约稿第十节施工单；交付前跨进程比两次时查出 15 / 22 份不一样）
import crypto from "node:crypto";
import { readCatsup } from "../../src/format/read.ts";
import { recordMints, replayMints, type Guid } from "../../src/identity/guid.ts";
import { mintFrom } from "./convert.ts";

export type LegacyDoc = ReturnType<typeof readCatsup>;

export function readLegacy(bytes: Uint8Array): { doc: LegacyDoc; minted: number } {
  let n = -1;
  recordMints(() => readCatsup(bytes), (m: Guid[]) => { n = m.length; });
  const seed = crypto.createHash("sha256").update(bytes).digest("hex");
  const list = Array.from({ length: n }, (_, i) => mintFrom(`${seed}#${i}`, "reader mint"));
  const doc = replayMints(list, () => readCatsup(bytes));
  return { doc, minted: n };
}
