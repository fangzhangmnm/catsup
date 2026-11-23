// lib/expansion/part-commands.ts —— 部件的动作，登记成命令（大刀第十刀第 4 节；施工单 ai-docs/20261121-big-knife-workorder.md）。
// created 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十刀第 3 段）。
// 名字都以 "part." 或者 "asset." 开头。参数都是 JSON；新的 GUID 一律由发起的人铸好、写在参数里。
// 每条命令先查后做：owner 不在、部件不在、parts 认不出、参数样子不对 = 抛，说清是哪一样，什么都没写（查全在第一下写之前）。
// 写只经 AssetWriter 的放、插、删、copy、repoint。命令不读摆放（setOverride 只是写那一格）。
// 摆一份 = part.add；替换 = part.setOf；删一样东西照旧是工件的 remove（不连坐：摆着它的部件原样留着，变成找不到）。
// 不做（记着）：做成组件、炸开、挪进另一个定义时带几何的那几种；口岸的那几条；清孤儿。
// edited 2026-11-23 by Claude Opus 5.5（Catsup小弟，大刀第十六刀第 5.2 节）：去掉每次现编的那张「主人的全部部件」表和整张的 partsIn——
//   要哪一项就 w.find(owner, ["parts", { by: "guid", is: id }])，只查拿到的那几项认不认得出；清单里别的项（认不出的、重号的）命令不看（重号归规矩）。
//   代价（指导意见）：随参数里点到的那几项，不随清单长短。
import type { AssetWriter, Guid } from "../asset-workpiece/index.ts";
import type { CommandTable, Json, WritePass } from "../undo/index.ts";
import { isObj, readableItem, type PartItem } from "./parts-read.ts";
import { repoint } from "../dependency/refs.ts";

type Args = { readonly [k: string]: Json };
const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

function bad(cmd: string, what: string): never { throw new Error(`${cmd}: ${what}`); }
function argsOf(cmd: string, x: Json | undefined, keys: readonly string[], optional: readonly string[] = []): Args {
  if (!isObj(x)) bad(cmd, "args is a dictionary");
  for (const k of Object.keys(x)) if (!keys.includes(k) && !optional.includes(k)) bad(cmd, `unknown arg ${JSON.stringify(k)}`);
  for (const k of keys) if (!has(x, k)) bad(cmd, `missing arg ${k}`);
  return x;
}
function guidArg(cmd: string, v: Json | undefined, what: string): Guid {
  if (typeof v !== "string" || !GUID_RE.test(v)) bad(cmd, `${what} ${JSON.stringify(v)} is not a lowercase 8-4-4-4-12 GUID`);
  return v as Guid;
}
function partIdArg(cmd: string, v: Json | undefined, what: string): Guid {
  if (typeof v !== "string" || !v) bad(cmd, `${what} ${JSON.stringify(v)} is not a part guid (a non-empty string)`);
  return v as Guid;
}
function idList(cmd: string, v: Json | undefined, what: string): Guid[] {
  if (!Array.isArray(v) || v.length === 0) bad(cmd, `${what} is a non-empty list of part guids`);
  const out = (v as Json[]).map((x, i) => partIdArg(cmd, x, `${what}[${i}]`));
  if (new Set(out).size !== out.length) bad(cmd, `${what} names a part twice`);
  return out;
}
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

