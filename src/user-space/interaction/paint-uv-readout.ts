// src/user-space/interaction/paint-uv-readout.ts —— 工具仪表盘上那一格只读的读数：paint target 那一项的 UV 是自动还是手动（绘制工单第 33 刀）。
// created 2026-12-14 by Claude Opus 5.5。第 22 刀这一句披露在顶栏的 paint target 那一格里；第 33 刀 paint target 改由大纲窗的图层页点着的 image 定、顶栏那一格拿掉，
//   披露挪到工具仪表盘（user 12-13 定的三样之一）。只在绘制模式下露；只读（DISCLOSURE_GROUP，点不了）。
// 每样知识的主人：image_mapping 怎么读 = 绘制系统（readImageMapping）；uv_policy 的一个条目怎么读 = auto uv（readUvPolicyEntry）。这里只把它们说成一格。
// per_face = 自动；manual、没有指派 = 手动（user 12-10：没有条目的列当成手动）。
import { uiText } from "../../controller/ui-language.ts";
import type { AssetDoc, AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import type { EnumOption } from "../../controller/tool-options.ts";
import { IMAGE_MAPPING, readImageMapping } from "../../systems/paint/index.ts";
import { UNWRAP_METHOD, UV_POLICY, readUvPolicyEntry } from "../../systems/auto-uv/index.ts";
import { DISCLOSURE_GROUP, type InteractionField } from "./ui-interface.ts";
import { NO_SCENE } from "../tools/base.ts";

type Uv = "auto" | "manual" | "none";
/** 这一格的声明：三档的意思是固定的，这一刻为什么是这一档写在 hint 里（每次现做）。 */
const def = (hint: string): EnumOption => ({ kind: "enum", label: "UV", scope: "session", pinned: "bar", def: "none", values: [
  { id: "auto", label: uiText("自动 UV", "Auto UV"), hint },
  { id: "manual", label: uiText("手动 UV", "Manual UV"), hint },
  { id: "none", label: uiText("没有 UV", "No UVs"), hint },
] });

/** asset = 现在这一层摆的定义（编辑器场景读不出来 = null）；target = paint target。 */
export function paintUvReadout(reader: AssetReader, asset: Guid | null, target: string): InteractionField {
  const field = (value: Uv, hint: string): InteractionField => ({ group: DISCLOSURE_GROUP, key: "paintUv", def: def(hint), value, readOnly: true });
  if (asset === null) return field("none", NO_SCENE);
  const props = reader.find(asset, []) as AssetDoc | undefined;
  const row = readImageMapping(props?.[IMAGE_MAPPING]).find((r) => r.name === target);
  if (!row) return field("none", `这一层的定义里没有「${target}」这一项（还没创建画布）`);
  const entry = readUvPolicyEntry(props?.[UV_POLICY], row.uv);
  if (entry === "unreadable") return field("none", `照 UV map「${row.uv}」· uv_policy 读不懂`);
  const method = entry.entry?.method;
  if (method === UNWRAP_METHOD.perFace) return field("auto", `照 UV map「${row.uv}」· 自动 UV（每张 face 一块）：笔碰到没有位置的面当场铺`);
  const why = entry.entry === null ? "没有指派" : method === UNWRAP_METHOD.manual ? "写着手动" : `方法「${method ?? "没写"}」这个程序不认识`;
  return field("manual", `照 UV map「${row.uv}」· 手动 UV（${why}）：笔碰到没有位置的面画不上，要人先铺`);
}
