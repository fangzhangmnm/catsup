// src/document-model/asset-commands/index.ts —— 底层命令：照工件写的面一一对应（大刀第二十刀第 2 节；施工单 ai-docs/20261121-big-knife-workorder.md「第二十刀」；
//   设计 ai-docs/20261124-command-tiers-design.md，user 1.572「三条规矩 同意」「批量和高效 同意」「名字先按你的来」「做」）。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 3 段）。一个出口：registerAssetCommands(reg)。
// 级都是 "low"。最早六条，级都是 "low"：document.asset.add（写的面 add）、document.asset.setPropertyValues（put）、document.asset.insertPropertyItems（insert）、document.asset.deletePropertyValues（delete）、
//   document.asset.delete（remove；第十二刀起住 src/document-model/dependency，第二十刀搬到这里）、document.asset.copy（copy；第二十一刀新登记）。
// 参数原样往下交，写的面抛什么就是什么（头三个保留的键照旧写不了，那是写的面拦的）。这里只多两件写的面上没有的：
//   document.asset.setPropertyValues 的 values / value 正好给一个（value = 一个值给全部目标）；document.asset.delete 先查每样都在（一样不在 = 什么都没删）。
// 不变量不在这里查：靠落定前的规矩和各层自己的容错（三条规矩第 2 条）。
// 第二十刀不登的表和字节，第二十八刀登了（见下）。上层的 document.asset.shallowCopy、part.makeUnique 里面照旧直接叫写的面 copy，不经 document.asset.copy。
// 出自己文件夹只拿类型：工件（写的面、路、身份）、登记册（施工单第 5 节第 6 条）。JSON 值的类型从写的面 put 的签名上取。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 1 段）：照 user 定的名字改名（setValues → setPropertyValues、insertItems → insertPropertyItems、
//   removeValues → deletePropertyValues、remove → delete）；新登记 document.asset.copy（from、to），写的面上的方法名不动。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十八刀乙）：几何和字节的十二条（名字 user 批的）。参数里的 domain = 图元的种类（新词）；
//   数的数组走登记册的 numbers 样子。表在不在只看有没有列（统筹 11-26）：addAttribute 在表不在时建一张零行的表；addElements 表不在 = 拒；
//   deleteAttribute 删最后一列时表里还有活着的行 = 拒、没有 = 连表一起拿掉；deleteElements 不拿掉表。
//   字节那四条经写的面的 setBlobBytes / writeBlobRange / setBlobLength / setBlob(undefined)。删一样不在的东西（说明、字节）= 拒（照 document.asset.delete）。
import type { AssetWriter, Guid, JsonId, JsonPath } from "../asset-workpiece/index.ts";
import type { Args, CommandRegistry, Param, Shape } from "../command-registry/index.ts";

/** 写的面收的 JSON 值。 */
type Json = Parameters<AssetWriter["put"]>[4][number];
/** 一列的样子、一张表（从写的面的签名上取）。 */
type ColumnSpec = Parameters<AssetWriter["addTable"]>[4][number]["spec"];
type Table = ReturnType<AssetWriter["addTable"]>;
/** 登记册查过样子的数的数组（Float64Array / Int32Array / Uint8Array 或普通的数的清单）。 */
const nums = (v: unknown): ArrayLike<number> => v as ArrayLike<number>;
const bytesOf = (v: unknown): Uint8Array => (v instanceof Uint8Array ? v : Uint8Array.from(v as ArrayLike<number>));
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
const DOMAIN: Param = { shape: { kind: "string" }, doc: "The kind of element (point, corner, face, edge, ...): which of the asset's tables." };
const ROWS: Param = { shape: { kind: "numbers", of: "i32" }, doc: "Row numbers in that table." };
const ATTR: Param = { shape: { kind: "string" }, doc: "The attribute (column) name." };
/** 这样东西这种图元的表；没有 = 拒（这样东西不在 = 另一句）。 */
function tableOf(w: AssetWriter, cmd: string, a: Args): Table {
  const g = a.guid as Guid, d = a.domain as string;
  if (!w.has(g)) bad(cmd, `guid: ${g} is not in this file`);
  return w.table(g, d) ?? bad(cmd, `${g} has no ${d} table (add an attribute first)`);
}

/** 把底层命令经登记册登记。名字都以 "document.asset." 开头，级都是 "low"。 */
/** opts.afterAdd（上岸表第 112 件，2026-11-30）：document.asset.add 把东西放进去之后、同一条命令里叫一次（标准的登记单接的是几何类型的「建真相列」；这一层不认识几何类型）。 */
/** opts.defaultInheritance（文件协议收尾，2026-12-04）：document.asset.addAttribute 的 spec 没写 inherit 时问一次——交回三栏 = 照它补进声明、并且说一声（inheritDefaulted）；
 *  交回 null = 不补。标准的登记单接的是几何类型的默认继承规则表；这一层不认识几何类型。 */
