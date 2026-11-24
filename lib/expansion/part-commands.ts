// lib/expansion/part-commands.ts —— 部件的动作，登记成命令（大刀第十刀第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 3 段）。
// 名字都以 "part." 或者 "asset." 开头。参数都是 JSON；新的 GUID 一律由发起的人铸好、写在参数里。
// 每条命令先查后做：owner 不在、部件不在、parts 认不出、参数样子不对 = 抛，说清是哪一样，什么都没写（查全在第一下写之前）。
// 写只经 AssetWriter 的放、插、删、copy、repoint。命令不读摆放（setOverride 只是写那一格）。
// 摆一份 = part.add；替换 = part.setAsset；删一样东西照旧是工件的 remove（不连坐：摆着它的部件原样留着，变成找不到）。
// 不做（记着）：做成组件、炸开、挪进另一个定义时带几何的那几种；口岸的那几条；清孤儿。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十六刀第 5.2 节）：去掉每次现编的那张「主人的全部部件」表和整张的 partsIn——
//   要哪一项就 w.find(owner, ["parts", { by: "guid", is: id }])，只查拿到的那几项认不认得出；清单里别的项（认不出的、重号的）命令不看（重号归规矩）。
//   代价（指导意见）：随参数里点到的那几项，不随清单长短。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 2 段）：经登记册登记（名字、一句说明、参数的样子、run）。
//   参数的样子（是不是字典、多的少的键、GUID 的样子、非空、不许重）登记册先查；这里只剩样子之外的：在不在、重没重、长度对不对。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 3 段）：两个名字改了（统筹 11-24 转 user）——part.setOf → part.repoint、
//   asset.duplicate → asset.shallowCopy（user 1.561）；参数、行为不变。之后又改：part.repoint → part.setAsset（统筹定的默认，user 可能再换）；
//   说明里「指着它的一方」一律叫 user（user 定的官方字典：asset = 被用的，user = 用着它的）。说明写明是浅的：抄 JSON、表、表的说明，不抄 blob（工件的 copy 就是这样）。
//   部件的身份照原来的要求只是非空字符串（string）；摆的、主人、新铸的 GUID 是 guid。
import type { AssetWriter, Guid } from "../asset-workpiece/index.ts";
import type { CommandRegistry, Param } from "../command-registry/index.ts";
import type { Json, WritePass } from "../undo/index.ts";
import { isObj, readableItem, type PartItem } from "./parts-read.ts";
import { repoint } from "../dependency/refs.ts";

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const GUID: Param = { shape: { kind: "guid" } };
const PART_ID: Param = { shape: { kind: "string" }, doc: "A part's guid (a non-empty string)." };
const PART_IDS: Param = { shape: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." };
const OWNER: Param = { shape: { kind: "guid" }, doc: "The asset whose parts list is edited." };

function bad(cmd: string, what: string): never { throw new Error(`${cmd}: ${what}`); }
/** owner 在、parts 没有这个键（= 没有部件）或者是一张清单；交回有没有 parts 这个键。不过清单里的项。 */
function ownerOf(cmd: string, w: AssetWriter, owner: Guid, what = "owner"): { keyed: boolean } {
  const d = w.doc(owner);
  if (!d) bad(cmd, `${what} ${owner} is not there`);
  if (!has(d, "parts")) return { keyed: false };
  if (!Array.isArray(d.parts)) bad(cmd, `parts of ${what} ${owner} can't be read`);
  return { keyed: true };
}
/** 按身份拿 owner 的一项（没有 = undefined）；那一项认不出、清单不是带身份的清单 = 抛。owner 先过 ownerOf。 */
function partAt(cmd: string, w: AssetWriter, owner: Guid, id: Guid, keyed: boolean, what = "owner"): PartItem | undefined {
  if (!keyed) return undefined;
  let v: Json | undefined;
  try { v = w.find(owner, ["parts", { by: "guid", is: id }]); } catch { bad(cmd, `parts of ${what} ${owner} can't be read`); }
  if (v === undefined) return undefined;
  if (!readableItem(v)) bad(cmd, `part ${id} in the parts of ${what} ${owner} can't be read`);
  return v;
}
function needPart(cmd: string, w: AssetWriter, owner: Guid, id: Guid, keyed: boolean, what = "owner"): PartItem {
  const it = partAt(cmd, w, owner, id, keyed, what);
  if (!it) { if (keyed) whyNot(cmd, w, owner, what); bad(cmd, `part ${id} is not in the parts of ${owner}`); }
  return it;
}
/** 按身份取不到、或写的时候库拒了，才走这一遍（出错的路，随这张清单长；正常的路不走）：清单认不出身份的时候说清为什么——
 *  有一项没有 guid = 读不了；有一个 guid 出现两次 = 说是哪一个。说得出就抛；都不是 = 交回，调的人照原来的话说。 */
function whyNot(cmd: string, w: AssetWriter, owner: Guid, what: string): void {
  const L = (w.doc(owner) as { parts?: unknown } | undefined)?.parts;
  if (!Array.isArray(L)) return;
  const seen = new Set<string>();
  for (const v of L as unknown[]) {
    if (!isObj(v) || typeof v.guid !== "string") bad(cmd, `parts of ${what} ${owner} can't be read (an item has no guid)`);
    if (seen.has(v.guid)) bad(cmd, `part ${v.guid} is in the parts of ${what} ${owner} twice, so they can't be read by guid`);
    seen.add(v.guid);
  }
}
/** 往 owner 的 parts 里插：库拒了 = 先看是不是清单认不出身份（whyNot），不是再照库的话抛。 */
function insertPart(cmd: string, w: AssetWriter, p: WritePass, owner: Guid, item: Json, before: Guid | undefined, what = "owner"): void {
  try { w.insert(p, owner, ["parts"], [item], { by: "guid", ...(before !== undefined ? { before } : {}) }); }
  catch (e) { whyNot(cmd, w, owner, what); throw e; }
}
const needParts = (cmd: string, w: AssetWriter, owner: Guid, ids: readonly Guid[], keyed: boolean): PartItem[] => ids.map((id) => needPart(cmd, w, owner, id, keyed));
/** 一项部件照抄（数、字串、清单、字典；键的先后照旧）。 */
function clone(v: Json): Json {
  if (Array.isArray(v)) return v.map(clone);
  if (v !== null && typeof v === "object") { const o: { [k: string]: Json } = {}; for (const k of Object.keys(v)) o[k] = clone((v as { [k: string]: Json })[k]); return o; }
  return v;
}
function ensureParts(w: AssetWriter, p: WritePass, owner: Guid, keyed: boolean): void { if (!keyed) w.put(p, owner, [], ["parts"], [[]]); }

/** 把部件的动作经登记册登记。名字都以 "part." 或者 "asset." 开头。 */
export function registerPartCommands(reg: CommandRegistry<AssetWriter>): void {
  /** owner、part（{ guid, of, override? }）、before?：插一项（没有 parts 键 = 先放一张空的）；插在 before 前面，没给 = 最后。 */
  reg.define({ name: "part.add", doc: "Adds one part to the owner's parts list, before the given part or at the end.",
    params: {
      owner: OWNER,
      part: { shape: { kind: "record", fields: { guid: GUID, of: { shape: { kind: "guid" }, doc: "The asset this part places." },
        override: { shape: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "Properties this part overrides." } } } },
      before: { ...PART_ID, optional: true },
    },
    run(w, p, a) {
    const C = "part.add", owner = a.owner as Guid, { keyed } = ownerOf(C, w, owner);
    const pa = a.part as { readonly [k: string]: Json }, guid = pa.guid as Guid, of = pa.of as Guid;
    if (partAt(C, w, owner, guid, keyed)) bad(C, `part ${guid} is already in the parts of ${owner}`);
    let before: Guid | undefined;
    if (has(a, "before")) { before = a.before as Guid; needPart(C, w, owner, before, keyed); }
    const item: { [k: string]: Json } = { guid, of: { ref: of } };
    if (has(pa, "override")) item.override = clone(pa.override as Json);
    ensureParts(w, p, owner, keyed);
    insertPart(C, w, p, owner, item, before);
  } });

  /** owner、parts：删这几项。 */
  reg.define({ name: "part.remove", doc: "Removes the given parts from the owner's parts list.", params: { owner: OWNER, parts: PART_IDS }, run(w, p, a) {
    const C = "part.remove", owner = a.owner as Guid, ids = a.parts as Guid[], { keyed } = ownerOf(C, w, owner);
    needParts(C, w, owner, ids, keyed);
    w.delete(p, owner, ["parts"], ids, { by: "guid" });
  } });

  /** owner、part、to、before?：挪到 to 的 parts 里（to 就是 owner = 只换先后）；guid 不换，那一项原样。 */
  reg.define({ name: "part.move", doc: "Moves one part into the parts list of another asset (or reorders it within the same one); the part keeps its guid.",
    params: { owner: OWNER, part: PART_ID, to: { shape: { kind: "guid" }, doc: "The asset to move the part to (the owner itself = reorder)." }, before: { ...PART_ID, optional: true } },
    run(w, p, a) {
    const C = "part.move", owner = a.owner as Guid, to = a.to as Guid, id = a.part as Guid;
    const src = ownerOf(C, w, owner), it = needPart(C, w, owner, id, src.keyed);
    const dst = to === owner ? src : ownerOf(C, w, to, "to");
    if (to !== owner && partAt(C, w, to, id, dst.keyed, "to")) bad(C, `part ${id} is already in the parts of ${to}`);
    let before: Guid | undefined;
    if (has(a, "before")) {
      before = a.before as Guid;
      if (before === id) bad(C, "before is the part being moved");
      needPart(C, w, to, before, dst.keyed, "to");
    }
    const item = clone(it as unknown as Json);
    w.delete(p, owner, ["parts"], [id], { by: "guid" });
    ensureParts(w, p, to, dst.keyed);
    insertPart(C, w, p, to, item, before, "to");
  } });

  /** owner、parts、of：这几项改成摆 of。 */
  reg.define({ name: "part.setAsset", doc: "Makes the given parts place another asset.",
    params: { owner: OWNER, parts: PART_IDS, of: { shape: { kind: "guid" }, doc: "The asset the parts will place." } }, run(w, p, a) {
    const C = "part.setAsset", owner = a.owner as Guid, ids = a.parts as Guid[], of = a.of as Guid, { keyed } = ownerOf(C, w, owner);
    needParts(C, w, owner, ids, keyed);
    w.put(p, owner, ["parts"], ids, ids.map(() => ({ ref: of })), { by: "guid", sub: ["of"] });
  } });

  /** owner、parts、name、values（和 parts 一样长；null = 拿掉这一格）：改这几项盖的那个 property（整个为单位）。 */
  reg.define({ name: "part.setOverride", doc: "Sets (or, with null, clears) one overridden property on each of the given parts.",
    params: { owner: OWNER, parts: PART_IDS, name: { shape: { kind: "string" }, doc: "The property name." },
      values: { shape: { kind: "list", of: { kind: "json" } }, doc: "One value per part, in the same order; null clears it." } },
    run(w, p, a) {
    const C = "part.setOverride", owner = a.owner as Guid, ids = a.parts as Guid[], { keyed } = ownerOf(C, w, owner);
    const name = a.name as string, vs = a.values as Json[];
    if (vs.length !== ids.length) bad(C, "values is a list as long as parts");
    const items = needParts(C, w, owner, ids, keyed);
    const inner: Guid[] = [], innerV: Json[] = [], fresh: Guid[] = [], freshV: Json[] = [], gone: Guid[] = [];
    ids.forEach((id, i) => {
      const v = vs[i], ov = items[i].override;
      if (v === null) { if (ov && has(ov, name)) gone.push(id); }
      else if (ov) { inner.push(id); innerV.push(v); }
      else { fresh.push(id); freshV.push({ [name]: v }); }
    });
    if (inner.length) w.put(p, owner, ["parts"], inner, innerV, { by: "guid", sub: ["override", name] });
    if (fresh.length) w.put(p, owner, ["parts"], fresh, freshV, { by: "guid", sub: ["override"] });
    if (gone.length) w.delete(p, owner, ["parts"], gone, { by: "guid", sub: ["override", name] });
  } });

  /** pairs（[[旧 guid, 新 guid], …]）：每样抄一份（只抄一层）；这一组里互相指着的改指新的，指着外面的不动；里面部件的 guid 照抄。 */
  reg.define({ name: "asset.shallowCopy", doc: "Shallow copy: copies only the listed assets, each to its new guid (properties, tables and table notes; not the blob). "
      + "Among the copies, a user of a listed asset now uses its copy; assets not listed keep being used as the originals (shared). "
      + "For a deep copy, list everything it uses (its dependency closure).",
    params: { pairs: { shape: { kind: "list", of: { kind: "tuple", of: [{ kind: "guid" }, { kind: "guid" }] } }, doc: "[old guid, new guid] pairs." } },
    run(w, p, a) {
    const C = "asset.shallowCopy";
    const map = new Map<Guid, Guid>(), news = new Set<Guid>();
    (a.pairs as [Guid, Guid][]).forEach(([o, n], i) => {
      if (!w.has(o)) bad(C, `pairs[${i}] old ${o} is not there`);
      if (w.has(n)) bad(C, `pairs[${i}] new ${n} is already there`);
      if (map.has(o)) bad(C, `pairs names ${o} twice`);
      if (news.has(n)) bad(C, `pairs uses new ${n} twice`);
      map.set(o, n); news.add(n);
    });
    for (const [o, n] of map) w.copy(p, o, n);
    repoint(w, p, map, [...news]);
  } });

  /** owner、parts、guid（新的）：这几项摆的得是同一样东西；抄它一份成新的，这几项改成摆新的。 */
  reg.define({ name: "part.makeUnique", doc: "Copies the one asset the given parts place to a new guid and makes those parts place the copy.",
    params: { owner: OWNER, parts: PART_IDS, guid: { shape: { kind: "guid" }, doc: "The new guid for the copy." } }, run(w, p, a) {
    const C = "part.makeUnique", owner = a.owner as Guid, ids = a.parts as Guid[], guid = a.guid as Guid, { keyed } = ownerOf(C, w, owner);
    const ofs = new Set(needParts(C, w, owner, ids, keyed).map((it) => it.of.ref));
    if (ofs.size !== 1) bad(C, "the parts don't all place the same thing");
    const of = [...ofs][0];
    if (!w.has(of)) bad(C, `the parts place ${of}, which is not there`);
    if (w.has(guid)) bad(C, `guid ${guid} is already there`);
    w.copy(p, of, guid);
    w.put(p, owner, ["parts"], ids, ids.map(() => ({ ref: guid })), { by: "guid", sub: ["of"] });
  } });
}
