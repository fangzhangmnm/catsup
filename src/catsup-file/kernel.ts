// src/catsup-file/kernel.ts —— 三维内核和它转租出去的客户：每种 asset 类型、每种 property、每种几何类型（文件协议大局图第一组；上岸表第 165 件）。
// created 2026-12-03 by Claude Fable 5.2。
// workpiece/ 下面（路径相对 workpiece/）：
//   kernel.json                 内核的头 { "written_by", "conventions", "asset_types": { 类型: 号 } }
//                               asset_types = 这份文件里有的每种 asset 类型一行（房东给租客留的放号的格子；同一种类型的 asset 共用一行）。
//   <类型>/<GUID>/<主 JSON>     一样东西：{ "_etag"?, "_timestamp"?, "_needs": 小表, property…… }
//                               小表 { "properties": { property 名: 号 }, "geometry_type"?: { 几何类型: 号 } }：这样东西上的每个 property 一行、
//                               带 geometry.safetensors 的再加几何类型的一行，写的是「读它最低需要哪一版」。
//   <类型>/<GUID>/geometry.safetensors   没有自己的号，跟着小表里几何类型的那一行。
//   <类型>/<GUID>/<内容>.<格式>          这种类型带的那一个 blob。
// 带着的：不认识的 asset 类型（整个文件夹）、workpiece/ 下面不是 <类型>/<GUID>/… 的路径、一样东西的文件夹里这种类型没有的文件、
//   封着的 property（号对不上）、封着的一样东西（它的主 JSON 读不懂；它离不了的几何封着）。都由 src/backward-compatibility 的 open / save 带。
// 名单上没有的 property（types.ts 的 PROPERTIES 里没有）不一样：值照旧交给元婴带着（元婴的 property 制度本来就带着不认识的），
//   文件里它那一行的号原样交出去（KernelAsset.rows）、存的时候原样递回来。
// 样子不对一律不修：一样东西的主 JSON 解不开、小表和里面的东西对不上 = 这样东西封着带走（Unreadable）；内核的头读不懂 = 整份不开。
// 这个文件不 import 元婴；什么样的名字算 GUID 由叫的人递进来。
import { Client, Unreadable, formatVersion, newestVersion, parseVersion, type AnyClient, type Lease, type Parts, type ReadParts, type Version, type Written } from "../backward-compatibility/index.ts";
import { formatObject, readGeometry, type ReadGeometry } from "./format.ts";
import type { Files } from "./container.ts";
import type { Json } from "./shapes.ts";
import { KERNEL, TYPES, UNKNOWN_GEOMETRY_TYPE, type FileType } from "./types.ts";

/** 叫的人递进来的：什么样的名字算 GUID；每种 property、每种登记过的几何类型现在的号（文件库不认识这些名字）。 */
export interface KernelFormat {
  isGuid(s: string): boolean;
  readonly properties: Readonly<Record<string, Version>>;
  readonly geometryTypes: Readonly<Record<string, Version>>;
}

