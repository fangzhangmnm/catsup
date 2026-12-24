// src/document-model/geometry-type/index.ts —— 几何类型（geometry type）：元婴里知道「有哪几种几何类型、每一种的真相列、表和表之间怎么连」的那一层（上岸表第 99 件）。
// created 2026-11-29 by Claude Fable 5.2。设计稿 ai-docs/20261129-geometry-type-layer-proposal.md；讨论 ai-docs/talks/20261129-geometry-type-layer-in-yuanying.md。
// 位置（user 11-29）：元婴里，文档的口的下面，和部件和展开（src/document-model/expansion）并排。
// 它知道：有哪几种几何类型；每一种的真相列是哪几列、每列是哪一种（列的种类、宽、行号指着谁、哪一类量）；每一种「表和表之间怎么连」的规矩。
// 还知道（上岸表第 126 件，2026-12-02）：每一种的内置的表（mesh 的 active：Active Selection 的住处）的声明。
// 还知道（上岸表第 114 件，user 2026-11-30 选的放法）：每一种的内置列（真相之外、软件认得的列：mesh 的选中、棱、接缝、藏、材质槽……）的完整声明，含继承规则。
//   加这些列的人（自由建模的命令、选择系统）都来这里拿，声明只有这一个主人；用户自己挂的列由挂的人写声明。
// 它不知道：怎么改几何（归自由建模）；点的位置合不合理、流形不流形；用户自己挂的列；派生数据怎么算；列的单位那句话登没登记过（attribute-unit）；行号指着活着的行（工件自带的规矩 index）。
// 注册制（user 11-29：「可扩充，不写死，用注册制度」「注册当然geometry-type管」）：GeometryTypes 是登记册；标准的那一本登记三种——mesh（./mesh.ts）、planar_brep（./planar-brep.ts）、empty（没有真相列）。
// unknown_type（user 11-29：「没写或者写错了自动变成unknown-type」「unknown-type attribute不能写」）：定义的 property geometry_type 没写、或者写的不是登记过的名字。
//   它的 attribute（表、列、表的说明）不能写；不检查，不改；名字、property、被部件摆出来照常。整样东西是这一步新放进来的（新加、抄来的）可以带着表进来。
// 维护的不变量（规矩 geometry-type；每条命令之后只查这条命令碰过的，不成立 = 拒这一条；打开文件时整份查，不成立 = 读不懂，不自愈。
//   上岸表第 112 件，user 2026-11-30 定：规矩挂在每条指令之后。不是命令跑出来的一步在落定前照这一步碰过的查）：
//   1. 定义的 property geometry_type 不能直接改写（判法是「这一段写过这一格、而这样东西不是这一段整样新放进来的」= 拒；写回同一个名字容器不记成写过，不拒）。
//   2. 登记过的类型：真相列都在、每列的种类对（所以删不掉）。
//   3. 这种类型自己的规矩（GeometryTypeEntry.check）。
// 只 import src/document-model/asset-workpiece、src/document-model/undo 的类型，src/document-model/attribute-unit，度量衡小库的类型。不 import 文档的口：交出去的登记单照它的形状写。
import { valueIn, type AssetChange, type AssetChanges, type AssetReader, type AssetWriter, type CellsBefore, type Guid, type Rule, type RuleBefore, type RuleProblem } from "../asset-workpiece/index.ts";
import type { ColumnInheritance, ColumnInit, ColumnSpec, ColumnType, DefaultValue, Json, WritePass } from "../undo/index.ts";
import { defaultValueByType, defaultValueProblem, inheritanceProblem } from "../undo/index.ts";
import { quantityOf } from "../attribute-unit/index.ts";
import type { Quantity } from "../../utilities/units/index.ts";
import { MESH_GEOMETRY_TYPE } from "./mesh.ts";
import { PLANAR_BREP_GEOMETRY_TYPE } from "./planar-brep.ts";
import { version, type Version } from "../../backward-compatibility/index.ts";

/** 定义的 property：这个定义是哪一种几何类型。 */
export const GEOMETRY_TYPE_KEY = "geometry_type";
/** 带几何类型的那种东西（asset 的类型）。 */
export const DEFINITION_ASSET_TYPE = "definitions";
export const GEOMETRY_TYPE_RULE_NAME = "geometry-type";

