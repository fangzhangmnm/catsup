// src/document-model/asset-commands/index.ts —— 底层命令：照工件写的面一一对应（大刀第二十刀第 2 节；施工单 ai-docs/20261121-big-knife-workorder.md「第二十刀」；
//   设计 ai-docs/20261124-command-tiers-design.md，user 1.572「三条规矩 同意」「批量和高效 同意」「名字先按你的来」「做」）。
// created 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第二十刀第 3 段）。一个出口：registerAssetCommands(reg)。
// 级都是 "low"。最早六条，级都是 "low"：document.asset.add（写的面 add）、document.asset.set_property_values（put）、document.asset.insert_property_items（insert）、document.asset.delete_property_values（delete）、
//   document.asset.delete（remove；第十二刀起住 src/document-model/dependency，第二十刀搬到这里）、document.asset.copy（copy；第二十一刀新登记）。
// 参数原样往下交，写的面抛什么就是什么（头三个保留的键照旧写不了，那是写的面拦的）。这里只多两件写的面上没有的：
//   document.asset.set_property_values 的 values / value 正好给一个（value = 一个值给全部目标）；document.asset.delete 先查每样都在（一样不在 = 什么都没删）。
// 不变量不在这里查：靠落定前的规矩和各层自己的容错（三条规矩第 2 条）。
// 第二十刀不登的表和字节，第二十八刀登了（见下）。上层的 document.asset.shallowCopy 里面照旧直接叫写的面 copy（part.makeUnique 2026-12-05 搬进部件引擎，叫的是 document.asset.copy），不经 document.asset.copy。
// 部件引擎工单第 2 刀（edited 2026-12-05 by Claude Fable 5.2，user：「元婴的正确性是对api系统无知的」）：这里只剩「名字 → 程序」。每条命令的说明、参数的 schema住 API 那边（src/systems/api/document-model-api.ts），
//   参数的 schema由 APIRegistry 查；这里的程序不靠那道检查——参数是什么都得要么被写的面拒掉、要么照规矩写对。
// 出自己文件夹只拿类型：工件（写的面、路、身份）、登记册（施工单第 5 节第 6 条）。JSON 值的类型从写的面 put 的签名上取。
// edited 2026-11-25 by Claude Opus 5.5（Catsup小弟，大刀第二十一刀第 1 段）：照 user 定的名字改名（setValues → setPropertyValues、insertItems → insertPropertyItems、
//   removeValues → deletePropertyValues、remove → delete）；新登记 document.asset.copy（from、to），写的面上的方法名不动。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第二十八刀乙）：几何和字节的十二条（名字 user 批的）。参数里的 domain = 图元的种类（新词）；
//   数的数组走登记册的 numbers 样子。表在不在只看有没有列（统筹 11-26）：addAttribute 在表不在时建一张零行的表；addElements 表不在 = 拒；
//   deleteAttribute 删最后一列时表里还有活着的行 = 拒、没有 = 连表一起拿掉；deleteElements 不拿掉表。
//   字节那四条经写的面的 setBlobBytes / writeBlobRange / setBlobLength / setBlob(undefined)。删一样不在的东西（说明、字节）= 拒（照 document.asset.delete）。
// edited 2026-12-10 by Claude Fable 5.2（绘制工单第 11 刀；user 12-09 批）：里面能改的那一种 blob 的两条 document.asset.createBlob（照格式名新建）、document.asset.editBlob（改里面）。
//   spec、edit 的意思归那种 blob 自己；这里只照格式名找（hooks.blobKinds，建文档时各家交的那张表）、原样转手。
import type { AssetWriter, Guid, JsonId, JsonPath } from "../asset-workpiece/index.ts";
import type { CommandRegistry, NumbersArg } from "../command-registry/index.ts";

