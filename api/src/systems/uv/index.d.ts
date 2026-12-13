import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { UV_COMMANDS } from "./commands.ts";
export { DEFAULT_PACK_MARGIN, PACK_KEY, POLICY_GROUP, UNWRAP_KEY, UNWRAP_METHOD, UV_POLICY, UV_POLICY_ITEMS, UV_POLICY_VERSION, UV_REGISTRATION, readUvPolicyEntry, uvPolicyWrites } from "./property.ts";
export type { UvPolicyEntry } from "./property.ts";
/** uv 这个模块。号从 1.0.0 起：uv.layout、uv.snap。1.1.0（2026-12-10，绘制工单第 10 刀）：uv.layout 多一个可以省的参数 method；方法和密度记在 uv_layout 里。
 *  2.0.0（2026-12-11 改名施工）；同一个 major 轮里（2026-12-12，绘制工单第 15 刀）uv.layout 拆成 uv.unwrap、uv.pack、uv.unwrap_pack，设置改记在 uv_policy 里，不另升 major。 */
export declare const UV_API: ApiModule<CommandNamesOf<typeof UV_COMMANDS>>;
