// lib/file-format/file-index.ts —— 跨块那一层：一份文件的块在哪、GUID 是什么、定义的老家和槽、谁在用它（common 加上每个口岸块）。
// created 2026-11-18 by Claude Opus 5.5（Catsup小弟）
// > as-of foundation-1 第 3 集刀 2 第 ③ 段 / 2026-11-18
// 只读的路（reader.ts）和能改的路（project-file.ts）用同一份（第二段乙后一半的教训：两份会答得不一样）。
// 第 ③ 段（施工单第二十九节；提案 ai-docs/20261118-definition-graph-proposal.md 8.5 第 2–8、12 条；edited by Claude Opus 5.5 2026-11-18）：
//   以前 fileIndex() 把 common 和口岸块整张建成几张表（common 一变就整张重建）；现在 fileLookup() 只记着「去哪问」，每问一次直接问那几块
//   （rowOf + 那几张表的那一栏），答案只跟表现在的样子有关（QI-5）。整份块的名单 blocks() 要的时候现算一遍（QI-6，代价 = 块数，不缓存）。
// · 块的名单：common 里带 file 那一格的行（自己的，workpiece/）+ embed_block（口岸块，imports/）+ 每个读得懂的口岸块里带 file 的行（imports/）。
//   同一个块的身份出现两次 = 先来的算（common 先，口岸照 embed_block 的先后）；毛病由 embed-identity 点名。某一块在不在、路径、归哪个口岸 = entry(id)，直接问主人那一行。
// · 查 GUID：口岸块和它带的块先看口岸里的内容，再看 common（统筹定的问 2）。
// · 定义的老家、槽的代号：common 的先，再照口岸的先后（嵌入的定义的部件、槽都在它的口岸块那一家里）。
// · 身份重了（第二十九节第 2 处把关）：问 BlockView.duplicateGuids()，不各自扫。common 重了 = 按 GUID 问的都答「断的」、写明为什么；
//   某个口岸块重了 = 落在那一块里的答「断的」、写明为什么；「谁在用它」里重了的块 = 说不清（complete false，broken 里写明哪一块、为什么）。
// 本文件不 import lib/undo-tables（和 rules.ts 一样）。

import { BLOCK_OWNERS, COMMON_BLOCK, COMMON_PATH, blockId, blockKindOf, blockOwner, type BlockId, type BlockKind } from "./paths.ts";
import { ENTITY_HOOK } from "./names.ts";
import { checkSlotCodes, contentAt, homeAt, importAt, kindAt, slotsAt, usesRow, SLOT_TABLE_NAMES, type BlockLinks, type BlockView, type ContractIssue, type ImportFacts, type PortFacts, type PortState, type ResolveKind } from "./rules.ts";

/** 名单里的一块（common 以外）。port = 它属于哪个口岸（外面的文件那一行的 GUID：口岸块自己和它带的块）；自己的块没有。geo = 几何的块的种类。 */
export interface FileBlockEntry {
  readonly id: BlockId;
  readonly kind: Exclude<BlockKind, "common">;
  readonly owner: string;
  readonly path: string;
  readonly port?: string;
  readonly geo?: string;
}

/** 一个 GUID 问下来是什么：kind = 种类；断的引用 = kind null + 为什么（找不到 / 只有占位行 / 那一块身份重了）。 */
export type Resolved = { readonly kind: string } | { readonly kind: null; readonly why: string };

