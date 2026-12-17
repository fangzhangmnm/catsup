// src/systems/uv/index.ts —— UV 系统：系统层的一家，对外只交命令的登记（一个 ApiModule，前缀 uv.）。
// created 2026-12-09 by Claude Fable 5.2（绘制工单 ai-docs/20261209-paint-workorder.md 第 5 刀）。
// user 12-09：「paint和uv分开来同意」。
// 这一家知道：面在画布上的位置（角上的一列，一格两个数，单位 = 格）；一张面怎么摊平（./flatten.ts）；什么叫没有位置（问小库 place-on-canvas）。
// 这一家不知道：像素、图、image_mapping、笔、谁叫它、哪一列是谁的 UV（列的名字是叫的人给的）；uv_policy、哪个 UV map 自动铺（auto uv，src/systems/auto-uv/；
//   绘制工单第 26 刀 2026-12-13 搬走的）。方法、texel density、margin 都是叫的人明写的参数。
// 怎么给一块一块找空地是小库 src/utilities/uv-packing 的事（它不认识面）。
// 对外只交 UV_API（命令的登记）。
// 登记：总接线 src/app/boot.ts 的 API_MODULES、scripts/gen-commands.mts 的 PRODUCT_API_MODULES 各一行。
import { version } from "../../backward-compatibility/index.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { UV_COMMANDS } from "./commands.ts";

/** uv 这个模块。号从 1.0.0 起：uv.layout、uv.snap。1.1.0（2026-12-10，绘制工单第 10 刀）：uv.layout 多一个可以省的参数 method；方法和密度记在 uv_layout 里。
 *  2.0.0（2026-12-11 改名施工）；同一个 major 轮里（2026-12-12，绘制工单第 15 刀）uv.layout 拆成 uv.unwrap、uv.pack、uv.unwrap_pack，设置改记在 uv_policy 里，不另升 major。
 *  2026-12-13（绘制工单第 26 刀）同一个 major 轮里（改名那一轮还开着，api/open-major-round.txt），不另升 major，照旧 2.0.0（user 12-13 先说「升」到 3.0.0，知道那一轮还开着之后：「好，那么改回来」）：uv.unwrap、uv.pack、uv.unwrap_pack 不再读 uv_policy，方法、texel_density、margin 是必填的参数；uv_policy 的定义搬到 auto uv。
 *  2.1.0（2026-12-16，绘制返工工单第 10 刀）：多 uv.delete_uvs。2.2.0（2026-12-16，texel 的映射第 8 刀）：uv.pack 交回的多 shifts（每张挪了的面平移几格）。2.3.0（2026-12-17，绘制工单第 89 刀）：多 uv.scale。 */
export const UV_API: ApiModule<CommandNamesOf<typeof UV_COMMANDS>> = Object.freeze({ prefix: "uv", version: version(2, 3, 0), layer: "system", commands: UV_COMMANDS });
