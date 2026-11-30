// src/systems/resource-management/index.ts —— 财政部（resource management）：管内存回收的节律（上岸表第 111 件）。
// created 2026-11-30 by Claude Fable 5.2。讨论和原话 = ai-docs/talks/20261129-non-truth-columns-in-yuanying-and-derived-data-lifetime.md 第二十四到三十轮。
// user 11-29：「现在的情况听起来像derived data自律的管释放。我觉得应该财政部管？」「财政部之前我说了只是规则表格，太绝对。它可以有“行政能力”」
//   「财政部管内存回收的节律」；11-30：「财政部是系统吗？是的话那么叫resource-management 放systems里面」。
//
// 它是系统层的一家：只读数据基座、叫数据基座上被叫才做的动作（派生数据的「照问法放」），不 import 别的系统，数据基座不认识它。
// 分工：派生数据只保新鲜、不判断留不留；「在不在部件树里」由 derived query 回答（src/derived-data/in-part-tree），不住这里；
//   这里只有两样——什么时候过一遍（节律）、照哪条规矩放。
// 现在的节律：壳说「一步落定了」（一条命令落定、撤销、重做之后，手势进行中不说）就过一遍。壳只报时机，过不过由这里定。
//   别的时机（user 11-30：WeebPaint 里是空闲时）遇到了再加。
// 现在的规矩只有一条：不在部件树里的放。不带时限——「很久没被问过」不是放的理由（上岸表第 94 件：物体排得稠密）。
//   一样东西被删了，派生数据自己当场放（自律的那一层）；这一条顺带盖住删除，是第二层。
// 代价（指导意见，没量）：过一遍 = 键是几何的那几样派生数据留着的份数，每份问一次 derived query。人按一下的事，不在每帧的路上。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { InstancedObjects } from "../../derived-data/instanced-objects/index.ts";
import { inPartTree } from "../../derived-data/in-part-tree/index.ts";
import { releaseGeometryDerivedData } from "../../derived-data/of-document.ts";

export interface ResourceManagement {
  /** 壳报时机：一步落定了。 */
  stepSettled(): void;
}

/** 开这份文档的财政部。doc = 文档；root = 部件树的根（现在只配壳开着的那一个场景的根；多场景到时候再处理）。 */
export function openResourceManagement(doc: { instances(root: Guid): InstancedObjects; readonly derived: object }, root: Guid): ResourceManagement {
  const inTree = inPartTree(doc, root);
  return Object.freeze({
    stepSettled(): void { releaseGeometryDerivedData(doc, inTree); },
  });
}