/** 把部件的动作登记进命令表。名字都以 "part." 或者 "asset." 开头。 */
export function registerPartCommands(table: CommandTable<AssetWriter>): void {
  /** owner、part（{ guid, of, override? }）、before?：插一项（没有 parts 键 = 先放一张空的）；插在 before 前面，没给 = 最后。 */
  table.define("part.add", { run(w, p, x) {
    const C = "part.add", a = argsOf(C, x, ["owner", "part"], ["before"]);
    const owner = guidArg(C, a.owner, "owner"), { keyed } = ownerOf(C, w, owner);
    const pa = a.part;
    if (!isObj(pa)) bad(C, "part is { guid, of, override? }");
    for (const k of Object.keys(pa)) if (k !== "guid" && k !== "of" && k !== "override") bad(C, `part has an unknown key ${JSON.stringify(k)}`);
    const guid = guidArg(C, pa.guid, "part.guid"), of = guidArg(C, pa.of, "part.of");
    if (has(pa, "override") && !isObj(pa.override)) bad(C, "part.override is a dictionary");
    if (partAt(C, w, owner, guid, keyed)) bad(C, `part ${guid} is already in the parts of ${owner}`);
    let before: Guid | undefined;
    if (has(a, "before")) { before = partIdArg(C, a.before, "before"); needPart(C, w, owner, before, keyed); }
    const item: { [k: string]: Json } = { guid, of: { ref: of } };
    if (has(pa, "override")) item.override = clone(pa.override as Json);
    ensureParts(w, p, owner, keyed);
    insertPart(C, w, p, owner, item, before);
  } });

  /** owner、parts：删这几项。 */
  table.define("part.remove", { run(w, p, x) {
    const C = "part.remove", a = argsOf(C, x, ["owner", "parts"]);
    const owner = guidArg(C, a.owner, "owner"), ids = idList(C, a.parts, "parts"), { keyed } = ownerOf(C, w, owner);
    needParts(C, w, owner, ids, keyed);
    w.delete(p, owner, ["parts"], ids, { by: "guid" });
  } });

  /** owner、part、to、before?：挪到 to 的 parts 里（to 就是 owner = 只换先后）；guid 不换，那一项原样。 */
  table.define("part.move", { run(w, p, x) {
    const C = "part.move", a = argsOf(C, x, ["owner", "part", "to"], ["before"]);
    const owner = guidArg(C, a.owner, "owner"), to = guidArg(C, a.to, "to"), id = partIdArg(C, a.part, "part");
    const src = ownerOf(C, w, owner), it = needPart(C, w, owner, id, src.keyed);
    const dst = to === owner ? src : ownerOf(C, w, to, "to");
    if (to !== owner && partAt(C, w, to, id, dst.keyed, "to")) bad(C, `part ${id} is already in the parts of ${to}`);
    let before: Guid | undefined;
    if (has(a, "before")) {
      before = partIdArg(C, a.before, "before");
      if (before === id) bad(C, "before is the part being moved");
      needPart(C, w, to, before, dst.keyed, "to");
    }
    const item = clone(it as unknown as Json);
    w.delete(p, owner, ["parts"], [id], { by: "guid" });
    ensureParts(w, p, to, dst.keyed);
    insertPart(C, w, p, to, item, before, "to");
  } });

  /** owner、parts、of：这几项改成摆 of。 */
  table.define("part.setOf", { run(w, p, x) {
    const C = "part.setOf", a = argsOf(C, x, ["owner", "parts", "of"]);
    const owner = guidArg(C, a.owner, "owner"), ids = idList(C, a.parts, "parts"), of = guidArg(C, a.of, "of"), { keyed } = ownerOf(C, w, owner);
    needParts(C, w, owner, ids, keyed);
    w.put(p, owner, ["parts"], ids, ids.map(() => ({ ref: of })), { by: "guid", sub: ["of"] });
  } });

  /** owner、parts、name、values（和 parts 一样长；null = 拿掉这一格）：改这几项盖的那个 property（整个为单位）。 */
  table.define("part.setOverride", { run(w, p, x) {
    const C = "part.setOverride", a = argsOf(C, x, ["owner", "parts", "name", "values"]);
    const owner = guidArg(C, a.owner, "owner"), ids = idList(C, a.parts, "parts"), { keyed } = ownerOf(C, w, owner);
    const name = a.name;
    if (typeof name !== "string" || !name) bad(C, "name is a non-empty string");
    const vs = a.values;
    if (!Array.isArray(vs) || vs.length !== ids.length) bad(C, "values is a list as long as parts");
    const items = needParts(C, w, owner, ids, keyed);
    const inner: Guid[] = [], innerV: Json[] = [], fresh: Guid[] = [], freshV: Json[] = [], gone: Guid[] = [];
    ids.forEach((id, i) => {
      const v = (vs as Json[])[i], ov = items[i].override;
      if (v === null) { if (ov && has(ov, name)) gone.push(id); }
      else if (ov) { inner.push(id); innerV.push(v); }
      else { fresh.push(id); freshV.push({ [name]: v }); }
    });
    if (inner.length) w.put(p, owner, ["parts"], inner, innerV, { by: "guid", sub: ["override", name] });
    if (fresh.length) w.put(p, owner, ["parts"], fresh, freshV, { by: "guid", sub: ["override"] });
    if (gone.length) w.delete(p, owner, ["parts"], gone, { by: "guid", sub: ["override", name] });
  } });

  /** pairs（[[旧 guid, 新 guid], …]）：每样抄一份（只抄一层）；这一组里互相指着的改指新的，指着外面的不动；里面部件的 guid 照抄。 */
  table.define("asset.duplicate", { run(w, p, x) {
    const C = "asset.duplicate", a = argsOf(C, x, ["pairs"]);
    const ps = a.pairs;
    if (!Array.isArray(ps) || ps.length === 0) bad(C, "pairs is a non-empty list of [old, new]");
    const map = new Map<Guid, Guid>(), news = new Set<Guid>();
    (ps as Json[]).forEach((pr, i) => {
      if (!Array.isArray(pr) || pr.length !== 2) bad(C, `pairs[${i}] is [old, new]`);
      const o = guidArg(C, pr[0], `pairs[${i}] old`), n = guidArg(C, pr[1], `pairs[${i}] new`);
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
  table.define("part.makeUnique", { run(w, p, x) {
    const C = "part.makeUnique", a = argsOf(C, x, ["owner", "parts", "guid"]);
    const owner = guidArg(C, a.owner, "owner"), ids = idList(C, a.parts, "parts"), guid = guidArg(C, a.guid, "guid"), { keyed } = ownerOf(C, w, owner);
    const ofs = new Set(needParts(C, w, owner, ids, keyed).map((it) => it.of.ref));
    if (ofs.size !== 1) bad(C, "the parts don't all place the same thing");
    const of = [...ofs][0];
    if (!w.has(of)) bad(C, `the parts place ${of}, which is not there`);
    if (w.has(guid)) bad(C, `guid ${guid} is already there`);
    w.copy(p, of, guid);
    w.put(p, owner, ["parts"], ids, ids.map(() => ({ ref: guid })), { by: "guid", sub: ["of"] });
  } });
}
