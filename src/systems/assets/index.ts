// src/systems/assets/index.ts —— asset 系统：系统层的一家，管资源的清理。对外交命令的登记（前缀 asset.）和一个读法。
// created 2026-12-17 by Claude Opus 5.5（设计 = ai-docs/20261217-orphan-cleanup-design.md，Claude Fable 5.2；user 12-17：「都同意」）。上岸表第 172 件。
// user 12-04：「asset也可以有自己的系统。嗯我觉得还是可以的，比如一些孤儿管理」。
// 这一家知道：政策——管哪几种、谁算根、什么时候不给清（./orphans.ts）；删之前核对（./commands.ts）。
// 这一家不知道：什么算引用、从根走不走得到、怎么删一样东西（元婴的 orphans() 和 document.asset.delete）；怎么问人、怎么排成行（用户态）。
// 没有后台、没有自动：只在有人叫的时候做。
// 登记：总接线 src/app/boot.ts 的 API_MODULES、scripts/gen-commands.mts 的 PRODUCT_API_MODULES 各一行。
import { version } from "../../backward-compatibility/index.ts";
import type { ApiModule, CommandNamesOf } from "../api/registry.ts";
import { ASSET_COMMANDS } from "./commands.ts";

export { CLEANABLE_TYPES, cleanableOrphans, type CleanableOrphans } from "./orphans.ts";

/** asset 这个模块。1.0.0（2026-12-17）：asset.delete_orphans。 */
export const ASSET_API: ApiModule<CommandNamesOf<typeof ASSET_COMMANDS>> = Object.freeze({ prefix: "asset", version: version(1, 0, 0), layer: "system", commands: ASSET_COMMANDS });
