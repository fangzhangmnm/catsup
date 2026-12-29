import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { AUTO_UV_COMMANDS } from "./commands.ts";
export { AUTO_UV_REGISTRATION, DEFAULT_PACK_MARGIN, PACK_KEY, POLICY_GROUP, UNWRAP_KEY, UNWRAP_METHOD, UV_POLICY, UV_POLICY_ITEMS, UV_POLICY_VERSION, readUvPolicyEntry, uvPolicyWrites } from "./property.ts";
export { TEXEL_DENSITY_SCALE, texelDensityScaleOf } from "./density-scale.ts";
export type { UvPolicyEntry } from "./property.ts";
export { AUTO_UV_COMMANDS } from "./commands.ts";
/** auto_uv 这个模块。1.0.0（2026-12-13，绘制工单第 26 刀）：auto_uv.unwrap_pack、auto_uv.pack。1.1.0（2026-12-13，绘制工单第 29 刀）：多 auto_uv.receive。1.2.0（2026-12-13，绘制工单第 30 刀）：auto_uv.receive 多可以省的 from。1.3.0（2026-12-16，绘制返工工单第 10 刀）：多 auto_uv.delete_uvs。1.4.0（2026-12-16，texel 的映射第 8 刀）：auto_uv.pack、auto_uv.receive 交回的多 shifts（每张挪了的面平移几格）。1.5.0（2026-12-17，绘制工单第 66 刀）：多 auto_uv.set_texel_density_scale、auto_uv.faces_arrived，auto_uv.unwrap_pack 多可以省的 times。 1.6.0（2026-12-28 Claude Code）：多 auto_uv.delete_policy。 */
export declare const AUTO_UV_API: ApiModule<CommandNamesOf<typeof AUTO_UV_COMMANDS>>;
