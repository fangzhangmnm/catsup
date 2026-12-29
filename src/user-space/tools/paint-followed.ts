// src/user-space/tools/paint-followed.ts —— 改了面之后画跟没跟上（paint.faces_changed 说的话）→ 提示行后面接的半句。
// created 2026-12-28 by Claude Code。user 12-28：并面「给新面重新铺一块 UV，把两半的画搬过去，并提示一句。 同意，当然」。
// 两处用同一份：工具落定之后（./base.ts，每把工具都经过那里）、命令说的话那张对照表（../interaction/command-say.ts）。
// 手动的 UV map 上只有并面说一句：抄出来的面和原来的面占着同一块，在手动的 UV map 上是人自己可以要的，不提。
interface Said { readonly code: string }
type Followed = Said & { readonly joined?: unknown; readonly copied?: unknown; readonly reason?: unknown };

/** 画跟没跟上那几句以外的话（auto uv 说「不归它管」的那一句已经在 paintNotFollowed 里了，也算画的）。 */
export function withoutPaintFollowed<T extends Said>(comments: readonly T[]): readonly T[] {
  const reasons = new Set(comments.filter((c) => c.code === "paintNotFollowed").map((c) => (c as Followed).reason));
  return comments.filter((c) => c.code !== "paintFollowed" && c.code !== "paintNotFollowed" && !reasons.has(c.code));
}
/** 半句；没有要说的 = 空。 */
export function paintFollowedText(comments: readonly Said[]): string {
  const sum = (code: string, k: "joined" | "copied"): number => comments.filter((c) => c.code === code).reduce((n, c) => n + Number((c as Followed)[k] ?? 0), 0);
  const joined = sum("paintFollowed", "joined"), copied = sum("paintFollowed", "copied");
  const left = comments.filter((c) => c.code === "paintNotFollowed" && Number((c as Followed).joined ?? 0) > 0) as readonly Followed[];
  return [
    joined ? `并出来的 ${joined} 张面重新铺了 UV，原来的画搬过去了` : "",
    copied ? `抄出来的 ${copied} 张面各有自己的一份画` : "",
    left.length ? `并出来的 ${left.reduce((n, c) => n + Number(c.joined), 0)} 张面，UV 和画没动：${left.some((c) => c.reason === "imageNotPaintable") ? "有一张图这里画不了" : "UV map 不归自动管"}` : "",
  ].filter((x) => x).join("；");
}
