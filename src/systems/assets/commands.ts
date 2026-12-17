// src/systems/assets/commands.ts —— asset.* 的命令。
// created 2026-12-17 by Claude Opus 5.5（设计 = ai-docs/20261217-orphan-cleanup-design.md 第三节）。
// asset.delete_orphans 收一份明写的名单，不自己找自己删（user 2026-11-24：「removeorphans不应该是原子命令」）：给人看的名单和删的是同一批。
import type { CommandMapOf } from "../api/registry.ts";
import { defineCommand } from "../api/registry.ts";
import { CommandCanceled } from "../../document-model/command-registry/index.ts";
import { cleanableOrphans } from "./orphans.ts";

const deleteOrphans = defineCommand({
  name: "asset.delete_orphans",
  doc: "Delete definitions and images that nothing in use points at. The list is explicit and checked first: if one of them is in use (reachable from anything that is not a definition or an image), nothing is deleted (notOrphan). If the file holds data this version can't read, nothing is deleted (unreadableData), because that data may point at things. Returns { deleted }.",
  params: {
    assets: { schema: { kind: "list", of: { kind: "guid" }, unique: true }, doc: "The definitions and images to delete." },
  },
  run(ctx, { assets }) {
    const C = "asset.delete_orphans", now = cleanableOrphans(ctx.reader);
    if (now.blocked !== null) throw new CommandCanceled({ code: now.blocked, why: `${C}: the file holds data this version can't read, and it may point at these assets` });
    const ok = new Set(now.assets);
    for (const g of assets) if (!ok.has(g)) throw new CommandCanceled({ code: "notOrphan", guid: g, why: `${C}: ${g} is in use, not a definition or an image, or not in this file` });
    const r = ctx.call("document.asset.delete", { assets });
    if (!r.done) throw new CommandCanceled(r.said);
    return { deleted: assets.length };
  },
});

export const ASSET_COMMANDS = Object.freeze([deleteOrphans] as const);
declare module "../api/registry.ts" { interface ApiCommandMap extends CommandMapOf<typeof ASSET_COMMANDS> {} }