export function registerAssetCommands(reg: CommandRegistry<AssetWriter>, hooks?: {
  readonly afterAdd?: (w: AssetWriter, pass: Parameters<AssetWriter["add"]>[0], guid: Guid) => void;
  readonly defaultInheritance?: (w: AssetWriter, guid: Guid, domain: string, spec: ColumnSpec) => ColumnSpec["inherit"] | null;
}): void {
  reg.define({ name: "document.asset.add", tier: "low", doc: "Adds a new asset with the given type and properties. A definition whose geometry_type is a registered geometry type gets that type's truth columns (with no rows) in the same command.",
    params: {
      guid: { shape: { kind: "guid" }, doc: "The new asset's guid (not in this file yet)." },
      type: { shape: { kind: "string" }, doc: "The asset type (one of the registered types)." },
      properties: { shape: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "Its properties (default: none)." },
    },
    run(w, p, a) {
      w.add(p, a.guid as Guid, a.type as string, has(a, "properties") ? a.properties as { readonly [k: string]: Json } : undefined);
      hooks?.afterAdd?.(w, p, a.guid as Guid);
    } });

  reg.define({ name: "document.asset.setPropertyValues", tier: "low", doc: "Sets values in one container of an asset's properties: one value per child (`values`), or one value for all of them (`value`); give exactly one of the two.",
    params: {
      guid: GUID, at: AT, ids: IDS,
      values: { shape: { kind: "list", of: { kind: "json" } }, optional: true, doc: "One value per child, in the same order as ids." },
      value: { shape: { kind: "json" }, optional: true, doc: "One value for every child." },
      by: BY, sub: SUB,
    },
    run(w, p, a) {
      const C = "document.asset.setPropertyValues", hv = has(a, "values"), h1 = has(a, "value");
      if (hv === h1) bad(C, hv ? "give values or value, not both" : "give values or value");
      const ids = a.ids as JsonId[], values = hv ? a.values as Json[] : ids.map(() => a.value as Json);
      w.put(p, a.guid as Guid, a.at as JsonPath, ids, values, opts(a));
    } });

  reg.define({ name: "document.asset.insertPropertyItems", tier: "low", doc: "Inserts items into a list with ids in an asset's properties, before the item with id `before`, or at the end.",
    params: {
      guid: GUID, at: { ...AT, doc: "Path from the top of the asset's properties to the list." },
      by: { shape: { kind: "string" }, doc: "The id field of the list's items." },
      items: { shape: { kind: "list", of: { kind: "json" } }, doc: "The items to insert, in order." },
      before: { shape: ID, optional: true, doc: "Insert before the item with this id (default: at the end)." },
    },
    run(w, p, a) {
      w.insert(p, a.guid as Guid, a.at as JsonPath, a.items as Json[], { by: a.by as string, ...(has(a, "before") ? { before: a.before as JsonId } : {}) });
    } });

  reg.define({ name: "document.asset.deletePropertyValues", tier: "low", doc: "Removes children from one container of an asset's properties (keys of a dictionary, or items of a list with ids), or the place given by `sub` inside each.",
    params: { guid: GUID, at: AT, ids: IDS, by: BY, sub: SUB },
    run(w, p, a) {
      w.delete(p, a.guid as Guid, a.at as JsonPath, a.ids as JsonId[], opts(a));
    } });

  reg.define({ name: "document.asset.deleteNotReadProperties", tier: "low", doc: "Removes properties of an asset that this program carries without reading (their version is not one it knows): the carried content is dropped and the names become free again. Undoing brings the content back as it was.",
    params: { guid: GUID, names: { shape: { kind: "list", of: { kind: "string" }, unique: true }, doc: "Property names held by content this program does not read." } },
    run(w, p, a) {
      w.deleteNotReadProperties(p, a.guid as Guid, a.names as string[]);
    } });

  reg.define({ name: "document.asset.delete", tier: "low", doc: "Removes the given assets; their users are left pointing at nothing.",
    params: { guids: { shape: { kind: "list", of: { kind: "guid" }, unique: true }, doc: "Assets in this file." } },
    run(w, p, a): number {
      const gs = a.guids as Guid[];
      for (const g of gs) if (!w.has(g)) bad("document.asset.delete", `guids: ${g} is not in this file`);
      for (const g of gs) w.remove(p, g);
      return gs.length;
    } });

  reg.define({ name: "document.asset.copy", tier: "low", doc: "Copies an asset (its properties, tables and blob) to a new guid.",
    params: {
      from: { shape: { kind: "guid" }, doc: "The asset to copy." },
      to: { shape: { kind: "guid" }, doc: "The new asset's guid (not in this file yet)." },
    },
    run(w, p, a) {
      w.copy(p, a.from as Guid, a.to as Guid);
    } });

  registerGeometryAndBytes(reg, hooks?.defaultInheritance);
}

