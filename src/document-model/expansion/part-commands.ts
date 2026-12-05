// src/document-model/expansion/part-commands.ts —— 部件的动作，登记成命令（大刀第十刀第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 3 段）。
// 名字都以 "document.part."、"part." 或者 "document.asset." 开头。参数都是 JSON；新的 GUID 一律由发起的人铸好、写在参数里。
// 每条命令先查后做：owner 不在、部件不在、parts 认不出、参数样子不对 = 抛，说清是哪一样，什么都没写（查全在第一下写之前）。
// 写只经 AssetWriter 的放、插、删、copy、remapUsers。命令不读摆放（setProperty / revertProperty 只是写、删那一格）。
// 摆一份 = document.part.add；替换 = document.part.setAsset；删一样东西照旧是工件的 remove（不连坐：摆着它的部件原样留着，变成找不到）。
// 不做（记着）：做成组件、炸开、挪进另一个定义时带几何的那几种；口岸的那几条；清孤儿。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十六刀第 5.2 节）：去掉每次现编的那张「主人的全部部件」表和整张的 partsIn——
//   要哪一项就 w.find(owner, ["parts", "items", { by: "guid", is: id }])（清单的地址 = parts-read.ts 的 PARTS_AT；2026-12-04 夜起清单住 parts 的 items 里），只查拿到的那几项认不认得出；清单里别的项（认不出的、重号的）命令不看（重号归规矩）。
//   代价（指导意见）：随参数里点到的那几项，不随清单长短。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 2 段）：经登记册登记（名字、一句说明、参数的样子、run）。
//   参数的样子（是不是字典、多的少的键、GUID 的样子、非空、不许重）登记册先查；这里只剩样子之外的：在不在、重没重、长度对不对。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 3 段）：两个名字改了（统筹 11-24 转 user）——part.setOf → part.repoint、
//   asset.duplicate → document.asset.shallowCopy（user 1.561）；参数、行为不变。之后又改：part.repoint → document.part.setAsset（user 1.563 定的）；
//   说明里「指着它的一方」一律叫 user（user 定的官方字典：asset = 被用的，user = 用着它的）。说明写明是浅的：抄 JSON、表、表的说明，不抄 blob（工件的 copy 就是这样）。
//   部件的身份照原来的要求只是非空字符串（string）；摆的、主人、新铸的 GUID 是 guid。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 4 段）：两条各拆成两条（统筹 11-24 转 user）——part.setOverride → document.part.setProperty（null 是普通的值）
//   + document.part.revertProperty（拿掉这一格；user 1.567）；part.move → document.part.setOwner（换主人，放到最后；to = owner 抛）+ document.part.reorder（同一个主人里换先后；user 1.569）。
//   原来「挪到别的主人并指定位置」= 调的人在一个手势里先后跑这两条。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十九刀）：部件里那一格 of 改叫 asset（user 1.568）——存的字段、document.part.add 的 part.asset、document.part.setAsset 的参数 asset。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 3 段）：十条都是上层（tier "high"）；document.part.setProperty 也收 value（一个值给全部；values / value 正好给一个）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，五十一刀之后的三件之一）：找不到 / 已经在了 / 是现在的主人 / 摆的不是同一样换成自己的代号带字段（暂定）；owner 不在、部件不在 parts 里也改抛 CommandCanceled。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，第五十一刀⑤）：第 96 行往后各条命令自己查参数不过改抛登记那一层的 CommandCanceled（一格没写 = 说一句 badArgs、交回 undefined）；「读不出来」那几处照旧抛。
import type { AssetDoc, AssetWriter, Guid } from "../asset-workpiece/index.ts";
import { CommandCanceled, type CommandRegistry, type Param } from "../command-registry/index.ts";
import type { Json, WritePass } from "../undo/index.ts";
import { ITEMS, PARTS, PARTS_AT, isObj, partListIn, readableItem, type PartItem } from "./parts-read.ts";
import { remapUsers } from "../dependency/refs.ts";

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const GUID: Param = { shape: { kind: "guid" } };
const PART_ID: Param = { shape: { kind: "string" }, doc: "A part's guid (a non-empty string)." };
const PART_IDS: Param = { shape: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Part guids in the owner's parts." };
const OWNER: Param = { shape: { kind: "guid" }, doc: "The asset whose parts list is edited." };

function bad(cmd: string, what: string): never { throw new Error(`${cmd}: ${what}`); }
/** 命令自己查参数不过（已经在了、是它自己、给了两样、不在、重了、摆的不是同一样；第五十一刀⑤）：抛登记那一层的 CommandCanceled，一格没写 = 登记那一层说一句 badArgs、交回 undefined。
 *  上面 bad() 那几处是「读不出来」= 数据坏了，照旧抛；「找不到」那两处（owner 不在、部件不在 parts 里）走下面的 cancel。 */
function badArg(cmd: string, what: string): never { throw new CommandCanceled({ code: "badArgs", why: `${cmd}: ${what}` }); }
/** 命令自己查出来的情况（代号统筹 11-26 定，暂定）：代号 + 字段；why 只给开发。 */
function cancel(cmd: string, code: string, fields: Readonly<Record<string, string | number>>, what: string): never { throw new CommandCanceled({ code, ...fields, why: `${cmd}: ${what}` }); }
/** owner 在；它的部件清单（property parts 的 items）没有（= 没有部件）或者是一张清单；交回有没有这张清单（keyed）、有没有 parts 这个 property（block）。不过清单里的项。 */
function ownerOf(cmd: string, w: AssetWriter, owner: Guid, what = "owner"): { keyed: boolean; block: boolean } {
  const d = (w.find(owner, []) as AssetDoc | undefined);
  if (!d) cancel(cmd, "assetNotFound", { guid: owner }, `${what} ${owner} is not there`);   // 找不到 = 情况（不是读不出来）
  const L = partListIn(d);
  if (L === "unreadable") bad(cmd, `parts of ${what} ${owner} can't be read`);
  return { keyed: L !== "none", block: has(d, PARTS) };
}
/** 按身份拿 owner 的一项（没有 = undefined）；那一项认不出、清单不是带身份的清单 = 抛。owner 先过 ownerOf。 */
function partAt(cmd: string, w: AssetWriter, owner: Guid, id: Guid, keyed: boolean, what = "owner"): PartItem | undefined {
  if (!keyed) return undefined;
  let v: Json | undefined;
  try { v = w.find(owner, [...PARTS_AT, { by: "guid", is: id }]); } catch { bad(cmd, `parts of ${what} ${owner} can't be read`); }
  if (v === undefined) return undefined;
  if (!readableItem(v)) bad(cmd, `part ${id} in the parts of ${what} ${owner} can't be read`);
  return v;
}
function needPart(cmd: string, w: AssetWriter, owner: Guid, id: Guid, keyed: boolean, what = "owner"): PartItem {
  const it = partAt(cmd, w, owner, id, keyed, what);
  if (!it) { if (keyed) whyNot(cmd, w, owner, what); cancel(cmd, "partNotInOwner", { part: id, owner }, `part ${id} is not in the parts of ${owner}`); }
  return it;
}
/** 按身份取不到、或写的时候库拒了，才走这一遍（出错的路，随这张清单长；正常的路不走）：清单认不出身份的时候说清为什么——
 *  有一项没有 guid = 读不了；有一个 guid 出现两次 = 说是哪一个。说得出就抛；都不是 = 交回，调的人照原来的话说。 */
function whyNot(cmd: string, w: AssetWriter, owner: Guid, what: string): void {
  const L = partListIn(w.find(owner, []) as AssetDoc | undefined);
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
  try { w.insert(p, owner, PARTS_AT, [item], { by: "guid", ...(before !== undefined ? { before } : {}) }); }
  catch (e) { whyNot(cmd, w, owner, what); throw e; }
}
const needParts = (cmd: string, w: AssetWriter, owner: Guid, ids: readonly Guid[], keyed: boolean): PartItem[] => ids.map((id) => needPart(cmd, w, owner, id, keyed));
/** 一项部件照抄（数、字串、清单、字典；键的先后照旧）。 */
function clone(v: Json): Json {
  if (Array.isArray(v)) return v.map(clone);
  if (v !== null && typeof v === "object") { const o: { [k: string]: Json } = {}; for (const k of Object.keys(v)) o[k] = clone((v as { [k: string]: Json })[k]); return o; }
  return v;
}
/** 没有部件清单 = 先放一张空的：没有 parts 这个 property = 放 { items: [] }；有 parts、里面没有 items = 只补 items。 */
function ensureParts(w: AssetWriter, p: WritePass, owner: Guid, o: { readonly keyed: boolean; readonly block: boolean }): void {
  if (o.keyed) return;
  if (o.block) w.put(p, owner, [PARTS], [ITEMS], [[]]);
  else w.put(p, owner, [], [PARTS], [{ [ITEMS]: [] }]);
}

/** 把部件的动作经登记册登记。名字都以 "document.part."、"part." 或者 "document.asset." 开头。 */
export function registerPartCommands(reg: CommandRegistry<AssetWriter>): void {
  /** owner、part（{ guid, asset, override? }）、before?：插一项（没有部件清单 = 先放一张空的）；插在 before 前面，没给 = 最后。 */
  reg.define({ name: "document.part.add", tier: "high", doc: "Adds one part to the owner's parts list, before the given part or at the end.",
    params: {
      owner: OWNER,
      part: { shape: { kind: "record", fields: { guid: GUID, asset: { shape: { kind: "guid" }, doc: "The asset this part places." },
        override: { shape: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "This part's own property values (each a dictionary of fields); each covers the property of the same name on the asset it uses." } } } },
      before: { ...PART_ID, optional: true },
    },
    run(w, p, a) {
    const C = "document.part.add", owner = a.owner as Guid, own = ownerOf(C, w, owner), { keyed } = own;
    const pa = a.part as { readonly [k: string]: Json }, guid = pa.guid as Guid, asset = pa.asset as Guid;
    if (partAt(C, w, owner, guid, keyed)) cancel(C, "partAlreadyInOwner", { part: guid, owner }, `part ${guid} is already in the parts of ${owner}`);
    let before: Guid | undefined;
    if (has(a, "before")) { before = a.before as Guid; needPart(C, w, owner, before, keyed); }
    const item: { [k: string]: Json } = { guid, asset: { ref: asset } };
    if (has(pa, "override")) {
      for (const [n, v] of Object.entries(pa.override as { readonly [k: string]: Json })) if (!isObj(v)) badArg(C, `override.${n} is a property value: a dictionary of fields`);
      item.override = clone(pa.override as Json);
    }
    ensureParts(w, p, owner, own);
    insertPart(C, w, p, owner, item, before);
  } });

  /** owner、parts：删这几项。 */
  reg.define({ name: "document.part.delete", tier: "high", doc: "Removes the given parts from the owner's parts list.", params: { owner: OWNER, parts: PART_IDS }, run(w, p, a) {
    const C = "document.part.delete", owner = a.owner as Guid, ids = a.parts as Guid[], { keyed } = ownerOf(C, w, owner);
    needParts(C, w, owner, ids, keyed);
    w.delete(p, owner, PARTS_AT, ids, { by: "guid" });
  } });

  /** owner、part、to：换主人——放到 to 的 parts 的最后；guid 不换，那一项原样。to 就是 owner = 抛（换先后用 document.part.reorder）。 */
  reg.define({ name: "document.part.setOwner", tier: "high", doc: "Gives one part a new owner: it goes to the end of the parts list of `to`, keeping its guid and everything in it. `to` must not be the current owner (to change the order, use document.part.reorder).",
    params: { owner: OWNER, part: PART_ID, to: { shape: { kind: "guid" }, doc: "The new owner (not the current one)." } },
    run(w, p, a) {
    const C = "document.part.setOwner", owner = a.owner as Guid, to = a.to as Guid, id = a.part as Guid;
    if (to === owner) cancel(C, "targetIsCurrentOwner", { owner }, "to is the current owner (to change the order, use document.part.reorder)");
    const src = ownerOf(C, w, owner), it = needPart(C, w, owner, id, src.keyed);
    const dst = ownerOf(C, w, to, "to");
    if (partAt(C, w, to, id, dst.keyed, "to")) cancel(C, "partAlreadyInOwner", { part: id, owner: to }, `part ${id} is already in the parts of ${to}`);
    const item = clone(it as unknown as Json);
    w.delete(p, owner, PARTS_AT, [id], { by: "guid" });
    ensureParts(w, p, to, dst);
    insertPart(C, w, p, to, item, undefined, "to");
  } });

  /** owner、part、before?：同一个主人里换先后（给了 before = 插到它前面；不给 = 最后）；guid 不换，那一项原样。 */
  reg.define({ name: "document.part.reorder", tier: "high", doc: "Changes the place of one part in its owner's parts list: just before `before`, or at the end if `before` is left out.",
    params: { owner: OWNER, part: PART_ID, before: { ...PART_ID, optional: true } },
    run(w, p, a) {
    const C = "document.part.reorder", owner = a.owner as Guid, id = a.part as Guid;
    const { keyed } = ownerOf(C, w, owner), it = needPart(C, w, owner, id, keyed);
    let before: Guid | undefined;
    if (has(a, "before")) {
      before = a.before as Guid;
      if (before === id) badArg(C, "before is the part itself");
      needPart(C, w, owner, before, keyed);
    }
    const item = clone(it as unknown as Json);
    w.delete(p, owner, PARTS_AT, [id], { by: "guid" });
    insertPart(C, w, p, owner, item, before);
  } });

  /** owner、parts、asset：这几项改成摆 asset。 */
  reg.define({ name: "document.part.setAsset", tier: "high", doc: "Makes the given parts place another asset.",
    params: { owner: OWNER, parts: PART_IDS, asset: { shape: { kind: "guid" }, doc: "The asset the parts will place." } }, run(w, p, a) {
    const C = "document.part.setAsset", owner = a.owner as Guid, ids = a.parts as Guid[], asset = a.asset as Guid, { keyed } = ownerOf(C, w, owner);
    needParts(C, w, owner, ids, keyed);
    w.put(p, owner, PARTS_AT, ids, ids.map(() => ({ ref: asset })), { by: "guid", sub: ["asset"] });
  } });

  /** owner、parts、name、values（和 parts 一样长）或者 value（一个值给全部；两个正好给一个，第二十刀）：给这几项各设这一格（整个为单位），盖住它用的那个 asset 的同名 property。值是一个字典（和 asset 自己的那个 property 一个样子）。 */
  reg.define({ name: "document.part.setProperty", tier: "high", doc: "Sets one property on each of the given parts: one value per part (`values`), or one value for all of them (`value`); give exactly one of the two. It covers the property of the same name on the asset the part uses. A property value is a dictionary of fields, the same shape as on an asset (a single value is written as a dictionary with one field named value).",
    params: { owner: OWNER, parts: PART_IDS, name: { shape: { kind: "string" }, doc: "The property name." },
      values: { shape: { kind: "list", of: { kind: "json" } }, optional: true, doc: "One value per part, in the same order." },
      value: { shape: { kind: "json" }, optional: true, doc: "One value for every part." } },
    run(w, p, a) {
    const C = "document.part.setProperty", hv = has(a, "values"), h1 = has(a, "value");
    if (hv === h1) badArg(C, hv ? "give values or value, not both" : "give values or value");
    const owner = a.owner as Guid, ids = a.parts as Guid[], { keyed } = ownerOf(C, w, owner);
    const name = a.name as string, vs = hv ? a.values as Json[] : ids.map(() => a.value as Json);
    if (vs.length !== ids.length) badArg(C, "values is a list as long as parts");
    // 盖的值和 asset 自己的那个 property 一个样子：一个字典（只有一个值的 = { value: … }）
    if (vs.some((v) => !isObj(v))) badArg(C, "a property value is a dictionary of fields (a single value is written as a dictionary with one field named value)");
    const items = needParts(C, w, owner, ids, keyed);
    const inner: Guid[] = [], innerV: Json[] = [], fresh: Guid[] = [], freshV: Json[] = [];
    ids.forEach((id, i) => {
      if (items[i].override) { inner.push(id); innerV.push(vs[i]); }
      else { fresh.push(id); freshV.push({ [name]: vs[i] }); }
    });
    if (inner.length) w.put(p, owner, PARTS_AT, inner, innerV, { by: "guid", sub: ["override", name] });
    if (fresh.length) w.put(p, owner, PARTS_AT, fresh, freshV, { by: "guid", sub: ["override"] });
  } });

  /** owner、parts、name：拿掉这几项自己的这一格，回到它用的那个 asset 自己的值；本来就没有这一格的跳过（不报错、不写）。 */
  reg.define({ name: "document.part.revertProperty", tier: "high", doc: "Removes the given parts' own value of one property, so each shows the value on the asset it uses again; a part without its own value is skipped.",
    params: { owner: OWNER, parts: PART_IDS, name: { shape: { kind: "string" }, doc: "The property name." } },
    run(w, p, a) {
    const C = "document.part.revertProperty", owner = a.owner as Guid, ids = a.parts as Guid[], { keyed } = ownerOf(C, w, owner);
    const name = a.name as string, items = needParts(C, w, owner, ids, keyed);
    const gone = ids.filter((_, i) => { const ov = items[i].override; return !!ov && has(ov, name); });
    if (gone.length) w.delete(p, owner, PARTS_AT, gone, { by: "guid", sub: ["override", name] });
  } });

  /** pairs（[[旧 guid, 新 guid], …]）：每样抄一份（只抄一层）；这一组里互相指着的改指新的，指着外面的不动；里面部件的 guid 照抄。 */
  reg.define({ name: "document.asset.shallowCopy", tier: "high", doc: "Shallow copy: copies only the listed assets, each to its new guid (properties, tables, table notes and blob). "
      + "Among the copies, a user of a listed asset now uses its copy; assets not listed keep being used as the originals (shared). "
      + "For a deep copy, list everything it uses (its dependency closure).",
    params: { pairs: { shape: { kind: "list", of: { kind: "tuple", of: [{ kind: "guid" }, { kind: "guid" }] } }, doc: "[old guid, new guid] pairs." } },
    run(w, p, a) {
    const C = "document.asset.shallowCopy";
    const map = new Map<Guid, Guid>(), news = new Set<Guid>();
    (a.pairs as [Guid, Guid][]).forEach(([o, n], i) => {
      if (!w.has(o)) cancel(C, "assetNotFound", { guid: o }, `pairs[${i}] old ${o} is not there`);
      if (w.has(n)) cancel(C, "guidAlreadyUsed", { guid: n }, `pairs[${i}] new ${n} is already there`);
      if (map.has(o)) badArg(C, `pairs names ${o} twice`);
      if (news.has(n)) badArg(C, `pairs uses new ${n} twice`);
      map.set(o, n); news.add(n);
    });
    for (const [o, n] of map) w.copy(p, o, n);
    remapUsers(w, p, map, [...news]);
  } });

  /** owner、parts、guid（新的）：这几项摆的得是同一样东西；抄它一份成新的，这几项改成摆新的。 */
  reg.define({ name: "part.makeUnique", tier: "high", doc: "Copies the one asset the given parts place to a new guid and makes those parts place the copy.",
    params: { owner: OWNER, parts: PART_IDS, guid: { shape: { kind: "guid" }, doc: "The new guid for the copy." } }, run(w, p, a) {
    const C = "part.makeUnique", owner = a.owner as Guid, ids = a.parts as Guid[], guid = a.guid as Guid, { keyed } = ownerOf(C, w, owner);
    const assets = new Set(needParts(C, w, owner, ids, keyed).map((it) => it.asset.ref));
    if (assets.size !== 1) cancel(C, "partsPlaceDifferentAssets", {}, "the parts don't all place the same thing");
    const asset = [...assets][0];
    if (!w.has(asset)) cancel(C, "assetNotFound", { guid: asset }, `the parts place ${asset}, which is not there`);
    if (w.has(guid)) cancel(C, "guidAlreadyUsed", { guid }, `guid ${guid} is already there`);
    w.copy(p, asset, guid);
    w.put(p, owner, PARTS_AT, ids, ids.map(() => ({ ref: guid })), { by: "guid", sub: ["asset"] });
  } });
}
