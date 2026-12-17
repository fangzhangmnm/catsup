import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { UV_COMMANDS } from "./commands.ts";
/** uv 这个模块。号从 1.0.0 起：uv.layout、uv.snap。1.1.0（2026-12-10，绘制工单第 10 刀）：uv.layout 多一个可以省的参数 method；方法和密度记在 uv_layout 里。
 *  2.0.0（2026-12-11 改名施工）；同一个 major 轮里（2026-12-12，绘制工单第 15 刀）uv.layout 拆成 uv.unwrap、uv.pack、uv.unwrap_pack，设置改记在 uv_policy 里，不另升 major。
 *  2026-12-13（绘制工单第 26 刀）同一个 major 轮里（改名那一轮还开着，api/open-major-round.txt），不另升 major，照旧 2.0.0（user 12-13 先说「升」到 3.0.0，知道那一轮还开着之后：「好，那么改回来」）：uv.unwrap、uv.pack、uv.unwrap_pack 不再读 uv_policy，方法、texel_density、margin 是必填的参数；uv_policy 的定义搬到 auto uv。
 *  2.1.0（2026-12-16，绘制返工工单第 10 刀）：多 uv.delete_uvs。2.2.0（2026-12-16，texel 的映射第 8 刀）：uv.pack 交回的多 shifts（每张挪了的面平移几格）。2.3.0（2026-12-17，绘制工单第 89 刀）：多 uv.scale。 */
export declare const UV_API: ApiModule<CommandNamesOf<typeof UV_COMMANDS>>;