/** 一种里面能改的内容怎么新建（类型从写的面的签名上取：这个文件出去的 import 只指向工件和登记册）。 */
type BlobKind = { create(spec: unknown): NonNullable<Parameters<AssetWriter["setBlob"]>[2]> };
/** 一样东西的内容对象（类型同样从写的面的签名上取）。 */
type WorkpieceBlob = NonNullable<Parameters<AssetWriter["setBlob"]>[2]>;
/** 改里面时并行递过去的大块的数（名字 → 数的数组；类型从内容对象的 edit 的签名上取）。 */
type Buffers = Parameters<NonNullable<NonNullable<WorkpieceBlob["inside"]>["edit"]>>[3];
const NO_BUFFERS: Buffers = Object.freeze({});
/** 命令参数里可以夹的数的数组有哪几种。和撤销库的 NUMBERS_KINDS 同一张名单；这个文件出去的 import 只许是类型，所以自己写一遍：
 *  多写一种 = 下面的类型对不上、编译不过；漏一种 = test/painting-buffers-guard.test.ts 红。 */
const TYPED = [Float64Array, Float32Array, Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array] as const satisfies readonly (new (n: number) => Buffers[string])[];
const isTyped = (v: unknown): boolean => TYPED.some((k) => v instanceof k);
/** 写的面收的 JSON 值。 */
type Json = Parameters<AssetWriter["put"]>[4][number];
/** 一列的样子、一张表（从写的面的签名上取）。 */
type ColumnSpec = Parameters<AssetWriter["addTable"]>[4][number]["spec"];
type Table = ReturnType<AssetWriter["addTable"]>;
/** document.asset.add_attribute 收的那一列的声明：和 ColumnSpec 一样，只是 default_value 写成 JSON 的清单（参数的 schema 没有「数或者 null」这一种，里面是什么由容器查）、继承规则可以只写三栏、缺 interpolation（缺了照默认表补，见那条命令）。 */
type AttributeSpecArg = Omit<ColumnSpec, "inheritance" | "default_value"> & { readonly default_value?: readonly Json[] } & { readonly inheritance?: Omit<NonNullable<ColumnSpec["inheritance"]>, "interpolation"> & { readonly interpolation?: NonNullable<ColumnSpec["inheritance"]>["interpolation"] } };
/** 字节：Uint8Array 原样用；别的数的数组、数的清单一个一个查——不是 0 到 255 的整数 = 抛（不靠上面有人先查过参数的 schema；
 *  Uint8Array.from 会把 256、-1、1.5 悄悄截成别的数。部件引擎工单第 2 刀，2026-12-05：参数的检查搬出元婴之后公共随机乱走掺坏数查出来的）。 */
function bytesOf(cmd: string, v: unknown): Uint8Array {
  if (v instanceof Uint8Array) return v;
  if (!Array.isArray(v) && !ArrayBuffer.isView(v)) bad(cmd, "bytes is an array of integers from 0 to 255");
  const src = v as unknown as ArrayLike<unknown>, out = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) {
    const x = src[i];
    if (typeof x !== "number" || !Number.isInteger(x) || x < 0 || x > 255) bad(cmd, `bytes[${i}] ${String(x)} is not an integer from 0 to 255`);
    out[i] = x;
  }
  return out;
}
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
function bad(cmd: string, what: string): never { throw new Error(`${cmd}: ${what}`); }

/** 这样东西这种图元的表；没有 = 拒（这样东西不在 = 另一句）。 */
function tableOf(w: AssetWriter, cmd: string, a: { readonly asset: Guid; readonly domain: string }): Table {
  const g = a.asset, d = a.domain;
  if (!w.has(g)) bad(cmd, `asset: ${g} is not in this file`);
  return w.table(g, d) ?? bad(cmd, `${g} has no ${d} table (add an attribute first)`);
}

