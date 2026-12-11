// src/systems/parts/make-unique-call.ts —— 做成唯一这一条调用怎么拼：只有这一份（右键「做成唯一」、物件设置窗口的「做成唯一」都叫它）。
// created 2026-12-10 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 9 刀）。
// part.make_unique 要叫的人给新的 GUID：定义自己的一个，加上定义沿归属的引用走到的每样东西各一个（画过的定义 = 它的图）。
// 走到哪些问依赖图的 ownClosure；这里不认识 image_mapping，不知道被归属的是图。
import type { Guid } from "../../document-model/asset-workpiece/index.ts";

/** asset = 这几个部件摆的那个定义；mint = 铸一个新的 GUID。 */
export function makeUniqueCall(
  dependency: { ownClosure(guid: Guid): readonly Guid[] }, owner: Guid, parts: readonly string[], asset: Guid, mint: () => Guid,
): { readonly name: "part.make_unique"; readonly args: { readonly owner: Guid; readonly parts: string[]; readonly new_asset: Guid; readonly owned?: Record<string, Guid> } } {
  const guid = mint(), closure = dependency.ownClosure(asset);
  if (!closure.length) return { name: "part.make_unique", args: { owner, parts: [...parts], new_asset: guid } };
  const owned: Record<string, Guid> = {};
  for (const o of closure) owned[o] = mint();
  return { name: "part.make_unique", args: { owner, parts: [...parts], new_asset: guid, owned } };
}
