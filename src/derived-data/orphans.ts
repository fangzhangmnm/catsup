// src/derived-data/orphans.ts —— 孤儿几何：一份几何还在文档里、但没有任何部件摆着它。它的「一份几何留一份」的派生数据该放（上岸表第 106 件）。
// created 2026-11-29 by Claude Opus 5.5。user 11-29：孤儿几何「放」；两条做法里「选2」（走交细账的口）。
// 口的样子（UnkeyedDerivedData 的 details / tell、部件图报有无翻转、整份重算 = 全部放、经 document.derived.get("parts") 接、显示那两样一起放）
//   是 Claude Opus 5.5 定的实验性做法，先做出来看；user 11-29：「这几条都算你决定的实验性，先做的看，而不是我批准的权威」。
// 这里只写两样：细账的形状（PlacementTurn），和听它的派生数据共用的那一个翻法（releaseOrphans）。不认识部件图：谁交这个形状都行，接线在 ./of-document.ts。
// 用它的：三角形的缓存、吸附对象、交给显示的三角形和线、几何的外框。
// 管不到的一种（照第 106 件那一行）：一份几何被一个定义摆着，而那个定义自己没被场景摆——照部件图这份几何不算孤儿几何，不放；要管到得认识根，没定。
// 场景自己那份几何从来没有部件摆，不会翻转，也就不会被放。
import type { Guid } from "../document-model/asset-workpiece/index.ts";
import type { DerivedDataInput, DerivedDataMark } from "./base.ts";

/** 一份几何「有没有部件摆着」翻转了：placed = false 是刚刚没有部件摆了，true 是又有了。次数从 2 变 1 这种不报。 */
export interface PlacementTurn { readonly asset: Guid; readonly placed: boolean }
/** 交「有没有部件摆着」翻转的输入；"all" = 说不出是哪几份（部件图整份从头算过），全部可能变了。 */
export type PlacementTurns = DerivedDataInput<readonly PlacementTurn[] | "all">;

/** 听 PlacementTurns 的翻法：刚刚没有部件摆了、而且留着 = 放掉；"all" = 留着的全部放掉（下一次问到重算，只会慢）。又有部件摆了 = 不用做什么（问到才算）。 */
export function releaseOrphans(turns: readonly PlacementTurn[] | "all", mark: DerivedDataMark<Guid>): void {
  if (turns === "all") { mark.all("gone"); return; }
  for (const t of turns) if (!t.placed && mark.kept(t.asset)) mark(t.asset, "gone");
}