/** 一列真相：哪张表（domain）、哪一列、列的种类、宽；行号列指着哪种图元（of）；带量纲的列要求是哪一类量（quantity；要求的是一类量，不是一句死的单位）。 */
export interface TruthColumn {
  readonly domain: string; readonly column: string;
  readonly type: ColumnType; readonly tuple_size: number;
  /** 新建定义时这一列写的单位（带 quantity 的列要给；quantity 要求的是一类量，这一句是新建时写的那一个）。上岸表第 112 件。 */
  readonly newUnit?: string;
  readonly of?: string; readonly quantity?: Quantity;
  /** 新建时声明里写的 default_value（一格凭空来时填什么；列的默认值工单第 1 刀，2026-12-17）：宽度个数。 */
  readonly default_value: DefaultValue;
  /** 这一列进门时不在、可以照别的真相列恢复的才写（文件协议收尾工单第 2 刀，user 2026-12-04：「我记得真相六列里面有一列是可以推导的。如果这一列丢了可以自愈。我们承诺这个」
   *  「自动做，顶多提示里说一下」）。写了 = 这一列不是必须有的：打开文件时它不在（它那张表在），登记册叫这个口恢复、放进表里、说一声。
   *  read(表, 列) = 进门的那一份里这一列的数（不在 = null；数还没有人查过，行号可能指着不在的行）；rows(表) = 那张表几行（表不在 = 0）。
   *  交回这一列的数（它那张表的行数 × width 个）；恢复不了 = null（照旧算缺了这一列）。
   *  「是不是必须有」和「在的时候查不查」是两件事（user 同日：「可以没有，但是有了一定得对，算内核」「内核和必须有是两个正交的概念」）：恢复出来的、文件里写着的，进门之后照同一条规矩查。 */
  readonly restore?: (read: (domain: string, column: string) => ArrayLike<number> | null, rows: (domain: string) => number) => number[] | null;
}
/** 一列真相列新建时的声明（建定义、进门时恢复共用）。bool 不写 tuple_size：文件里 bool 列只有一维的（src/catsup-file/format.ts），写了就存得下、打不开。edited 2026-12-24 by Claude Code（BRep 第 27 刀） */
const truthSpec = (c: TruthColumn): ColumnSpec => ({ name: c.column, type: c.type, ...(c.type === "bool" ? {} : { tuple_size: c.tuple_size }), ...(c.of !== undefined ? { of: c.of } : {}), ...(c.newUnit !== undefined ? { unit: c.newUnit } : {}), default_value: c.default_value } as unknown as ColumnSpec);
/** 一列内置列：在哪几张表上（domains）、完整的声明（spec；同一个名字在这几张表上是同一份声明）。 */
export interface BuiltinColumn { readonly domains: readonly string[]; readonly spec: ColumnSpec }
/** 一张内置的表（上岸表第 126 件，2026-12-02）：真相四张表之外、软件认得的表——表名（domain）和它每一列完整的声明。
 *  和内置列不同：整张表是这种类型自己的，没有「并成一行、凭空长出来」，所以列不带继承规则。建定义时和真相列一起建（addTruthColumns）；
 *  定义上没有这张表的（别处来的文件）= 用到的人第一次写的时候照这份声明补建。 */