/** 跨块那一层的问法。每问一次直接问那几块，不留答案（表变了照新的答）。 */
export interface FileLookup {
  /** common 身份重了 = 为什么（这时候按 GUID 问 common 的都答断的）；没重 = null。 */
  readonly commonBroken: string | null;
  /** 外面的文件 owner 的口岸块身份重了 = 为什么；没重、不是口岸 = null。 */
  portBroken(owner: string): string | null;
  /** 这一块按 GUID 问的时候，问不了的那一块为什么问不了（common 坏了、它属于的口岸坏了）；没事 = null。checkBlock 的 lookupBroken。 */
  brokenFor(port: string | undefined): string | null;
  resolveWhy(guid: string, port?: string): Resolved;
  resolverFor(port: string | undefined): ResolveKind;
  homeOf(definition: string): string | null;
  slotsOf(definition: string | undefined): ReadonlyMap<string, ReadonlySet<number>> | undefined;
  importOf(guid: string): ImportFacts | null;
  readonly ports: PortFacts;
  /** 口岸（外面的文件的 GUID），照 embed_block 的先后、去重。 */
  portOwners(): readonly string[];
  /** 名单里的这一块（直接问主人那一行）；没有 = null。 */
  entry(id: BlockId): FileBlockEntry | null;
  /** 整份块的名单（common 以外）：现算一遍，代价 = 块数（QI-6）。一步里反复走的路上不调它。 */
  blocks(): FileBlockEntry[];
  /** 有槽的定义（common 的 + 口岸的）：整份走一遍，只给存盘和整份检查用。 */
  slotOwners(): string[];
}

const OWN_TABLES = Object.entries(BLOCK_OWNERS) as [keyof typeof BLOCK_OWNERS, Exclude<BlockKind, "common">][];
const TABLE_OF: Readonly<Record<string, keyof typeof BLOCK_OWNERS>> = Object.fromEntries(OWN_TABLES.map(([t, k]) => [k, t]));

/** 这一块身份重了 = 一句为什么；没重 = null。 */
export function duplicatesWhy(v: BlockView, what: string): string | null {
  const d = v.duplicateGuids();
  if (!d.length) return null;
  const list = d.slice(0, 3).map((x) => x.guid).join(", ") + (d.length > 3 ? ", …" : "");
  return `${what} has ${d.length} GUID${d.length > 1 ? "s" : ""} written on more than one entity row (${list}), so what lives there cannot be told apart`;
}

function entryOf(v: BlockView, tableName: keyof typeof BLOCK_OWNERS, kind: Exclude<BlockKind, "common">, r: number, owner: string, port: string | undefined): FileBlockEntry {
  const p = kind === "embed" ? owner : port;
  return { id: blockId(kind, owner), kind, owner, path: v.text(tableName, "file", r), ...(p !== undefined ? { port: p } : {}), ...(tableName === "definition" ? { geo: v.text(tableName, "kind", r) } : {}) };
}

function fileRows(v: BlockView, port: string | undefined, out: FileBlockEntry[], seen: Set<string>): void {
  for (const [tableName, kind] of OWN_TABLES) {
    if (port !== undefined && tableName === "embed_block") continue;   // 口岸块里没有口岸块（embed-table 报）
    const ent = v.num(tableName, "entity"), has = tableName === "definition" ? v.has(tableName, "file") : null;
    for (const r of v.rows(tableName)) {
      if (has && has[r] !== 1) continue;   // 空的定义没有几何的块
      const owner = v.guid(ent[r]), id = blockId(kind, owner);
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(entryOf(v, tableName, kind, r, owner, port));
    }
  }
}

/** 一块里写着这个 GUID 的实体行：身份重了的照重的那几行（不问 rowOf，问了会抛），没重的 = rowOf。 */
function rowsOfGuid(v: BlockView, g: string): readonly number[] {
  const d = v.duplicateGuids();
  if (d.length) { const x = d.find((y) => y.guid === g); if (x) return x.rows; }
  const r = v.rowOf(g);
  return r >= 0 ? [r] : [];
}

/** 一块里 owner 的那一种块（带 file 的第一行，和 fileRows 先来的算一样）。没有 = null。 */
function entryIn(v: BlockView, kind: Exclude<BlockKind, "common">, owner: string, port: string | undefined): FileBlockEntry | null {
  const tableName = TABLE_OF[kind];
  if (port !== undefined && tableName === "embed_block") return null;
  const has = tableName === "definition" ? v.has(tableName, "file") : null;
  let best = -1;
  for (const e of rowsOfGuid(v, owner)) for (const r of v.referrersIn(e, tableName, ENTITY_HOOK)) {
    if (has && has[r] !== 1) continue;
    if (best < 0 || r < best) best = r;
    break;   // 一个实体行里从小到大：第一行就是它的
  }
  return best < 0 ? null : entryOf(v, tableName, kind, best, owner, port);
}

