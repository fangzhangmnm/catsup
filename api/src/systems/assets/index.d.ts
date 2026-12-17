import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { ASSET_COMMANDS } from "./commands.ts";
export { CLEANABLE_TYPES, cleanableOrphans, type CleanableOrphans } from "./orphans.ts";
/** asset 这个模块。1.0.0（2026-12-17）：asset.delete_orphans。 */
export declare const ASSET_API: ApiModule<CommandNamesOf<typeof ASSET_COMMANDS>>;
