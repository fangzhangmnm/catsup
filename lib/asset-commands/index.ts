// lib/asset-commands/index.ts —— 底层命令：照工件写的面一一对应（大刀第二十刀第 2 节；施工单 ai-docs/20261121-big-knife-workorder.md「第二十刀」；
//   设计 ai-docs/20261124-command-tiers-design.md，user 1.572「三条规矩 同意」「批量和高效 同意」「名字先按你的来」「做」）。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 3 段）。一个出口：registerAssetCommands(reg)。
// 六条，级都是 "low"：asset.add（写的面 add）、asset.setPropertyValues（put）、asset.insertPropertyItems（insert）、asset.deletePropertyValues（delete）、
//   asset.delete（remove；第十二刀起住 lib/dependency，第二十刀搬到这里）、asset.copy（copy；第二十一刀新登记）。
// 参数原样往下交，写的面抛什么就是什么（头三个保留的键照旧写不了，那是写的面拦的）。这里只多两件写的面上没有的：
//   asset.setPropertyValues 的 values / value 正好给一个（value = 一个值给全部目标）；asset.delete 先查每样都在（一样不在 = 什么都没删）。
// 不变量不在这里查：靠落定前的规矩和各层自己的容错（三条规矩第 2 条）。
// 不登：表的那几条、字节（施工单「这一刀不做」）。上层的 asset.shallowCopy、part.makeUnique 里面照旧直接叫写的面 copy，不经 asset.copy。
// 出自己文件夹只拿类型：工件（写的面、路、身份）、登记册（施工单第 5 节第 6 条）。JSON 值的类型从写的面 put 的签名上取。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 1 段）：照 user 定的名字改名（setValues → setPropertyValues、insertItems → insertPropertyItems、
//   removeValues → deletePropertyValues、remove → delete）；新登记 asset.copy（from、to），写的面上的方法名不动。
import type { AssetWriter, Guid, JsonId, JsonPath } from "../asset-workpiece/index.ts";
import type { CommandRegistry, Param, Shape } from "../command-registry/index.ts";

/** 写的面收的 JSON 值。 */
type Json = Parameters<AssetWriter["put"]>[4][number];
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
function bad(cmd: string, what: string): never { throw new Error(`${cmd}: ${what}`); }

/** 身份：字符串或者数（JSON 容器带身份的清单里，身份字段的值就是这两种）。 */
const ID: Shape = { kind: "union", of: [{ kind: "string" }, { kind: "number" }] };
/** 路：可以空的清单，每一步是一个键（string），或者按身份找清单里的一项（{ by, is }）。 */
const PATH: Shape = { kind: "list", allowEmpty: true, of: { kind: "union", of: [{ kind: "string" }, { kind: "record", fields: { by: { shape: { kind: "string" } }, is: { shape: ID } } }] } };
const GUID: Param = { shape: { kind: "guid" }, doc: "The asset to write." };
const AT: Param = { shape: PATH, doc: "Path from the top of the asset's properties to the container to write in (empty = the top)." };
const IDS: Param = { shape: { kind: "list", of: ID, unique: true }, doc: "The children of that container: keys of a dictionary, or ids (by `by`) of items in a list." };
const BY: Param = { shape: { kind: "string" }, optional: true, doc: "The id field when the container is a list of items with ids." };
const SUB: Param = { shape: PATH, optional: true, doc: "Path inside each child to the place actually written (default: the child itself)." };

/** 把底层命令经登记册登记。名字都以 "asset." 开头，级都是 "low"。 */
export function registerAssetCommands(reg: CommandRegistry<AssetWriter>): void {
  reg.define({ name: "asset.add", tier: "low", doc: "Adds a new asset with the given type and properties.",
    params: {
      guid: { shape: { kind: "guid" }, doc: "The new asset's guid (not in this file yet)." },
      type: { shape: { kind: "string" }, doc: "The asset type (one of the registered types)." },
      properties: { shape: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "Its properties (default: none)." },
    },
    run(w, p, a) {
      w.add(p, a.guid as Guid, a.type as string, has(a, "properties") ? a.properties as { readonly [k: string]: Json } : undefined);
    } });

  reg.define({ name: "asset.setPropertyValues", tier: "low", doc: "Sets values in one container of an asset's properties: one value per child (`values`), or one value for all of them (`value`); give exactly one of the two.",
    params: {
      guid: GUID, at: AT, ids: IDS,
      values: { shape: { kind: "list", of: { kind: "json" } }, optional: true, doc: "One value per child, in the same order as ids." },
      value: { shape: { kind: "json" }, optional: true, doc: "One value for every child." },
      by: BY, sub: SUB,
    },
    run(w, p, a) {
      const C = "asset.setPropertyValues", hv = has(a, "values"), h1 = has(a, "value");
      if (hv === h1) bad(C, hv ? "give values or value, not both" : "give values or value");
      const ids = a.ids as JsonId[], values = hv ? a.values as Json[] : ids.map(() => a.value as Json);
      w.put(p, a.guid as Guid, a.at as JsonPath, ids, values, opts(a));
    } });

  reg.define({ name: "asset.insertPropertyItems", tier: "low", doc: "Inserts items into a list with ids in an asset's properties, before the item with id `before`, or at the end.",
    params: {
      guid: GUID, at: { ...AT, doc: "Path from the top of the asset's properties to the list." },
      by: { shape: { kind: "string" }, doc: "The id field of the list's items." },
      items: { shape: { kind: "list", of: { kind: "json" } }, doc: "The items to insert, in order." },
      before: { shape: ID, optional: true, doc: "Insert before the item with this id (default: at the end)." },
    },
    run(w, p, a) {
      w.insert(p, a.guid as Guid, a.at as JsonPath, a.items as Json[], { by: a.by as string, ...(has(a, "before") ? { before: a.before as JsonId } : {}) });
    } });

  reg.define({ name: "asset.deletePropertyValues", tier: "low", doc: "Removes children from one container of an asset's properties (keys of a dictionary, or items of a list with ids), or the place given by `sub` inside each.",
    params: { guid: GUID, at: AT, ids: IDS, by: BY, sub: SUB },
    run(w, p, a) {
      w.delete(p, a.guid as Guid, a.at as JsonPath, a.ids as JsonId[], opts(a));
    } });

  reg.define({ name: "asset.delete", tier: "low", doc: "Removes the given assets; their users are left pointing at nothing.",
    params: { guids: { shape: { kind: "list", of: { kind: "guid" }, unique: true }, doc: "Assets in this file." } },
    run(w, p, a): number {
      const gs = a.guids as Guid[];
      for (const g of gs) if (!w.has(g)) bad("asset.delete", `guids: ${g} is not in this file`);
      for (const g of gs) w.remove(p, g);
      return gs.length;
    } });

  reg.define({ name: "asset.copy", tier: "low", doc: "Copies an asset (its properties, tables and blob) to a new guid.",
    params: {
      from: { shape: { kind: "guid" }, doc: "The asset to copy." },
      to: { shape: { kind: "guid" }, doc: "The new asset's guid (not in this file yet)." },
    },
    run(w, p, a) {
      w.copy(p, a.from as Guid, a.to as Guid);
    } });
}

function opts(a: { readonly [k: string]: unknown }): { by?: string; sub?: JsonPath } | undefined {
  if (!has(a, "by") && !has(a, "sub")) return undefined;
  return { ...(has(a, "by") ? { by: a.by as string } : {}), ...(has(a, "sub") ? { sub: a.sub as JsonPath } : {}) };
}
