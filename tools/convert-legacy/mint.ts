// tools/convert-legacy/mint.ts —— 转换时新铸的身份要能重现（同一份老文件转两次，字节一样）。
// 从「来源的身份 + 用途」算出来：sha256 取 16 字节，写成 v4 的样子（现行的 isGuid 只认 v4）。
// 第二段丙（11-17）：契约号改成 3，算出来的身份跟着换一套；第一稿转出来的包不留（只在检疫目录旁边，不是作品）。
// created 2026-11-17 by Claude Opus 5.5（Catsup小弟，第二段丙；从 convert.ts 拆出来，read-legacy.ts 也用）
// 刀 5 丁（2026-11-18）：第四稿不再新铸树和最上面的物体，这里只剩现行读法现铸身份那一种用（read-legacy.ts）。种子里的「contract 3」不跟着换：
//   同一份老文件铸出来的身份和第三稿那一轮转的一样，不为换契约号再换一套。
import crypto from "node:crypto";

export type Guid = string;

export function mintFrom(source: string, purpose: string): Guid {
  const b = crypto.createHash("sha256").update(`catsup contract 3 conversion / ${purpose} / ${source}`).digest().subarray(0, 16);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