/** 把底层命令经登记册登记。名字都以 "document.asset." 开头，级都是 "low"。 */
/** opts.afterAdd（上岸表第 112 件，2026-11-30）：document.asset.add 把东西放进去之后、同一条命令里叫一次（标准的登记单接的是几何类型的「建真相列」；这一层不认识几何类型）。 */
/** opts.defaultInheritance（文件协议收尾，2026-12-04）：document.asset.add_attribute 的 spec 没写 inheritance 时问一次——交回四栏 = 照它补进声明、并且说一声（inheritDefaulted）；
 *  交回 null = 不补。标准的登记单接的是几何类型的默认继承规则表；这一层不认识几何类型。 */
export function registerAssetCommands(reg: CommandRegistry<AssetWriter>, hooks?: {
  readonly afterAdd?: (w: AssetWriter, pass: Parameters<AssetWriter["add"]>[0], guid: Guid) => void;
  /** document.asset.add_attribute 的 spec 没写 default_value 时问一次（列的默认值工单第 1 刀，2026-12-17）：交回一份 = 写进声明、并且说一声；没给这个口 = 由容器补，不说。 */
  readonly defaultValue?: (spec: Omit<ColumnSpec, "default_value">) => ColumnSpec["default_value"] | null;
  readonly defaultInheritance?: (w: AssetWriter, guid: Guid, domain: string, spec: Omit<ColumnSpec, "inheritance" | "default_value">) => ColumnSpec["inheritance"] | null;
  /** 格式名 → 这种 blob 怎么新建（绘制工单第 11 刀，2026-12-10）：document.asset.create_blob 照格式名找。这一层只存这张表，不看里面。没给 = 一种都没有。 */
  readonly blobKinds?: Readonly<Record<string, BlobKind>>;
}): void {
  reg.define({ name: "document.asset.add", run(w, p, a) {
      w.add(p, a.asset, a.type, has(a, "properties") ? a.properties : undefined);
      hooks?.afterAdd?.(w, p, a.asset);
    } });

  reg.define({ name: "document.asset.set_property_values", run(w, p, a) {
      const C = "document.asset.set_property_values", hv = has(a, "values"), h1 = has(a, "value");
      if (hv === h1) bad(C, hv ? "give values or value, not both" : "give values or value");
      const ids = a.ids, values = hv ? a.values! : ids.map(() => a.value!);
      w.put(p, a.asset, a.at, ids, values, opts(a));
    } });

  reg.define({ name: "document.asset.insert_property_items", run(w, p, a) {
      w.insert(p, a.asset, a.at, a.items, { by: a.by, ...(has(a, "before") ? { before: a.before } : {}) });
    } });

  reg.define({ name: "document.asset.delete_property_values", run(w, p, a) {
      w.delete(p, a.asset, a.at, a.ids, opts(a));
    } });

  reg.define({ name: "document.asset.delete_unsupported_version_properties", run(w, p, a) {
      w.deleteNotReadProperties(p, a.asset, a.properties);
    } });

  reg.define({ name: "document.asset.delete", run(w, p, a): number {
      const gs = a.assets;
      for (const g of gs) if (!w.has(g)) bad("document.asset.delete", `assets: ${g} is not in this file`);
      for (const g of gs) w.remove(p, g);
      return gs.length;
    } });

  reg.define({ name: "document.asset.copy", run(w, p, a) {
      w.copy(p, a.from, a.new_asset);
    } });

  registerGeometryAndBytes(reg, hooks?.defaultInheritance, hooks?.defaultValue, hooks?.blobKinds);
}

