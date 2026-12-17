// src/user-space/interaction/asset-name.ts —— 定义的名字：怎么读、没起名时给人看什么、改名这一步怎么交。只有这一份。
// created 2026-12-07 by Claude Fable 5.2。user 12-07：「名字：和层级窗口里的改名是同一个写法，两处都能改」——层级清单（lists/hierarchy.ts）和物件设置窗口
//   （object-window.ts）都叫这里，不各写一遍。写法是从层级清单原样搬出来的，意思没改。
// 一个定义在清单、窗口里用哪个图标（照它的几何类型）也在这里：同样是两扇窗共用的一份。
// 名字住定义的 property name（只有一个值的 property：{ value: 字符串 }）；同一个定义的每一份一起变。
import type { AssetDoc, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { valueIn } from "../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import { renameStep } from "./rename-step.ts";
import { geometryTypeName } from "../../document-model/geometry-type/index.ts";

const NAME = "name";
/** 起了的名字；没起名（没写、空的）= null。 */
export function assetName(reader: AssetReader, asset: Guid): string | null {
  const v = valueIn((reader.find(asset, []) as AssetDoc | undefined)?.[NAME]);
  return typeof v === "string" && v !== "" ? v : null;
}
/** 给人看的叫法：没起名 = 定义的 GUID 的头四位（随手的标签，不是身份）。 */
export const assetLabel = (reader: AssetReader, asset: Guid): string => assetName(reader, asset) ?? asset.slice(0, 4);
/** 把这个定义的名字写成 name 要跑的命令。 */
export const assetNameCalls = (asset: Guid, name: string): readonly ApiCall[] => [{ name: "document.asset.set_property_values", args: { asset, at: [], ids: [NAME], value: { value: name } } }];
/** 把这个定义改名成 to：是一步、进撤销（空的、没变的怎么办 = rename-step.ts）。 */
export function renameAsset(reader: AssetReader, asset: Guid, to: string, d: { step(calls: readonly ApiCall[], label: string, o?: { readonly done?: string }): boolean; refuse(text: string): void }): void {
  renameStep(to, assetName(reader, asset), (name) => assetNameCalls(asset, name), d);
}

const KIND_ICON: Readonly<Record<string, string>> = { mesh: "kind-mesh", brep: "kind-brep", empty: "axes" };
/** 这个定义的图标：照它的几何类型（共享图标库的名字）；别的 = object。 */
export const assetIcon = (reader: AssetReader, asset: Guid): string => KIND_ICON[geometryTypeName(reader, asset) ?? ""] ?? "object";
