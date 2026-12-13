// src/systems/uv/index.ts —— UV 系统：系统层的一家，对外只交命令的登记（一个 ApiModule，前缀 uv.）。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 5 刀）。
// user 12-09：「paint和uv分开来同意」。
// 这一家知道：面在画布上的位置（角上的一列，一格两个数，单位 = 格）；一张面怎么摊平（./flatten.ts）；什么叫没有位置（问小库 place-on-canvas）；
//   uv_policy 这个 property 的样子和号（./property.ts；绘制工单第 10 刀起，第 15 刀从 uv_layout 改成 uv_policy）：一个 UV map 怎么 unwrap、怎么 pack。
// 这一家不知道：像素、图、image_mapping、笔、谁叫它、哪一列是谁的 UV（列的名字是叫的人给的）。
// 怎么给一块一块找空地是小库 src/utilities/uv-packing 的事（它不认识面）。
// 对外交两样：UV_API（命令的登记）、UV_REGISTRATION（uv_policy 的定义，放进文档的登记单）。
// 登记：总接线 src/app/boot.ts 的 API_MODULES、scripts/gen-commands.mts 的 PRODUCT_API_MODULES 各一行。
import { version } from "../../backward-compatibility/index.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { UV_COMMANDS } from "./commands.ts";

export { DEFAULT_PACK_MARGIN, PACK_KEY, POLICY_GROUP, UNWRAP_KEY, UNWRAP_METHOD, UV_POLICY, UV_POLICY_ITEMS, UV_POLICY_VERSION, UV_REGISTRATION, readUvPolicyEntry, uvPolicyWrites } from "./property.ts";
export type { UvPolicyEntry } from "./property.ts";

/** uv 这个模块。号从 1.0.0 起：uv.layout、uv.snap。1.1.0（2026-12-10，绘制工单第 10 刀）：uv.layout 多一个可以省的参数 method；方法和密度记在 uv_layout 里。
 *  2.0.0（2026-12-11 改名施工）；同一个 major 轮里（2026-12-12，绘制工单第 15 刀）uv.layout 拆成 uv.unwrap、uv.pack、uv.unwrap_pack，设置改记在 uv_policy 里，不另升 major。 */
export const UV_API: ApiModule<CommandNamesOf<typeof UV_COMMANDS>> = Object.freeze({ prefix: "uv", version: version(2, 0, 0), layer: "system", commands: UV_COMMANDS });