/** 几何（表、表的说明）和字节的十二条（大刀第二十八刀乙）。 */
function registerGeometryAndBytes(reg: CommandRegistry<AssetWriter>, defaultInheritance?: (w: AssetWriter, guid: Guid, domain: string, spec: Omit<ColumnSpec, "inheritance" | "default_value">) => ColumnSpec["inheritance"] | null, defaultValue?: (spec: Omit<ColumnSpec, "default_value">) => ColumnSpec["default_value"] | null, kinds?: Readonly<Record<string, BlobKind>>): void {
  reg.define({ name: "document.asset.add_elements", run(w, p, a): number[] {
      const t = tableOf(w, "document.asset.add_elements", a);
      return t.addRows(p, a.count, has(a, "values") ? a.values : undefined);
    } });

  reg.define({ name: "document.asset.delete_elements", run(w, p, a) { tableOf(w, "document.asset.delete_elements", a).removeRows(p, a.indices); } });

  reg.define({ name: "document.asset.add_attribute", run(w, p, a, comment) {
      const C = "document.asset.add_attribute", g = a.asset, d = a.domain;
      let spec: AttributeSpecArg = a.spec;
      if (!w.has(g)) bad(C, `asset: ${g} is not in this file`);
      const { default_value: _, ...undecided } = spec;
      if (spec.inheritance === undefined) {
        const fill = defaultInheritance?.(w, g, d, undecided);
        if (fill) { spec = { ...spec, inheritance: fill }; comment({ code: "inheritDefaulted", domain: d, column: spec.name, merge: fill.merge, grown: fill.grown, differ: fill.differ, interpolation: fill.interpolation }); }
      }
      else if (typeof spec.inheritance === "object" && spec.inheritance !== null && spec.inheritance.interpolation === undefined) {
        // 写了继承规则、只缺 interpolation 那一栏（绘制工单第 3 刀）：这一栏照默认表补、说一声；别的三栏照写的
        const { inheritance: _given, ...bare } = undecided, fill = defaultInheritance?.(w, g, d, bare);
        if (fill) { spec = { ...spec, inheritance: { ...spec.inheritance, interpolation: fill.interpolation } }; comment({ code: "interpolationDefaulted", domain: d, column: spec.name, interpolation: fill.interpolation }); }
      }
      // 没写 default_value（列的默认值工单第 1 刀，2026-12-17）：照类型补、说一声。写了的对不对由容器查
      if (spec.default_value === undefined) {
        const byType = defaultValue?.(spec as ColumnSpec);
        if (byType) { spec = { ...spec, default_value: byType }; comment({ code: "defaultValueDefaulted", domain: d, column: spec.name, default_value: JSON.stringify(byType) }); }
      }
      // 交给容器：只缺 interpolation、又没有默认表补（这样东西不是 mesh）的那一份照原样交过去，由容器拒（undo/arrays.ts 的 checkSpec 照任何输入查）。
      //   类型上证明不了它是一份完整的 ColumnSpec，这里放宽一次（给 API 加类型的工单第 3 刀，2026-12-12；不改行为就绕不开，写进了工单「第 3 刀做出来的样子」）。
      const column = spec as ColumnSpec;
      const t = w.table(g, d), data = has(a, "values") ? a.values : undefined;
      if (t) t.addColumn(p, column, data);
      else w.addTable(p, g, d, 0, [{ spec: column, data: data ?? [] }]);
    } });

  reg.define({ name: "document.asset.delete_attribute", run(w, p, a) {
      const C = "document.asset.delete_attribute", t = tableOf(w, C, a), name = a.attribute, cols = t.columns();
      if (!cols.some((c) => c.name === name)) bad(C, `${a.asset} ${a.domain} has no attribute ${JSON.stringify(name)}`);
      if (cols.length > 1) { t.removeColumn(p, name); return; }
      if (t.count > 0) bad(C, `${JSON.stringify(name)} is the last attribute of ${a.asset} ${a.domain}, which still has ${t.count} elements (delete them first)`);
      w.removeTable(p, a.asset, a.domain);
    } });

  reg.define({ name: "document.asset.set_attribute_values", run(w, p, a) { tableOf(w, "document.asset.set_attribute_values", a).set(p, a.attribute, a.indices, a.values); } });

  reg.define({ name: "document.asset.set_geometry_metadata", run(w, p, a) { w.setTableNote(p, a.asset, a.key, a.value); } });

  reg.define({ name: "document.asset.delete_geometry_metadata", run(w, p, a) {
      const C = "document.asset.delete_geometry_metadata", g = a.asset, k = a.key;
      if (!w.has(g)) bad(C, `asset: ${g} is not in this file`);
      if (!has(w.tableNotes(g) ?? {}, k)) bad(C, `${g} has no note ${JSON.stringify(k)}`);
      w.setTableNote(p, g, k, undefined);
    } });

  reg.define({ name: "document.asset.set_blob", run(w, p, a) { w.setBlobBytes(p, a.asset, a.format, bytesOf("document.asset.set_blob", a.bytes)); } });

  reg.define({ name: "document.asset.delete_blob", run(w, p, a) {
      const C = "document.asset.delete_blob", g = a.asset;
      if (!w.has(g)) bad(C, `asset: ${g} is not in this file`);
      if (w.blob(g) === undefined) bad(C, `${g} has no bytes`);
      w.setBlob(p, g, undefined);
    } });

  reg.define({ name: "document.asset.set_blob_range", run(w, p, a) { w.writeBlobRange(p, a.asset, a.offset, bytesOf("document.asset.set_blob_range", a.bytes)); } });

  reg.define({ name: "document.asset.set_blob_length", run(w, p, a) { w.setBlobLength(p, a.asset, a.length); } });

  // 里面能改的那一种 blob 的两条（绘制工单第 11 刀，2026-12-10；user 12-09 批）：新建、改里面。spec、edit 原样交给那种 blob 自己，这里不看。
  reg.define({ name: "document.asset.create_blob", run(w, p, a) {
      const C = "document.asset.create_blob", g = a.asset, format = a.format;
      if (!w.has(g)) bad(C, `asset: ${g} is not in this file`);
      if (typeof format !== "string" || !kinds || !has(kinds, format)) bad(C, `no kind of content is registered for the format ${JSON.stringify(format)}`);
      const blob = kinds[format].create(a.spec);
      if (!blob || blob.format !== format) bad(C, `the kind registered for ${JSON.stringify(format)} made content of the format ${JSON.stringify(blob?.format)}`);
      w.setBlob(p, g, blob);
    } });

  reg.define({ name: "document.asset.edit_blob", run(w, p, a) {
      const C = "document.asset.edit_blob", g = a.asset;
      if (!w.has(g)) bad(C, `asset: ${g} is not in this file`);
      const blob = w.blob(g);
      if (blob === undefined) bad(C, `${g} has no content`);
      const inside = blob.inside;
      if (!inside || typeof inside.edit !== "function") bad(C, `the content of ${g} (format ${JSON.stringify(blob.format)}) cannot be edited inside`);
      // read（绘制工单第 28 刀，2026-12-13；user 批）：改的时候另外几样东西的内容也递过去给它读。这里只查在不在、有没有内容、不是被改的那一样、不重复；
      //   递的是内容对象本身，里面不看。只在这一条命令里递，被改的那一样读完不许留着（它的规矩，写在 BlobInside.edit）。
      const read: WorkpieceBlob[] = [];
      if (has(a, "read")) {
        const ids: unknown = a.read;
        if (!Array.isArray(ids)) bad(C, "read is a list of guids");
        const seen = new Set<unknown>();
        for (const id of ids) {
          if (typeof id !== "string" || !w.has(id as Guid)) bad(C, `read: ${String(id)} is not in this file`);
          if (id === g) bad(C, `read: ${id} is the asset being edited`);
          if (seen.has(id)) bad(C, `read: ${id} is listed twice`);
          seen.add(id);
          const other = w.blob(id as Guid);
          if (other === undefined) bad(C, `read: ${id} has no content`);
          read.push(other);
        }
      }
      // buffers（绘制工单第 82 刀，2026-12-15；user 批）：大块的数走并行的这一个参数，edit 照旧是纯 JSON。这里只查是一个字典、每个值是数的数组（撤销库的 NUMBERS_KINDS）；
      //   里面的数、哪些名字、多长不看，原样递给内容对象（它只许读、只在这一次调用里用，规矩写在 BlobInside.edit）。没给 = 空的字典。
      let buffers: Buffers = NO_BUFFERS;
      if (has(a, "buffers")) {
        const bs: unknown = a.buffers;
        if (bs === null || typeof bs !== "object" || Array.isArray(bs) || ArrayBuffer.isView(bs)) bad(C, "buffers is a dictionary from name to a typed array");
        for (const name of Object.keys(bs)) if (!isTyped((bs as { [k: string]: unknown })[name])) bad(C, `buffers.${name} is one of ${TYPED.map((k) => k.name).join(", ")}`);
        buffers = bs as Buffers;
      }
      return inside.edit(p, a.edit, read, buffers) as never;
    } });
}