/** 一个口岸块带的块（它里面带 file 的行；不含口岸块自己）。replaceEmbed 换之前用它看新内容要哪几块。 */
export function portFileBlocks(v: BlockView, owner: string): FileBlockEntry[] {
  const out: FileBlockEntry[] = [];
  fileRows(v, owner, out, new Set());
  return out;
}

/**
 * 跨块的问法。common = common 现在的样子；portView(外面的文件的 GUID, 口岸块的身份) = 那一块现在的样子（读不懂、不在 = null）。
 * 建它不花什么：问到哪一块才去拿那一块的看法（拿过的这一个问法里留着；表变了调的人换一个新的）。
 */
export function fileLookup(common: BlockView, portView: (owner: string, id: BlockId) => BlockView | null): FileLookup {
  const commonBroken = duplicatesWhy(common, COMMON_PATH);
  let owners: string[] | null = null;
  const views = new Map<string, BlockView | null>();
  const portOwners = (): readonly string[] => {
    if (owners) return owners;
    const seen = new Set<string>(), ent = common.num("embed_block", "entity");
    for (const r of common.rows("embed_block")) seen.add(common.guid(ent[r]));
    return (owners = [...seen]);
  };
  const isPort = (o: string): boolean => portOwners().includes(o);
  const viewOf = (o: string): BlockView | null => {
    if (!views.has(o)) views.set(o, isPort(o) ? portView(o, blockId("embed", o)) : null);
    return views.get(o)!;
  };
  const brokenOf = new Map<string, string | null>();
  const portBroken = (o: string): string | null => {
    if (!brokenOf.has(o)) { const v = viewOf(o); brokenOf.set(o, v ? duplicatesWhy(v, `the embed block of ${o}`) : null); }
    return brokenOf.get(o)!;
  };
  const state = (o: string): PortState => {
    if (!isPort(o)) return "none";
    if (!viewOf(o)) return "unreadable";
    const why = portBroken(o);
    return why === null ? "ok" : { broken: why };
  };
  /** 读得懂、身份没重的口岸，照先后。 */
  const okPorts = function* (): Generator<[string, BlockView]> { for (const o of portOwners()) if (state(o) === "ok") yield [o, viewOf(o)!]; };
  const commonRow = (g: string): number => (commonBroken === null ? common.rowOf(g) : -1);
  const contentIn = (o: string, g: string): string | null => {
    if (state(o) !== "ok") return null;
    const v = viewOf(o)!, r = v.rowOf(g);
    return r < 0 ? null : contentAt(v, r);
  };
  const resolveWhy = (g: string, port?: string): Resolved => {
    if (port !== undefined) {
      const st = state(port);
      if (typeof st === "object") return { kind: null, why: st.broken };
      const k = contentIn(port, g);
      if (k !== null) return { kind: k };
    }
    if (commonBroken !== null) return { kind: null, why: commonBroken };
    const r = common.rowOf(g);
    if (r < 0) return { kind: null, why: `${g} has no row in ${COMMON_PATH}` };
    const k = kindAt(common, r);
    return k === null ? { kind: null, why: `${g} is only an absent row in ${COMMON_PATH}` } : { kind: k };
  };
  const ports: PortFacts = { state, contentIn };
  return {
    commonBroken,
    portBroken,
    brokenFor: (port) => commonBroken ?? (port !== undefined ? portBroken(port) : null),
    resolveWhy,
    resolverFor: (port) => (g) => resolveWhy(g, port).kind,
    homeOf(g) {
      if (commonBroken !== null) return null;
      const r = common.rowOf(g);
      if (r >= 0) { const h = homeAt(common, r, false); if (h !== null) return h; }
      for (const [, v] of okPorts()) { const pr = v.rowOf(g); if (pr >= 0) { const h = homeAt(v, pr, true); if (h !== null) return h; } }
      return null;
    },
    slotsOf(g) {
      if (g === undefined || commonBroken !== null) return undefined;
      const r = common.rowOf(g);
      if (r >= 0) { const s = slotsAt(common, r, false); if (s) return s; }
      for (const [, v] of okPorts()) { const pr = v.rowOf(g); if (pr >= 0) { const s = slotsAt(v, pr, true); if (s) return s; } }
      return undefined;
    },
    importOf(g) { const r = commonRow(g); return r < 0 ? null : importAt(common, r); },
    ports,
    portOwners,
    entry(id) {
      const kind = blockKindOf(id), owner = blockOwner(id);
      if (kind === null || kind === "common" || owner === null) return null;
      const c = entryIn(common, kind, owner, undefined);
      if (c || kind === "embed") return c;
      for (const o of portOwners()) { const v = viewOf(o); if (!v) continue; const e = entryIn(v, kind, owner, o); if (e) return e; }
      return null;
    },
    blocks() {
      const out: FileBlockEntry[] = [], seen = new Set<string>();
      fileRows(common, undefined, out, seen);
      for (const o of portOwners()) { const v = viewOf(o); if (v) fileRows(v, o, out, seen); }
      return out;
    },
    slotOwners() {
      const out = new Set<string>();
      const walk = (v: BlockView, port: boolean): void => {
        for (const t of SLOT_TABLE_NAMES) { const ent = v.num(t, "entity"); for (const r of v.rows(t)) if (port || !v.absent(ent[r])) out.add(v.guid(ent[r])); }
      };
      if (commonBroken === null) walk(common, false);
      for (const [, v] of okPorts()) walk(v, true);
      return [...out];
    },
  };
}