export interface BuiltinTable {
  readonly domain: string; readonly columns: readonly ColumnSpec[];
  /** 建定义时这张表建几行（格都是那一列的默认值：行号列 −1）。建定义时就建好，之后写那几格只是写格——加表、加行算改过、写入的门不放行，写格可以登记成不算改过。 */
  readonly rows: number;
}
/** 一种几何类型的登记：名字、真相列、内置列、内置的表、规矩。 */
export interface GeometryTypeEntry {
  readonly name: string;
  /** 这种几何类型现在的号（文件协议：几何的文件没有自己的号，跟着这样东西的小表里这种几何类型的那一行；升哪一位看文件协议大局图第二组）。 */
  readonly version: Version;
  readonly truthColumns: readonly TruthColumn[];
  /** 内置列的声明（上岸表第 114 件）。没有 = 这种类型没有内置列。 */
  readonly builtinColumns?: readonly BuiltinColumn[];
  /** 内置的表的声明（上岸表第 126 件）。没有 = 这种类型没有内置的表。 */
  readonly builtinTables?: readonly BuiltinTable[];
  /** 默认的继承规则（文件协议收尾，2026-12-04）：这种类型的定义上，一列进门时没写继承规则该补什么（哪张表、这一列的声明 → 三栏）；
   *  这张表不归这种类型管 = null。没有这个口 = 这种类型不要求继承规则，不补。 */
  defaultInheritance?(domain: string, spec: ColumnSpec): ColumnInheritance | null;
  /** 这种类型「表和表之间怎么连」的规矩。叫它之前真相列已经查过都在、种类都对。change = 这一步里这样东西变了什么（只查碰过的行）；null = 整份查。
   *  before = 读这样东西的一张表的一列里被动过的格原来的值（上岸表第 112 件；change 是 null 时没有）。
   *  交回第一处毛病（一句话），都成立 = null。不抛、不写。 */
  check?(reader: AssetReader, guid: Guid, change: AssetChange | null, before?: (domain: string, column: string) => CellsBefore | null): string | null;
}
/** 进门时要对人说的一件事（一小块普通数据：代号、哪样东西、几个字段）。代号现在八个：defaultValueDefaulted（没写 default_value，照类型补上了）、defaultValueNotRecognized（写着的 default_value 这个程序不认识，原样带着、照类型补的那一份办）、interpolationDefaulted（继承规则只缺 interpolation 那一栏，照默认补上了：interpolation）、truthColumnRestored（一列真相列文件里没有，照别的真相列恢复了）、inheritDefaulted（没写继承规则，照默认补上了：merge / grown / differ / interpolation）、
 *  inheritNotRecognized（继承规则这个程序不认识，原样带着）、columnTypeNotKnown（列的种类不认识，照存法带着：type）、columnKeysCarried（声明里带着不认识的键：keys）。 */
export type DoorNote = { readonly code: string; readonly guid: Guid; readonly [k: string]: string | number };
export type { MeshDomain } from "./mesh.ts";
export { MESH_GEOMETRY_TYPE, MESH_BUILTIN_COLUMNS, MESH_ACTIVE_TABLE, meshDefaultInheritance, type MeshBuiltinName } from "./mesh.ts";
export { ACTIVE_SELECTION_TABLE, activeSelectionOf, type ActiveSelection } from "./active-selection.ts";
export { PLANAR_BREP_GEOMETRY_TYPE, PLANAR_BREP_GRID } from "./planar-brep.ts";
/** empty：算一种。没有真相列。 */
export const EMPTY_GEOMETRY_TYPE: GeometryTypeEntry = Object.freeze({ name: "empty", version: version(1, 0, 0), truthColumns: Object.freeze([]) });

/** 这种类型在这张表上叫这个名字的内置列的声明；没有 = null。 */
export function builtinColumnOf(entry: GeometryTypeEntry, domain: string, name: string): ColumnSpec | null {
  return entry.builtinColumns?.find((c) => c.spec.name === name && c.domains.includes(domain))?.spec ?? null;
}

/** 这种类型叫这个名字的内置的表的声明；没有 = null。 */
export function builtinTableOf(entry: GeometryTypeEntry, domain: string): BuiltinTable | null {
  return entry.builtinTables?.find((t) => t.domain === domain) ?? null;
}

/** property geometry_type 的值里写着的几何类型的名字：值 = { "value": 名字 }（只有一个值的 property；user 2026-12-04：property 的值是字典）。
 *  没写、不是这个样子、名字不是字符串 = null。文件那一侧也用这一个读法（app 壳递给文件库：几何的字节跟着哪种几何类型）。 */
export function geometryTypeNameIn(value: unknown): string | null {
  const v = valueIn(value as Json | undefined);
  return typeof v === "string" ? v : null;
}
/** 这个定义写着的几何类型的名字，原样：没写、写的不是字符串、这样东西不在 = null。不查登没登记过（派生数据按名字挑自己的做法时用它）。 */
export function geometryTypeName(reader: AssetReader, guid: Guid): string | null {
  return geometryTypeNameIn(reader.find(guid, [GEOMETRY_TYPE_KEY]));
}