function opts(a: { readonly by?: string; readonly sub?: JsonPath }): { by?: string; sub?: JsonPath } | undefined {
  if (!has(a, "by") && !has(a, "sub")) return undefined;
  return { ...(has(a, "by") ? { by: a.by } : {}), ...(has(a, "sub") ? { sub: a.sub } : {}) };
}

// ---- 这一页二十条命令的参数类型（给 API 加类型的工单第 3 刀，2026-12-12 Claude Opus 5.5）：登记进元婴的 DocumentModelCommandMap（../command-registry/index.ts）。
// 只是契约：处理函数照旧不靠上面有人查过参数，不对的由写的面拒。API 的声明（src/systems/api/document-model-api.ts）照这里核对。
declare module "../command-registry/index.ts" {
  interface DocumentModelCommandMap {
    "document.asset.add": { readonly asset: Guid; readonly type: string; readonly properties?: { readonly [k: string]: Json } };
    "document.asset.set_property_values": { readonly asset: Guid; readonly at: JsonPath; readonly ids: readonly JsonId[]; readonly values?: readonly Json[]; readonly value?: Json; readonly by?: string; readonly sub?: JsonPath };
    "document.asset.insert_property_items": { readonly asset: Guid; readonly at: JsonPath; readonly by: string; readonly items: readonly Json[]; readonly before?: JsonId };
    "document.asset.delete_property_values": { readonly asset: Guid; readonly at: JsonPath; readonly ids: readonly JsonId[]; readonly by?: string; readonly sub?: JsonPath };
    "document.asset.delete_unsupported_version_properties": { readonly asset: Guid; readonly properties: readonly string[] };
    "document.asset.delete": { readonly assets: readonly Guid[] };
    "document.asset.copy": { readonly from: Guid; readonly new_asset: Guid };
    "document.asset.add_elements": { readonly asset: Guid; readonly domain: string; readonly count: number; readonly values?: { readonly [attribute: string]: NumbersArg } };
    "document.asset.delete_elements": { readonly asset: Guid; readonly domain: string; readonly indices: NumbersArg };
    "document.asset.add_attribute": { readonly asset: Guid; readonly domain: string; readonly spec: AttributeSpecArg; readonly values?: NumbersArg };
    "document.asset.delete_attribute": { readonly asset: Guid; readonly domain: string; readonly attribute: string };
    "document.asset.set_attribute_values": { readonly asset: Guid; readonly domain: string; readonly attribute: string; readonly indices: NumbersArg; readonly values: NumbersArg };
    "document.asset.set_geometry_metadata": { readonly asset: Guid; readonly key: string; readonly value: string };
    "document.asset.delete_geometry_metadata": { readonly asset: Guid; readonly key: string };
    "document.asset.set_blob": { readonly asset: Guid; readonly format: string; readonly bytes: NumbersArg };
    "document.asset.delete_blob": { readonly asset: Guid };
    "document.asset.set_blob_range": { readonly asset: Guid; readonly offset: number; readonly bytes: NumbersArg };
    "document.asset.set_blob_length": { readonly asset: Guid; readonly length: number };
    "document.asset.create_blob": { readonly asset: Guid; readonly format: string; readonly spec: Json };
    "document.asset.edit_blob": { readonly asset: Guid; readonly edit: Json; readonly read?: readonly Guid[]; readonly buffers?: Buffers };
  }
}