export const KERNEL_HEADER = "kernel.json";
export const GEOMETRY_FILE = "geometry.safetensors";
const NEEDS = "_needs";
const utf8 = new TextEncoder();
const isObj = (v: unknown): v is Record<string, Json> => v !== null && typeof v === "object" && !Array.isArray(v);
const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
function parseObject(bytes: Uint8Array, what: string): Record<string, Json> {
  let v: unknown;
  try { v = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { throw new Unreadable(`${what} is not UTF-8 JSON`); }
  if (!isObj(v)) throw new Unreadable(`${what} is not a JSON object`);
  return v;
}

// ───────────── property、几何类型 ─────────────

/** 一种 property：值是一个 JSON，文件库不看里面。 */
class PropertyClient extends Client<Json, Json> {
  readonly who: string;
  readonly version: Version;
  override readonly fields = ["value"];
  constructor(who: string, version: Version) { super(); this.who = who; this.version = version; }
  part(raw: Json): Parts { return { fields: { value: raw }, leases: [] }; }
  join(pieces: Parts): Json { return pieces.fields.value as Json; }
  read(pieces: ReadParts): Json { return pieces.fields.value as Json; }
  write(value: Json): Written { return { fields: { value }, tenants: [], needs: this.version }; }
}

/** 几何的值：读出来 = 表（parsed）；写的时候交的 = 钉的那一刻已经排好的字节（bytes）。 */
export type GeometryValue = { readonly parsed: ReadGeometry } | { readonly bytes: Uint8Array };
/** 一种几何类型：geometry.safetensors 归它。列的种类是它的租客（上岸表第 166 件，没做）。 */
class GeometryTypeClient extends Client<Uint8Array, GeometryValue> {
  readonly who: string;
  readonly version: Version;
  override readonly fields = ["tables"];
  constructor(who: string, version: Version) { super(); this.who = who; this.version = version; }
  part(raw: Uint8Array): Parts { return { fields: { tables: raw }, leases: [] }; }
  join(pieces: Parts): Uint8Array { return pieces.fields.tables as Uint8Array; }
  read(pieces: ReadParts): GeometryValue {
    const g = readGeometry(pieces.fields.tables as Uint8Array);
    if (typeof g === "string") throw new Unreadable(`geometry: ${g}`);
    return { parsed: g };
  }
  write(value: GeometryValue): Written {
    if (!("bytes" in value)) throw new Error(`${this.who}: geometry is written from bytes laid out at the pin`);
    return { fields: { tables: value.bytes }, tenants: [], needs: this.version };
  }
}


// ───────────── 一种 asset 类型 ─────────────

/** 一样东西读出来 / 要写的样子。 */
export interface AssetValue {
  readonly etag: string | null;
  readonly timestamp: string | null;
  /** property，照文件里（内存里）的先后。封着的不在里面。 */
  readonly properties: readonly (readonly [string, Json])[];
  /** 名单上没有的 property 在小表里的那一行（原样的字符串）。没有那一行的不在里面。 */
  readonly rows: ReadonlyMap<string, string>;
  /** 几何。没有 geometry.safetensors = null。 */
  readonly geometry: GeometryValue | null;
  /** 写的时候：这份几何跟着哪种几何类型的那一行。读出来的不看这一格。 */
  readonly geometryType?: string;
  readonly content: { readonly format: string; readonly bytes: Uint8Array } | null;
}
/** 名单上没有的 property，过一下手（asset 类型的一个字段）：先后、值、小表里的那一行。 */
interface Unlisted { readonly order: readonly string[]; readonly values: Readonly<Record<string, { readonly value: Json; readonly row: string | null }>> }

// 一样东西转租出去的格子的名字：property 一格叫 "p:" + 名字，文件夹里的一个文件叫 "f:" + 文件名（两种名字不撞）。
const P = "p:", F = "f:";

class AssetTypeClient extends Client<Files, AssetValue> {
  readonly who: string;
  readonly version: Version;
  override readonly fields = ["_etag", "_timestamp", "unlisted", "content"];
  override readonly tenants: readonly AnyClient[];
  override readonly cannotDoWithout: readonly string[];
  readonly #T: FileType;
  /** 名单上的 property（名字）。 */
  readonly #listed: ReadonlySet<string>;

  constructor(type: string, T: FileType, properties: readonly AnyClient[], geometries: readonly AnyClient[]) {
    super();
    this.who = type; this.version = T.version; this.#T = T;
    this.#listed = new Set(properties.map((c) => c.who));
    this.tenants = T.geometry ? [...properties, ...geometries] : properties;
    // 带几何的类型离不了它的几何：几何封着 = 这样东西封着（封的是一样东西，不是整份文件）。
    this.cannotDoWithout = T.geometry ? geometries.map((c) => c.who) : [];
  }

  part(raw: Files): Parts {
    const T = this.#T, mainBytes = raw.get(T.main);
    if (mainBytes === undefined) throw new Unreadable(`no ${T.main}`);
    const v = parseObject(mainBytes, T.main);
    if (own(v, "_type")) throw new Unreadable(`${T.main} has a _type key (the type is the folder)`);
    for (const k of ["_etag", "_timestamp"]) if (own(v, k) && typeof v[k] !== "string") throw new Unreadable(`${T.main}: ${k} is not a string`);
    // 小表：和里面的东西对不上（多一行、少一栏、号读不成三个数）= 读不懂，不猜
    const needs = v[NEEDS];
    if (!isObj(needs) || Object.keys(needs).some((k) => k !== "properties" && k !== "geometry_type") || !isObj(needs.properties) || (own(needs, "geometry_type") && !isObj(needs.geometry_type))) throw new Unreadable(`${T.main}: ${NEEDS} is not { properties, geometry_type? }`);
    const rows = needs.properties, names = Object.keys(v).filter((k) => k !== "_etag" && k !== "_timestamp" && k !== NEEDS);
    for (const [k, r] of Object.entries(rows)) if (typeof r !== "string" || !names.includes(k)) throw new Unreadable(`${T.main}: ${NEEDS}.properties.${k} is not the version of a property of this asset`);
    const leases: Lease[] = [], unlisted: Record<string, { value: Json; row: string | null }> = {};
    for (const name of names) {
      if (!this.#listed.has(name)) { unlisted[name] = { value: v[name], row: own(rows, name) ? (rows[name] as string) : null }; continue; }
      const version = parseVersion(rows[name]);
      if (version === null) throw new Unreadable(`${T.main}: ${NEEDS}.properties has no version for ${name}`);
      leases.push({ place: P + name, who: name, version, raw: v[name] });
    }
    const geo = Object.entries(needs.geometry_type ?? {});
    const hasGeo = T.geometry && raw.has(GEOMETRY_FILE);
    if (geo.length !== (hasGeo ? 1 : 0)) throw new Unreadable(`${T.main}: ${NEEDS}.geometry_type does not match ${hasGeo ? `the ${GEOMETRY_FILE} in this folder` : `a folder without ${GEOMETRY_FILE}`}`);
    let content: AssetValue["content"] = null;
    for (const name of [...raw.keys()].sort(byStr)) {
      if (name === T.main) continue;
      const bytes = raw.get(name)!;
      if (name === GEOMETRY_FILE && hasGeo) {
        const version = parseVersion(geo[0][1]);
        if (version === null) throw new Unreadable(`${T.main}: ${NEEDS}.geometry_type.${geo[0][0]} is not a version`);
        leases.push({ place: F + name, who: geo[0][0], version, raw: bytes });
        continue;
      }
      const dot = name.indexOf(".");
      if (content === null && T.content !== null && dot > 0 && dot < name.length - 1 && !name.includes("/") && name.slice(0, dot) === T.content) { content = { format: name.slice(dot + 1), bytes }; continue; }
      leases.push({ place: F + name, who: "", version: null, raw: bytes });   // 这种类型没有的文件：带着
    }
    return { fields: { _etag: v._etag ?? null, _timestamp: v._timestamp ?? null, unlisted: { order: names, values: unlisted } satisfies Unlisted, content }, leases };
  }

  join(pieces: Parts): Files {
    const T = this.#T, f = pieces.fields, u = f.unlisted as Unlisted, content = f.content as AssetValue["content"];
    const out = new Map<string, Uint8Array>(), props = new Map<string, Json>(), rows: Record<string, Json> = {}, geo: Record<string, Json> = {};
    for (const l of pieces.leases) {
      if (l.place.startsWith(P)) { props.set(l.place.slice(P.length), l.raw as Json); rows[l.place.slice(P.length)] = formatVersion(l.version!); continue; }
      const name = l.place.slice(F.length);
      if (name === T.main || out.has(name)) throw new Error(`asset ${this.who}: two things want the file ${JSON.stringify(name)}`);
      out.set(name, l.raw as Uint8Array);
      if (l.who !== "" && l.version !== null) geo[l.who] = formatVersion(l.version);
    }
    for (const [name, x] of Object.entries(u.values)) { if (props.has(name)) throw new Error(`asset ${this.who}: property ${name} is both listed and unlisted`); props.set(name, x.value); if (x.row !== null) rows[name] = x.row; }
    const es: [string, Json][] = [];
    if (f._etag !== null) es.push(["_etag", f._etag as string]);
    if (f._timestamp !== null) es.push(["_timestamp", f._timestamp as string]);
    // 先后：写的人给的先后在前；带着的（封着的 property）跟在后面
    const order = [...u.order.filter((n) => props.has(n)), ...[...props.keys()].filter((n) => !u.order.includes(n))];
    const sortedRows = Object.fromEntries(order.filter((n) => own(rows, n)).map((n) => [n, rows[n]]));
    es.push([NEEDS, Object.keys(geo).length ? { properties: sortedRows, geometry_type: geo } : { properties: sortedRows }]);
    for (const n of order) es.push([n, props.get(n)!]);
    out.set(T.main, utf8.encode(formatObject(es)));
    if (content !== null) {
      const name = `${T.content}.${content.format}`;
      if (out.has(name)) throw new Error(`asset ${this.who}: two things want the file ${JSON.stringify(name)}`);
      out.set(name, content.bytes);
    }
    return out;
  }

  read(pieces: ReadParts): AssetValue {
    const f = pieces.fields, u = f.unlisted as Unlisted;
    const properties: [string, Json][] = [], rows = new Map<string, string>();
    for (const name of u.order) {
      const t = pieces.tenants.get(P + name);
      if (t) properties.push([name, t.value as Json]);
      else if (own(u.values, name)) { properties.push([name, u.values[name].value]); if (u.values[name].row !== null) rows.set(name, u.values[name].row!); }
    }
    const g = pieces.tenants.get(F + GEOMETRY_FILE);
    return { etag: f._etag as string | null, timestamp: f._timestamp as string | null, properties, rows, geometry: g ? (g.value as GeometryValue) : null, content: f.content as AssetValue["content"] };
  }

  write(value: AssetValue): Written {
    const T = this.#T, tenants: { place: string; who: string; value: unknown }[] = [], unlisted: Record<string, { value: Json; row: string | null }> = {};
    for (const [name, v] of value.properties) {
      if (name === "_etag" || name === "_timestamp" || name === "_type" || name === NEEDS) throw new Error(`asset ${this.who}: ${name} is not a property name`);
      if (this.#listed.has(name)) tenants.push({ place: P + name, who: name, value: v });
      else unlisted[name] = { value: v, row: value.rows.get(name) ?? null };
    }
    if (value.geometry !== null) {
      if (!T.geometry || value.geometryType === undefined) throw new Error(`asset ${this.who}: geometry needs a type that carries it and a geometry type`);
      tenants.push({ place: F + GEOMETRY_FILE, who: value.geometryType, value: value.geometry });
    }
    if (value.content !== null && T.content === null) throw new Error(`asset ${this.who}: this type does not carry content`);
    return { fields: { _etag: value.etag, _timestamp: value.timestamp, unlisted: { order: value.properties.map(([n]) => n), values: unlisted } satisfies Unlisted, content: value.content }, tenants, needs: this.version };
  }
}

// ───────────── 三维内核 ─────────────

/** 内核里的一样东西。 */
export interface KernelAsset extends AssetValue { readonly type: string; readonly guid: string }
export interface KernelValue {
  readonly conventions: Json;
  readonly writtenBy: string;
  readonly assets: readonly KernelAsset[];
}

const folder = (type: string, guid: string): string => `${type}/${guid}/`;

export class KernelClient extends Client<Files, KernelValue> {
  readonly who = KERNEL.who;
  readonly version = KERNEL.version;
  override readonly fields = ["written_by", "conventions"];
  override readonly tenants: readonly AnyClient[];
  readonly #isGuid: (s: string) => boolean;
  constructor(format: KernelFormat) {
    super();
    this.#isGuid = format.isGuid;
    const properties = Object.entries(format.properties).map(([name, v]) => new PropertyClient(name, v));
    const geometries = [...Object.entries(format.geometryTypes).filter(([name]) => name !== UNKNOWN_GEOMETRY_TYPE.who), [UNKNOWN_GEOMETRY_TYPE.who, UNKNOWN_GEOMETRY_TYPE.version] as const].map(([name, v]) => new GeometryTypeClient(name, v));
    this.tenants = Object.entries(TYPES).map(([type, T]) => new AssetTypeClient(type, T, properties, geometries));
  }

  part(raw: Files): Parts {
    const headBytes = raw.get(KERNEL_HEADER);
    if (headBytes === undefined) throw new Unreadable(`no ${KERNEL.place}${KERNEL_HEADER}`);
    const head = parseObject(headBytes, KERNEL_HEADER), types = head.asset_types;
    if (!isObj(types)) throw new Unreadable(`${KERNEL_HEADER}: asset_types is not a dictionary`);
    const numbers = new Map<string, Version>();
    for (const [t, text] of Object.entries(types)) {
      const v = parseVersion(text);
      if (v === null) throw new Unreadable(`${KERNEL_HEADER}: asset_types.${t} is not a version`);
      numbers.set(t, v);
    }
    const folders = new Map<string, { who: string; files: Map<string, Uint8Array> }>(), leases: Lease[] = [];
    for (const path of [...raw.keys()].sort(byStr)) {
      if (path === KERNEL_HEADER) continue;
      const m = /^([^/]+)\/([^/]+)\/(.+)$/.exec(path);
      if (!m || !this.#isGuid(m[2])) { leases.push({ place: path, who: "", version: null, raw: raw.get(path)! }); continue; }   // 不是 <类型>/<GUID>/…：带着
      const place = folder(m[1], m[2]);
      let e = folders.get(place);
      if (!e) folders.set(place, (e = { who: m[1], files: new Map() }));
      e.files.set(m[3], raw.get(path)!);
    }
    for (const [place, e] of folders) leases.push({ place, who: e.who, version: numbers.get(e.who) ?? null, raw: e.files });
    const fields: Record<string, Json> = {};
    for (const [k, v] of Object.entries(head)) if (k !== "asset_types") fields[k] = v;
    return { fields, leases };
  }

  join(pieces: Parts): Files {
    const out = new Map<string, Uint8Array>(), numbers = new Map<string, Version>();
    const put = (path: string, bytes: Uint8Array): void => {
      if (out.has(path) || path === KERNEL_HEADER) throw new Error(`kernel: two things want the path ${JSON.stringify(path)}`);
      out.set(path, bytes);
    };
    for (const l of pieces.leases) {
      if (l.who === "") { put(l.place, l.raw as Uint8Array); continue; }
      for (const [name, bytes] of l.raw as Files) put(l.place + name, bytes);
      // 同一种类型的 asset 共用一行：这一行 = 其中最低需要的号里最新的那一个
      if (l.version !== null) numbers.set(l.who, numbers.has(l.who) ? newestVersion(numbers.get(l.who)!, l.version) : l.version);
    }
    const types = Object.fromEntries([...numbers].sort((a, b) => byStr(a[0], b[0])).map(([t, v]) => [t, formatVersion(v)]));
    out.set(KERNEL_HEADER, utf8.encode(formatObject([...Object.entries(pieces.fields as Record<string, Json>), ["asset_types", types]])));
    return out;
  }

  read(pieces: ReadParts): KernelValue {
    const f = pieces.fields;
    if (typeof f.written_by !== "string") throw new Unreadable(`${KERNEL_HEADER}: written_by is missing or not a string`);
    if (!isObj(f.conventions)) throw new Unreadable(`${KERNEL_HEADER}: conventions is missing or not an object`);
    const assets: KernelAsset[] = [];
    for (const [place, t] of pieces.tenants) assets.push({ ...(t.value as AssetValue), type: t.who, guid: place.slice(t.who.length + 1, -1) });
    return { conventions: f.conventions, writtenBy: f.written_by, assets };
  }

  write(value: KernelValue): Written {
    return {
      fields: { written_by: value.writtenBy, conventions: value.conventions },
      tenants: value.assets.map((a) => ({ place: folder(a.type, a.guid), who: a.type, value: a })),
      needs: this.version,
    };
  }
}