/** 登记册。 */
export class GeometryTypes {
  readonly #byName = new Map<string, GeometryTypeEntry>();
  /** 登记一种。名字重了、样子不对 = 抛。 */
  register(entry: GeometryTypeEntry): this {
    if (!entry || typeof entry.name !== "string" || !entry.name || !entry.version || !Array.isArray(entry.truthColumns)) throw new Error("GeometryTypes.register: an entry is { name: non-empty string, version, truthColumns, check? }");
    if (entry.name === "unknown") throw new Error("GeometryTypes.register: the name \"unknown\" is taken (it is what of() says for unknown_type)");
    if (this.#byName.has(entry.name)) throw new Error(`GeometryTypes.register: ${entry.name} is already registered`);
    const seen = new Set<string>();
    for (const c of entry.truthColumns) {
      const full = `${c.domain}.${c.column}`;
      if (seen.has(full)) throw new Error(`GeometryTypes.register: ${entry.name} lists ${full} twice`);
      seen.add(full);
      if ((c.type === "index") !== (c.of !== undefined)) throw new Error(`GeometryTypes.register: ${entry.name} ${full}: of goes with type index, and only with it`);
      if (c.quantity !== undefined && c.type !== "float_with_unit" && c.type !== "int_with_unit") throw new Error(`GeometryTypes.register: ${entry.name} ${full}: quantity goes with float_with_unit / int_with_unit only`);
      if ((c.quantity !== undefined) !== (typeof c.newUnit === "string" && c.newUnit.length > 0)) throw new Error(`GeometryTypes.register: ${entry.name} ${full}: newUnit goes with quantity, and only with it`);
    }
    this.#byName.set(entry.name, entry);
    return this;
  }
  /** 照名字拿；没登记 = undefined。 */
  get(name: string): GeometryTypeEntry | undefined { return this.#byName.get(name); }
  /** 登记过的名字，照登记的先后。 */
  names(): string[] { return [...this.#byName.keys()]; }
  /** 这样东西是哪一种：登记过的那一条；没写或者写的不是登记过的名字 = "unknown"（unknown_type）；不是定义、不在 = undefined。 */
  of(reader: AssetReader, guid: Guid): GeometryTypeEntry | "unknown" | undefined {
    if (reader.find(guid, ["_type"]) !== DEFINITION_ASSET_TYPE) return undefined;
    const name = geometryTypeName(reader, guid);
    return (name !== null && this.#byName.get(name)) || "unknown";
  }
  /** 这种几何类型的定义上，这一列进门时该补的继承规则；不补 = null：这一列已经写了、是真相列、这种类型没登记或者没有默认表、这张表不归它管。 */
  defaultInheritance(typeName: string | null, domain: string, spec: ColumnSpec): ColumnInheritance | null {
    if (spec.inheritance !== undefined || typeName === null) return null;
    const entry = this.#byName.get(typeName);
    if (!entry?.defaultInheritance || entry.truthColumns.some((c) => c.domain === domain && c.column === spec.name)) return null;
    return entry.defaultInheritance(domain, spec);
  }
  /** 继承规则写了、只缺 interpolation 那一栏（这一栏出来之前写的声明；绘制工单第 3 刀，2026-12-09）：照默认表补上这一栏，交回补齐的四栏。
   *  不补 = null：没写继承规则、这一栏已经在、是真相列、这种类型没登记或者没有默认表、这张表不归它管。别的三栏原样（对不对由叫的人问 inheritanceProblem：补完还不对 = 整本当成不认识的，原样带着，不往里补）。 */
  withInterpolation(typeName: string | null, domain: string, spec: ColumnSpec): ColumnInheritance | null {
    const inh: unknown = spec.inheritance;
    if (typeName === null || typeof inh !== "object" || inh === null || Array.isArray(inh) || Object.prototype.hasOwnProperty.call(inh, "interpolation")) return null;
    const { inheritance: _, ...bare } = spec, fill = this.defaultInheritance(typeName, domain, bare);
    return fill ? ({ ...(inh as object), interpolation: fill.interpolation } as ColumnInheritance) : null;
  }
  /** 一个定义的表进门（打开文件时读好的内容放进文档之前）：把每一列的声明整理成元婴收得下的样子，交回整理过的表和要对人说的事。文件里写着的数不动。
   *  · 这种几何类型的一列真相列不在、登记里写了怎么恢复（TruthColumn.restore）、它那张表在：照别的真相列恢复、放进表里，说一声。恢复不了 = 不放（进门之后照旧算缺了这一列）。
   *  · 继承规则的词容器不认识：那一份原样放进这一列的 carried.inheritance（存的时候原样写回），这一列当成没写。
   *  · 没写继承规则、这种几何类型有默认表：照表补上，写进声明。
   *  · 继承规则只缺 interpolation 那一栏、这种几何类型有默认表：照表补上这一栏，写进声明，说一声（interpolationDefaulted）。
   *  · 没写 default_value（不管哪种几何类型、哪张表）：照类型补上（defaultValueByType），写进声明，说一声。写着、样子不对：和继承规则同一个做法——那一份原样放进 unknown_fields.default_value，当成没写。
   *  · 不认识的种类、声明里带着不认识的键：不动，说一声。
   *  什么都没动、没什么可说 = null。 */
  tablesAtDoor(guid: Guid, typeName: string | null, domains: ReadonlyMap<string, { readonly rows: number; readonly columns: readonly ColumnInit[] }>): { readonly domains: ReadonlyMap<string, { readonly rows: number; readonly columns: readonly ColumnInit[] }>; readonly notes: readonly DoorNote[] } | null {
    const notes: DoorNote[] = [], out = new Map<string, { readonly rows: number; readonly columns: readonly ColumnInit[] }>();
    for (const [domain, t] of domains) {
      out.set(domain, { rows: t.rows, columns: t.columns.map((c) => {
        let spec = c.spec;
        if (spec === null || typeof spec !== "object") return c;   // 样子不对的留给容器拒
        const at = { guid, domain, column: String(spec.name) };
        const whole = this.withInterpolation(typeName, domain, spec);
        if (whole && inheritanceProblem(whole, spec.type) === null) { spec = { ...spec, inheritance: whole }; notes.push({ code: "interpolationDefaulted", ...at, interpolation: whole.interpolation }); }
        if (spec.inheritance !== undefined && inheritanceProblem(spec.inheritance, spec.type) !== null) {
          const { inheritance: inheritance, ...rest } = spec;
          spec = { ...rest, unknown_fields: { ...(spec.unknown_fields ?? {}), inheritance: inheritance as unknown as Json } };
          notes.push({ code: "inheritNotRecognized", ...at });
        }
        const fill = this.defaultInheritance(typeName, domain, spec);
        if (fill) { spec = { ...spec, inheritance: fill }; notes.push({ code: "inheritDefaulted", ...at, merge: fill.merge, grown: fill.grown, differ: fill.differ, interpolation: fill.interpolation }); }
        // default_value：写着、不对 = 原样带着；没写 = 照类型补
        if (spec.default_value !== undefined && defaultValueProblem(spec.default_value, spec) !== null) {
          const { default_value, ...rest } = spec;
          spec = { ...rest, unknown_fields: { ...(spec.unknown_fields ?? {}), default_value: default_value as unknown as Json } };
          notes.push({ code: "defaultValueNotRecognized", ...at });
        }
        else if (spec.default_value === undefined) notes.push({ code: Object.prototype.hasOwnProperty.call(spec.unknown_fields ?? {}, "default_value") ? "defaultValueNotRecognized" : "defaultValueDefaulted", ...at });   // 文件库读不成一张清单的已经在 unknown_fields 里
        const byType = spec.default_value === undefined ? defaultValueByType(spec) : null;
        if (byType) spec = { ...spec, default_value: byType };
        if (spec.type === "unknown") notes.push({ code: "columnTypeNotKnown", ...at, type: String(spec.unknown_fields?.type ?? "") });
        const keys = Object.keys(spec.unknown_fields ?? {}).filter((k) => k !== "type" && k !== "inheritance" && k !== "default_value");
        if (keys.length) notes.push({ code: "columnKeysCarried", ...at, keys: keys.join(", ") });
        return spec === c.spec ? c : { spec, data: c.data };
      }) });
    }
    for (const c of (typeName !== null && this.#byName.get(typeName)?.truthColumns) || []) {
      const t = out.get(c.domain);
      if (!c.restore || !t || t.columns.some((x) => x.spec?.name === c.column)) continue;
      const data = c.restore((domain, column) => domains.get(domain)?.columns.find((x) => x.spec?.name === column)?.data ?? null, (domain) => domains.get(domain)?.rows ?? 0);
      if (!data || data.length !== t.rows * c.tuple_size) continue;
      out.set(c.domain, { rows: t.rows, columns: [...t.columns, { spec: truthSpec(c), data }] });
      notes.push({ code: "truthColumnRestored", guid, domain: c.domain, column: c.column });
    }
    return notes.length ? { domains: out, notes } : null;
  }
  /** 给一个定义建它那种几何类型的真相列（一行都没有）和内置的表（带登记的那几行，格都是默认值）；已经在的表、列不动。不是定义、unknown_type、这种类型没有真相列 = 什么都不做。
   *  带量纲的列写登记的 newUnit。上岸表第 112 件（2026-11-30，Claude Fable 5.2；user：「建 mesh 定义怎么过规矩 可以」）：
   *  规矩挂在每条指令之后，建定义的那条命令之后真相列就得在——document.asset.add 建完叫这个；别的会新建定义的命令（不是抄一份的）自己叫。 */
  addTruthColumns(w: AssetWriter, pass: WritePass, guid: Guid): void {
    const type = this.of(w, guid);
    if (type === undefined || type === "unknown") return;
    for (const c of type.truthColumns) {
      const spec = truthSpec(c);
      const t = w.table(guid, c.domain);
      if (!t) w.addTable(pass, guid, c.domain, 0, [{ spec, data: [] }]);
      else if (!t.columns().some((x) => x.name === c.column)) t.addColumn(pass, spec);
    }
    // 内置的表（上岸表第 126 件）：和真相列同一条命令里建好，带登记的那几行（格是默认值）；已经在的表不动
    for (const b of type.builtinTables ?? []) {
      if (w.table(guid, b.domain)) continue;
      const t = w.addTable(pass, guid, b.domain, 0, b.columns.map((spec) => ({ spec, data: [] })));
      if (b.rows > 0) t.addRows(pass, b.rows);
    }
  }
}
/** 标准的那一本：mesh、planar_brep、empty。每次叫交回新的一本（要扩充就在它上面接着登记）。 */
export function standardGeometryTypes(): GeometryTypes {
  return new GeometryTypes().register(MESH_GEOMETRY_TYPE).register(PLANAR_BREP_GEOMETRY_TYPE).register(EMPTY_GEOMETRY_TYPE);
}

/** 真相列都在、种类都对；不是 = 第一处的说法。 */
function truthColumnsProblem(r: AssetReader, g: Guid, entry: GeometryTypeEntry): string | null {
  for (const want of entry.truthColumns) {
    const full = `${want.domain}.${want.column}`;
    const spec = r.table(g, want.domain)?.columns().find((c) => c.name === want.column);
    if (!spec) return `no ${full}`;
    if (spec.type !== want.type) return `${full} is ${spec.type}, not ${want.type}`;
    if ((spec.tuple_size ?? 1) !== want.tuple_size) return `${full} is ${spec.tuple_size ?? 1} wide, not ${want.tuple_size}`;
    if (want.of !== undefined && spec.of !== want.of) return `${full} is a row-number column of ${String(spec.of)}, not of ${want.of}`;
    if (want.quantity !== undefined && quantityOf(spec) !== want.quantity) return `${full}: unit ${JSON.stringify(spec.unit)} is not a registered ${want.quantity} unit`;
  }
  return null;
}
/** 这一步的差里，这样东西是不是整样新放进来的（新加、抄来的、拿掉又加上）。 */
const wholeNew = (a: AssetChange): boolean => a.json.some((t) => t.at.length === 0 && t.children === null);
/** 这一步写没写过 geometry_type 这一格（整样新放进来的不算在这里）。 */
function typeWritten(a: AssetChange): boolean {
  for (const t of a.json) {
    if (t.at.length > 0) { if (t.at[0] === GEOMETRY_TYPE_KEY) return true; continue; }
    if (t.children !== null && t.children.by === null && t.children.ids.includes(GEOMETRY_TYPE_KEY)) return true;
  }
  return false;
}
const attributesTouched = (a: AssetChange): boolean => a.tables.size > 0 || a.tablesAdded.length > 0 || a.tablesRemoved.length > 0 || a.notes;

function checkOne(types: GeometryTypes, r: AssetReader, g: Guid, a: AssetChange | null, before?: RuleBefore): string | null {
  const type = types.of(r, g);
  if (type === undefined) return null;                     // 不是定义：不归这一层
  const fresh = a === null || wholeNew(a);
  if (a !== null && !fresh && typeWritten(a)) return `${GEOMETRY_TYPE_KEY} cannot be rewritten directly`;
  if (type === "unknown") {
    // unknown_type：不检查。已经在的，attribute 不能写。
    if (a !== null && !fresh && attributesTouched(a)) return `unknown_type (${GEOMETRY_TYPE_KEY} is ${JSON.stringify(r.find(g, [GEOMETRY_TYPE_KEY]) ?? null)}, not a registered geometry type): its attributes cannot be written`;
    return null;
  }
  if (!fresh && !attributesTouched(a!)) return null;         // 表没动过：真相列和规矩都不用看
  const cols = truthColumnsProblem(r, g, type);
  if (cols) return `${type.name}: ${cols}`;
  if (!type.check) return null;
  let d: string | null;
  try { d = fresh ? type.check(r, g, null) : type.check(r, g, a, before && ((domain, column) => before(g, domain, column))); } catch (e) { d = `internal: ${e instanceof RangeError ? "too large" : e instanceof Error ? e.message : String(e)}`; }
  return d ? `${type.name}: ${d}` : null;
}

/** 这一本登记册的规矩。changes = null 从头查全部；不是 = 只查这一步碰过的东西。一样东西点名第一处。 */
export function geometryTypeRule(types: GeometryTypes): Rule {
  if (!(types instanceof GeometryTypes)) throw new Error("geometryTypeRule: give it the GeometryTypes");
  return Object.freeze({
    name: GEOMETRY_TYPE_RULE_NAME,
    check(r: AssetReader, ch: AssetChanges | null, before?: RuleBefore): readonly RuleProblem[] {
      const out: RuleProblem[] = [];
      if (ch === null) {
        for (const g of [...r.guids()].sort()) { const d = checkOne(types, r, g, null); if (d) out.push({ rule: GEOMETRY_TYPE_RULE_NAME, guid: g, detail: d }); }
        return out;
      }
      for (const [g, a] of ch.assets) {
        if (!r.has(g)) continue;
        const d = checkOne(types, r, g, a, before);
        if (d) out.push({ rule: GEOMETRY_TYPE_RULE_NAME, guid: g, detail: d });
      }
      return out;
    },
  });
}
/** property geometry_type 的定义：名字 → 现在的号（定这个 property 的意思的是这一家）。 */
export const GEOMETRY_TYPE_PROPERTY_DEFINITIONS: Readonly<Record<string, Version>> = Object.freeze({ [GEOMETRY_TYPE_KEY]: version(1, 0, 0) });
/** 交给文档的口的登记单：规矩；这一家定义的 property（geometry_type）；登记过的每种几何类型的号。 */
/** 读好的一样东西（文档的口收的样子里这一层用到的那几栏）。 */
interface AtDoor { readonly guid: Guid; readonly doc: { readonly [k: string]: unknown }; readonly domains: ReadonlyMap<string, { readonly rows: number; readonly columns: readonly ColumnInit[] }> }
export function geometryTypeRegistration(types: GeometryTypes): {
  readonly name: string; rules(): readonly Rule[]; readonly properties: Readonly<Record<string, Version>>; readonly geometryTypes: Readonly<Record<string, Version>>;
  atDoor<A extends AtDoor>(asset: A): { readonly asset: A; readonly notes: readonly DoorNote[] } | null;
} {
  const rule = geometryTypeRule(types);
  return Object.freeze({
    name: "geometry-type", rules: () => [rule], properties: GEOMETRY_TYPE_PROPERTY_DEFINITIONS, geometryTypes: Object.freeze(Object.fromEntries(types.names().map((n) => [n, types.get(n)!.version]))),
    /** 读好的一样东西进门：带着表的（只有定义带表）每一列照 tablesAtDoor 整理。 */
    atDoor<A extends AtDoor>(asset: A): { readonly asset: A; readonly notes: readonly DoorNote[] } | null {
      if (!asset.domains.size) return null;
      const name = asset.doc._type === DEFINITION_ASSET_TYPE ? geometryTypeNameIn(asset.doc[GEOMETRY_TYPE_KEY]) : null;
      const r = types.tablesAtDoor(asset.guid, name, asset.domains);
      return r ? { asset: { ...asset, domains: r.domains }, notes: r.notes } : null;
    },
  });
}