/** 几何（表、表的说明）和字节的十二条（大刀第二十八刀乙）。 */
function registerGeometryAndBytes(reg: CommandRegistry<AssetWriter>, defaultInheritance?: (w: AssetWriter, guid: Guid, domain: string, spec: ColumnSpec) => ColumnSpec["inherit"] | null): void {
  reg.define({ name: "document.asset.addElements", tier: "low", doc: "Adds elements (rows) to one table of an asset; gives back their row numbers. The table must already have an attribute.",
    params: {
      guid: GUID, domain: DOMAIN,
      count: { shape: { kind: "number" }, doc: "How many elements to add." },
      values: { shape: { kind: "map", keys: "string", of: { kind: "numbers", allowEmpty: true } }, optional: true, doc: "Attribute name to values for the new rows (count x that attribute's width); an attribute that is not given gets its default (0 / false; -1 for a row-number attribute)." },
    },
    run(w, p, a): number[] {
      const t = tableOf(w, "document.asset.addElements", a);
      return t.addRows(p, a.count as number, has(a, "values") ? a.values as unknown as Readonly<Record<string, ArrayLike<number>>> : undefined);
    } });

  reg.define({ name: "document.asset.deleteElements", tier: "low", doc: "Removes elements (rows) from one table of an asset; the table stays even if it is left empty.",
    params: { guid: GUID, domain: DOMAIN, rows: ROWS },
    run(w, p, a) { tableOf(w, "document.asset.deleteElements", a).removeRows(p, nums(a.rows)); } });

  reg.define({ name: "document.asset.addAttribute", tier: "low", doc: "Adds an attribute (column) to one table of an asset; if the asset has no table of that kind yet, makes one with no elements.",
    params: {
      guid: GUID, domain: DOMAIN,
      spec: { shape: { kind: "record", fields: {
        name: { shape: { kind: "string" } },
        type: { shape: { kind: "string" }, doc: "bool, enum, index, floatWithUnit, intWithUnit, genericFloat or genericInt; or unknown for a type this program does not know (then give store, and the type word in carried.type)." },
        store: { shape: { kind: "string" }, optional: true, doc: "For type unknown: how each number is stored: f64, i32, u8 or bool." },
        width: { shape: { kind: "number" }, optional: true, doc: "Numbers per element (default 1)." },
        of: { shape: { kind: "string" }, optional: true, doc: "For type index: the kind of element the numbers point at." },
        unit: { shape: { kind: "string" }, optional: true, doc: "For type floatWithUnit / intWithUnit: the unit, one of the registered units (a dimensionless number says \"1\")." },
        names: { shape: { kind: "list", of: { kind: "string" }, unique: true }, optional: true, doc: "For type enum: the name of each value (value i is names[i])." },
        inherit: { shape: { kind: "record", fields: {
          merge: { shape: { kind: "string" }, doc: "When several elements merge into one: all, any, first or same." },
          grown: { shape: { kind: "string" }, doc: "When an element grows next to another out of nothing: empty or neighbour." },
          differ: { shape: { kind: "string" }, doc: "When the merged values differ: say or quiet." },
        } }, optional: true, doc: "How its values are inherited. Left out on a mesh's point / corner / face / edge table = filled in from the mesh's default table (by element kind and type), and the command says so." },
        carried: { shape: { kind: "map", keys: "string", of: { kind: "json" }, allowEmpty: true }, optional: true, doc: "Keys of its declaration this program does not read; kept as they are and written back to the file." },
      } }, doc: "The attribute." },
      values: { shape: { kind: "numbers", allowEmpty: true }, optional: true, doc: "Its values for the elements already there (rows x width); left out = every element gets the default (0 / false; -1 for a row-number attribute)." },
    },
    run(w, p, a, comment) {
      const C = "document.asset.addAttribute", g = a.guid as Guid, d = a.domain as string;
      let spec = a.spec as unknown as ColumnSpec;
      if (!w.has(g)) bad(C, `guid: ${g} is not in this file`);
      if (spec.inherit === undefined) {
        const fill = defaultInheritance?.(w, g, d, spec);
        if (fill) { spec = { ...spec, inherit: fill }; comment({ code: "inheritDefaulted", domain: d, column: spec.name, merge: fill.merge, grown: fill.grown, differ: fill.differ }); }
      }
      const t = w.table(g, d), data = has(a, "values") ? nums(a.values) : undefined;
      if (t) t.addColumn(p, spec, data);
      else w.addTable(p, g, d, 0, [{ spec, data: data ?? [] }]);
    } });

  reg.define({ name: "document.asset.deleteAttribute", tier: "low", doc: "Removes an attribute (column) from one table of an asset. Removing the last one removes the table, and is refused while the table still has elements.",
    params: { guid: GUID, domain: DOMAIN, name: ATTR },
    run(w, p, a) {
      const C = "document.asset.deleteAttribute", t = tableOf(w, C, a), name = a.name as string, cols = t.columns();
      if (!cols.some((c) => c.name === name)) bad(C, `${a.guid} ${a.domain} has no attribute ${JSON.stringify(name)}`);
      if (cols.length > 1) { t.removeColumn(p, name); return; }
      if (t.count > 0) bad(C, `${JSON.stringify(name)} is the last attribute of ${a.guid} ${a.domain}, which still has ${t.count} elements (delete them first)`);
      w.removeTable(p, a.guid as Guid, a.domain as string);
    } });

  reg.define({ name: "document.asset.setAttributeValues", tier: "low", doc: "Sets one attribute's values on the given elements (rows x width numbers, in the order of rows).",
    params: { guid: GUID, domain: DOMAIN, name: ATTR, rows: ROWS, values: { shape: { kind: "numbers" }, doc: "rows x width numbers." } },
    run(w, p, a) { tableOf(w, "document.asset.setAttributeValues", a).set(p, a.name as string, nums(a.rows), nums(a.values)); } });

  reg.define({ name: "document.asset.setGeometryNote", tier: "low", doc: "Sets one note on an asset's tables (key to text).",
    params: { guid: GUID, key: { shape: { kind: "string" } }, value: { shape: { kind: "string" } } },
    run(w, p, a) { w.setTableNote(p, a.guid as Guid, a.key as string, a.value as string); } });

  reg.define({ name: "document.asset.deleteGeometryNote", tier: "low", doc: "Removes one note from an asset's tables.",
    params: { guid: GUID, key: { shape: { kind: "string" } } },
    run(w, p, a) {
      const C = "document.asset.deleteGeometryNote", g = a.guid as Guid, k = a.key as string;
      if (!w.has(g)) bad(C, `guid: ${g} is not in this file`);
      if (!has(w.tableNotes(g) ?? {}, k)) bad(C, `${g} has no note ${JSON.stringify(k)}`);
      w.setTableNote(p, g, k, undefined);
    } });

  reg.define({ name: "document.asset.setBlob", tier: "low", doc: "Puts bytes on an asset (or replaces its bytes entirely) as the kind written by range.",
    params: { guid: GUID, format: { shape: { kind: "string" }, doc: "What the bytes are." }, bytes: { shape: { kind: "numbers", of: "u8", allowEmpty: true } } },
    run(w, p, a) { w.setBlobBytes(p, a.guid as Guid, a.format as string, bytesOf(a.bytes)); } });

  reg.define({ name: "document.asset.deleteBlob", tier: "low", doc: "Takes an asset's bytes away.",
    params: { guid: GUID },
    run(w, p, a) {
      const C = "document.asset.deleteBlob", g = a.guid as Guid;
      if (!w.has(g)) bad(C, `guid: ${g} is not in this file`);
      if (w.blob(g) === undefined) bad(C, `${g} has no bytes`);
      w.setBlob(p, g, undefined);
    } });

  reg.define({ name: "document.asset.setBlobRange", tier: "low", doc: "Writes bytes into an asset's bytes from offset on; they must be the kind written by range, and the range must lie within their length.",
    params: { guid: GUID, offset: { shape: { kind: "number" } }, bytes: { shape: { kind: "numbers", of: "u8" } } },
    run(w, p, a) { w.writeBlobRange(p, a.guid as Guid, a.offset as number, bytesOf(a.bytes)); } });

  reg.define({ name: "document.asset.setBlobLength", tier: "low", doc: "Changes the length of an asset's bytes (longer = zeros at the end); they must be the kind written by range.",
    params: { guid: GUID, length: { shape: { kind: "number" } } },
    run(w, p, a) { w.setBlobLength(p, a.guid as Guid, a.length as number); } });
}

function opts(a: { readonly [k: string]: unknown }): { by?: string; sub?: JsonPath } | undefined {
  if (!has(a, "by") && !has(a, "sub")) return undefined;
  return { ...(has(a, "by") ? { by: a.by as string } : {}), ...(has(a, "sub") ? { sub: a.sub as JsonPath } : {}) };
}
