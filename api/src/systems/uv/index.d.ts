import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { UV_COMMANDS } from "./commands.ts";
export { LAYOUT_ENTRY, LAYOUT_METHOD, UV_LAYOUT, UV_LAYOUT_ITEMS, UV_LAYOUT_VERSION, UV_REGISTRATION, readUvLayoutEntry } from "./property.ts";
export type { UvLayoutEntry } from "./property.ts";
/** uv 这个模块。号从 1.0.0 起：uv.layout、uv.snap。1.1.0（2026-12-10，绘制工单第 10 刀）：uv.layout 多一个可以省的参数 method；方法和密度记在 uv_layout 里。 */
export declare const UV_API: ApiModule<CommandNamesOf<typeof UV_COMMANDS>>;