/** 一份几何面上的代号对它那个定义的槽（rules.ts checkSlotCodes）；槽问不了（common 或它的口岸身份重了）= 一条 not-checked，写明为什么。 */
export function geometrySlotIssues(lk: FileLookup, id: BlockId, owner: string | undefined, port: string | undefined, used: () => ReadonlyMap<string, ReadonlySet<number>>): ContractIssue[] {
  const why = lk.brokenFor(port);
  if (why !== null) return [{ code: "not-checked", block: id, entity: owner, detail: `not checked this time: whether the face codes name this definition's slots (slot-code-missing), because ${why}` }];
  return checkSlotCodes(id, owner, used(), lk.slotsOf(owner));
}

/** 「谁在用它」里一块的样子：装着 / 读过 = 它的看法；只读过名单 = 名单；说不清 = null。 */
export type UsesSource = { readonly view: BlockView } | { readonly links: BlockLinks } | null;

/** 谁在用这个 GUID 的答案。broken = 身份重了、说不清的块和为什么（这时候 complete 也是 false）。 */
export interface UsersAnswer {
  /** false = 还有没装、也没读过名单的块，或者身份重了的块：「不知道」，不是「没人用」（第 71 条）。 */
  readonly complete: boolean;
  readonly users: readonly BlockId[];
  readonly broken: readonly { readonly block: BlockId; readonly why: string }[];
}

/**
 * 这份文件里谁在用这个 GUID（提案 8.7，两条路和删东西前那一查都调它）：每一块 rowOf，再看那一行被谁指着、算不算用（rules.ts usesRow，和 blockLinks 数的一样）。
 * 几何、贴图的块不指着外面。代价 = 块数次查 + 用着它的那几行。
 */
export function usersIn(guid: string, blocks: readonly { readonly id: BlockId; readonly kind: BlockKind }[], source: (b: { readonly id: BlockId; readonly kind: BlockKind }) => UsesSource): UsersAnswer {
  let complete = true;
  const users: BlockId[] = [], broken: { block: BlockId; why: string }[] = [];
  for (const b of blocks) {
    if (b.kind === "geometry" || b.kind === "texture") continue;
    const s = source(b);
    if (!s) { complete = false; continue; }
    if ("links" in s) { if (s.links.outgoing.has(guid)) users.push(b.id); continue; }
    const why = duplicatesWhy(s.view, b.id === COMMON_BLOCK ? COMMON_PATH : `block ${b.id}`);
    if (why !== null) { complete = false; broken.push({ block: b.id, why }); continue; }
    const r = s.view.rowOf(guid);
    if (r >= 0 && usesRow(s.view, r, b.kind === "parts" ? "parts" : "common")) users.push(b.id);
  }
  return { complete, users: users.sort(), broken };
}
