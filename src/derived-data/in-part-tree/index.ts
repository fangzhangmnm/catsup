// src/derived-data/in-part-tree/index.ts —— derived query（派生查询）「一样东西在不在部件树里」（上岸表第 111 件）。
// created 2026-11-30 by Claude Fable 5.2。讨论和原话 = ai-docs/talks/20261129-non-truth-columns-in-yuanying-and-derived-data-lifetime.md 第二十四到二十九轮。
// user 11-29：「应该是专门有一个管谁在部件树里面与否的中心化的机制吧」「「在不在部件树里」 这个当然不在财政部……我们确实是需要一个深模块窄接口管这个」
//   「derived query 可以」。
//
// derived query 是什么（名字 user 定的）：派生数据这一家的——住 src/derived-data/，输入同样只有三类（元婴、别的派生数据、壳更新的参数），同样不认识上面任何一家。
//   它不存任何东西：每次问都当场从输入答。所以不订阅、不上名单、不继承基类 DerivedData（基类里的东西都是为「留着的那几份」服务的）。
//   留着的派生数据如果要拿一条 derived query 当输入：derived query 自己没有变动可交，下游得去订阅它读的那些上游。现在没有这样的用法。
//   这是第一条 derived query，先写成一个普通的函数；有了第二条再看要不要立共同的形状。
//
// 这一条怎么答：读 occurrence 的表（../occurrences）现成的 occurrencesOf——这个根的表里有没有摆着这样东西的行。
//   · 根自己那样东西 = 根那一行，在。
//   · 藏着的、关了层的眼睛的那一枝在表里照样有行，在（藏起来不算不在）。
//   · 绕回来的、找不到的那一行自己在；它下面没有行，只在它下面被摆着的东西不在。
//   · 一样东西被一个定义摆着、摆它的定义自己没被这个根摆 = 不在（部件图答不了的那一种）。
// 哪个根是配置进来的（user 11-29：「如果你说的是generic的，那么应该可以配置」「以后会有多场景编辑，但是以后处理，现在先按简单的做」）：现在只收一个根。
// 代价（指导意见，没量）：问一次 = occurrence 的表先把账补上，再查一次它里面的索引；不随场景大小涨。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { Occurrences } from "../occurrences/index.ts";

/** 开这一条 derived query：src = 文档（给一个根，交这个根的 occurrence 的表）；root = 哪一棵部件树的根。交回问法：这样东西在不在这棵部件树里。 */
export function inPartTree(src: { occurrences(root: Guid): Occurrences }, root: Guid): (thing: Guid) => boolean {
  if (!src || typeof src.occurrences !== "function") throw new Error("inPartTree: src is the document (instances(root))");
  if (typeof root !== "string" || !root) throw new Error("inPartTree: root is a non-empty guid");
  return (thing) => src.occurrences(root).occurrencesOf(thing).length > 0;
}
