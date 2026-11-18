// lib/file-format/file-index.ts —— 一份文件的块的名单和查 GUID 的表：common 加上每个口岸块（第 3 集刀 1c）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of foundation-1 第 3 集刀 1c / 2026-11-18
// 只读的路（reader.ts）和能改的路（project-file.ts）用同一份：以前两边各自从 common 列块（第二段乙后一半的教训：两份会答得不一样）。
// · 块的名单：common 里带 file 那一格的行（自己的，workpiece/）+ embed_block（口岸块，imports/）+ 每个读得懂的口岸块里带 file 的行（嵌入的东西带的块，imports/）。
//   同一个块的身份出现两次（口岸里嵌入的身份和自己的撞了、两个口岸挂了同一个身份）= 先来的算，后来的不进名单；毛病由 embed-identity 点名。
// · 查 GUID：common 的那一张（commonIndex）照旧；口岸块和它带的部件块先看口岸里的内容（rules.ts portResolver，统筹定的问 2）。
// · 定义的老家、槽的代号：common 的加上每个口岸块的（嵌入的定义的部件、槽都在它的口岸块那一家里）。
// 本文件不 import lib/undo-tables（和 rules.ts 一样）。

import { BLOCK_OWNERS, blockId, type BlockId, type BlockKind } from "./paths.ts";
import { commonIndex, definitionHomes, embedContents, importsIn, portResolver, slotCodesIn, type BlockView, type ImportFacts, type PortFacts, type ResolveKind } from "./rules.ts";

/** 名单里的一块（common 以外）。port = 它属于哪个口岸（外面的文件那一行的 GUID：口岸块自己和它带的块）；自己的块没有。geo = 几何的块的种类。 */
export interface FileBlockEntry {
  readonly id: BlockId;
  readonly kind: Exclude<BlockKind, "common">;
  readonly owner: string;
  readonly path: string;
  readonly port?: string;
  readonly geo?: string;
}

export interface FileIndex {
  /** common 里每个住着的 GUID 是什么（rules.ts commonIndex）。 */
  readonly map: ReadonlyMap<string, string>;
  /** 定义的老家：common 的 + 每个口岸块的。 */
  readonly homes: ReadonlyMap<string, string>;
  /** 定义的槽的代号：common 的 + 每个口岸块的。 */
  readonly slots: ReadonlyMap<string, ReadonlyMap<string, ReadonlySet<number>>>;
  /** common 里每个身份的来历（口岸块查「是不是从我这份文件嵌入的」）。 */
  readonly imports: ReadonlyMap<string, ImportFacts>;
  /** 每样嵌入的东西的内容在哪个口岸块（common 查「写着嵌入、有没有内容」）。 */
  readonly ports: PortFacts;
  /** 外面的文件的 GUID → 它的口岸块里的内容（GUID → 种类）。读不懂的口岸没有。 */
  readonly portContent: ReadonlyMap<string, ReadonlyMap<string, string>>;
  /** 块的名单（common 以外）：自己的先、口岸块和它带的块随后，各自照表里的先后。 */
  readonly blocks: readonly FileBlockEntry[];
}

const OWN_TABLES = Object.entries(BLOCK_OWNERS) as [keyof typeof BLOCK_OWNERS, Exclude<BlockKind, "common">][];

function fileRows(v: BlockView, port: string | undefined, out: FileBlockEntry[], seen: Set<string>): void {
  for (const [tableName, kind] of OWN_TABLES) {
    if (port !== undefined && tableName === "embed_block") continue;   // 口岸块里没有口岸块（embed-table 报）
    const ent = v.num(tableName, "entity"), has = tableName === "definition" ? v.has(tableName, "file") : null;
    for (const r of v.rows(tableName)) {
      if (has && has[r] !== 1) continue;   // 空的定义没有几何的块
      const owner = v.guid(ent[r]), id = blockId(kind, owner);
      if (seen.has(id)) continue;
      seen.add(id);
      const p = kind === "embed" ? owner : port;
      out.push({ id, kind, owner, path: v.text(tableName, "file", r), ...(p !== undefined ? { port: p } : {}), ...(tableName === "definition" ? { geo: v.text(tableName, "kind", r) } : {}) });
    }
  }
}

/**
 * 从 common 和口岸块建名单和查表。portView(外面的文件的 GUID, 口岸块的身份) = 那一块现在的样子；读不懂、不在 = null（它带的块不进名单，存盘时那些条目当不认识的原样抄）。
 */
export function fileIndex(common: BlockView, portView: (owner: string, id: BlockId) => BlockView | null): FileIndex {
  const blocks: FileBlockEntry[] = [], seen = new Set<string>();
  fileRows(common, undefined, blocks, seen);
  const homes = definitionHomes(common), slots: Map<string, ReadonlyMap<string, ReadonlySet<number>>> = slotCodesIn(common);
  const content = new Map<string, { owner: string; kind: string }>(), unreadable = new Set<string>(), portContent = new Map<string, ReadonlyMap<string, string>>();
  for (const b of blocks.slice()) {
    if (b.kind !== "embed") continue;
    const v = portView(b.owner, b.id);
    if (!v) { unreadable.add(b.owner); continue; }
    const c = embedContents(v);
    portContent.set(b.owner, c);
    for (const [g, k] of c) if (!content.has(g)) content.set(g, { owner: b.owner, kind: k });
    for (const [g, h] of definitionHomes(v, true)) if (!homes.has(g)) homes.set(g, h);
    for (const [g, s] of slotCodesIn(v, true)) if (!slots.has(g)) slots.set(g, s);
    fileRows(v, b.owner, blocks, seen);
  }
  return { map: commonIndex(common), homes, slots, imports: importsIn(common), ports: { content, unreadable }, portContent, blocks };
}

/** 一个口岸块带的块（它里面带 file 的行；不含口岸块自己）。replaceEmbed 换之前用它看新内容要哪几块。 */
export function portFileBlocks(v: BlockView, owner: string): FileBlockEntry[] {
  const out: FileBlockEntry[] = [];
  fileRows(v, owner, out, new Set());
  return out;
}

/** 一块该用的查法：口岸块和它带的块 = 口岸里的内容先、再看 common；自己的 = common。 */
export function resolverFor(ix: FileIndex, port: string | undefined): ResolveKind {
  const common: ResolveKind = (g) => ix.map.get(g) ?? null;
  if (port === undefined) return common;
  return portResolver(ix.portContent.get(port) ?? new Map(), common);
}
