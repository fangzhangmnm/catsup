// src/catsup-file/kernel.ts —— 三维内核和它转租出去的每种 asset 类型（文件协议大局图第一组；上岸表第 165、171 件）。
// created 2026-12-03 by Claude Fable 5.2。rewritten 2026-12-04（上岸表第 171 件；user 12-04：号归客户自己管；property 不是客户）。
// rewritten 2026-12-04 夜 by Claude Fable 5.2（user 12-04 夜：property 的值是一个字典，号住在值里，键名带下划线；小表 _needs 退掉）。
// workpiece/ 下面（路径相对 workpiece/）：
//   kernel.json                 内核的头 { "kernel": "21.0.0", "written_by", "conventions" }。kernel = 内核自己的号：自己读、自己写。
//   <类型>/<GUID>/<主 JSON>     一样东西：{ "_version": 号, "_etag"?, "_timestamp"?, property…… }
//                               "_version" = 这样东西的类型的号（它自己的号）。除了下划线开头的键，每个键是一个 property，值是一个字典。
//                               有定义的 property 的值里一个 "_version" = 这个 property 的号。
//                               说几何是哪一种的那个 property（叫的人递名字和读法；产品里 = geometry_type）的值里另有一个 "_geometry_version"
//                               = 这样东西的 geometry.safetensors 跟着的那种几何类型的号（是哪一种 = 这个 property 的值里说的那个名字）。
//                               写的都是「读它最低需要哪一版」。号只在文件里：读的时候取走，写的时候盖上，交出去的值不带。
//   <类型>/<GUID>/geometry.safetensors   没有自己的号，跟着上面那个 "_geometry_version"。那个 property 的值里没有这一格
//                               = 这份几何没有跟着哪一种登记过的几何类型（unknown-type：没有号的概念，不编号，照声明读）。
//   <类型>/<GUID>/<内容>.<格式>          这种类型带的那一个 blob。
// 谁是客户：内核、每种 asset 类型。property、几何类型不是客户（太细）：是一样东西里的成员，号写在上面说的地方，
//   这样东西只保管这些号；判断照成员自己的定义的号（叫的人递进来的 KernelFormat）。没有定义的 property 没有号：值原样交出去、原样写回
//   （它的值里有没有 "_version" 是写它的人自己的事，这里不看、不动）。
// 主 JSON 最上面下划线开头的键不是 property：这个程序不认识的原样带着（不认识的字段）。
// 版本不对拒读的（号这个程序不认识、号读不出来）和不认识的：
//   · 一样东西整样拒读（它的类型不认识、它的号对不上、主 JSON 连号都读不出来、它离不了的几何拒读）：内核自己拿着（keeps），
//     原样交出去（KernelValue.notRead），由叫的人放进元婴——它占着它的 GUID；存的时候原样递回来。
//   · 一个 property 拒读（值里的号这个程序不认识、没有号、号读不成三个数）：这样东西自己拿着，值原样（连同里面的号）交出去（AssetValue.notRead），
//     由叫的人放进元婴——它占着这个名字；存的时候原样写回，一个字不动。
//   · workpiece/ 下面不是 <类型>/<GUID>/… 的路径、一样东西的文件夹里这种类型没有的文件、不认识的几何类型的几何：由读这一份的人带着（Carried）。
// 坏了的（号对得上、内容不是这一版写得出来的样子：戳不是字符串、一个 property 的值不是字典、有几何的号却没有几何文件、跟着登记过的几何类型的几何解不开）：不带着，
//   由 src/backward-compatibility 的 open 交一张单子，叫的人在门口问人。内核的头坏了 = 整份不开。
// 这个文件不 import 元婴；什么样的名字算 GUID、每个有定义的 property 和每种几何类型现在的号、哪个 property 说几何是哪一种由叫的人递进来。
import { Client, Unreadable, formatVersion, member, parseVersion, type AnyClient, type KeptLease, type Lease, type NotReadWhy, type Parts, type ReadParts, type TenantNames, type Version, type Written } from "../backward-compatibility/index.ts";
import { formatObject, readGeometry, type ReadGeometry } from "./format.ts";
import type { Files } from "./container.ts";
import type { Json } from "./shapes.ts";
import { KERNEL, TYPES, UNKNOWN_GEOMETRY_TYPE, type FileType } from "./types.ts";

/** 叫的人递进来的：什么样的名字算 GUID；每个有定义的 property、每种登记过的几何类型现在的号（文件库不认识这些名字）。 */
export interface KernelFormat {
  isGuid(s: string): boolean;
  readonly properties: Readonly<Record<string, Version>>;
  readonly geometryTypes: Readonly<Record<string, Version>>;
  /** 说「这样东西的几何是哪一种」的那个 property：名字（得是有定义的），和从它的值里读出几何类型的名字的读法（没说 = null）。
   *  不给 = 没有哪份几何跟着登记过的几何类型（都照 unknown-type 读写）。 */
  readonly geometryTypeProperty?: { readonly name: string; nameIn(value: Json): string | null };
}

export const KERNEL_HEADER = "kernel.json";
export const GEOMETRY_FILE = "geometry.safetensors";
/** 文件里的号的键（user 2026-12-04：「内部的号用下划线」）：主 JSON 最上面 = 这样东西的类型的号；一个有定义的 property 的值里 = 这个 property 的号。 */
export const VERSION_KEY = "_version";
/** 说几何是哪一种的那个 property 的值里：geometry.safetensors 跟着的那种几何类型的号。 */
export const GEOMETRY_VERSION_KEY = "_geometry_version";
/** 一个字典去掉几个键（先后照旧）。 */
function without(value: unknown, keys: readonly string[]): Json {
  const o = value as Record<string, Json>, out: Record<string, Json> = {};
  for (const k of Object.keys(o)) if (!keys.includes(k)) out[k] = o[k];
  return out;
}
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

// ───────────── 几何类型（一样东西里的成员：号在小表里） ─────────────

/** 几何的值：读出来 = 表（parsed）；写的时候交的 = 钉的那一刻已经排好的字节（bytes）。 */
export type GeometryValue = { readonly parsed: ReadGeometry } | { readonly bytes: Uint8Array };
/** 一种几何类型：geometry.safetensors 的内容归它读；号由这样东西保管（说几何是哪一种的那个 property 的值里）。
 *  unknown-type（这份几何没有跟着哪一种登记过的几何类型）没有号的概念：version = null，不判断，读不懂 = 拒读。 */
class GeometryTypeClient extends Client<Uint8Array, GeometryValue> {
  readonly who: string;
  readonly version: Version | null;
  override readonly numberFrom = "landlord" as const;
  override readonly fields = ["tables"];
  constructor(who: string, version: Version | null) { super(); this.who = who; this.version = version; }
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

/** 版本不对拒读的一个 property：名字、原样的值（连同里面的号）、为什么没读。 */
export interface NotReadProperty { readonly name: string; readonly value: Json; readonly why: NotReadWhy }
/** 一样东西读出来 / 要写的样子。 */
export interface AssetValue {
  readonly etag: string | null;
  readonly timestamp: string | null;
  /** property，照文件里（内存里）的先后；每个值是一个字典。有定义的不带号（号只在文件里）；没有定义的原样。拒读的不在里面。 */
  readonly properties: readonly (readonly [string, Json])[];
  /** 版本不对拒读的 property：原样交出去，存的时候原样递回来。 */
  readonly notRead: readonly NotReadProperty[];
  /** 几何。没有 geometry.safetensors = null。 */
  readonly geometry: GeometryValue | null;
  /** 写的时候：这份几何跟着哪种几何类型（登记过的名字，或者 unknown-type）。读出来的不看这一格。 */
  readonly geometryType?: string;
  readonly content: { readonly format: string; readonly bytes: Uint8Array } | null;
}
/** 没有定义的 property，过一下手（asset 类型的一个字段）：先后、值。 */
interface Unlisted { readonly order: readonly string[]; readonly values: Readonly<Record<string, Json>> }

// 一样东西里转租出去的格子的名字：property 一格叫 "p:" + 名字，文件夹里的一个文件叫 "f:" + 文件名（两种名字不撞）。
const P = "p:", F = "f:";

class AssetTypeClient extends Client<Files, AssetValue> {
  readonly who: string;
  readonly version: Version;
  override readonly fields = ["_etag", "_timestamp", "unlisted", "content"];
  override readonly tenants: readonly AnyClient[];
  override readonly cannotDoWithout: readonly string[];
  readonly #T: FileType;
  /** 有定义的 property（名字）。 */
  readonly #listed: ReadonlySet<string>;
  /** 说几何是哪一种的那个 property（不带几何的类型、叫的人没给 = null）。 */
  readonly #geometryProperty: NonNullable<KernelFormat["geometryTypeProperty"]> | null;

  constructor(type: string, T: FileType, properties: readonly AnyClient[], geometries: readonly AnyClient[], geometryProperty: KernelFormat["geometryTypeProperty"]) {
    super();
    this.who = type; this.version = T.version; this.#T = T;
    this.#listed = new Set(properties.map((c) => c.who));
    this.#geometryProperty = T.geometry && geometryProperty ? geometryProperty : null;
    if (this.#geometryProperty && !this.#listed.has(this.#geometryProperty.name)) throw new Error(`catsup-file: the property that names the geometry type (${this.#geometryProperty.name}) has no definition`);
    this.tenants = T.geometry ? [...properties, ...geometries] : properties;
    // 带几何的类型离不了它的几何：几何拒读 = 这样东西拒读；几何坏了 = 这样东西坏了（是一样东西，不是整份文件）。
    this.cannotDoWithout = T.geometry ? geometries.map((c) => c.who) : [];
  }

  /** 这样东西的文件夹里的文件，文件名照改名和退役的表换成现在的（主 JSON、内容的文件名改过名字的类型；2026-12-09）。
   *  文件名和 property 的名字用的是这种类型的同一张表：两种名字本来不撞（主 JSON、内容的文件名都带点和后缀）。没有要换的 = 原样那一份。 */
  #files(raw: Files, current: TenantNames): Files {
    const now = current(raw.keys());
    let same = true;
    for (const name of raw.keys()) if (now(name) !== name) { same = false; break; }
    if (same) return raw;
    const out = new Map<string, Uint8Array>();
    for (const [name, bytes] of raw) out.set(now(name), bytes);
    return out;
  }
  #main(raw: Files): Record<string, Json> {
    const bytes = raw.get(this.#T.main);
    if (bytes === undefined) throw new Unreadable(`no ${this.#T.main}`);
    return parseObject(bytes, this.#T.main);
  }
  /** 这样东西自己的号：主 JSON 最上面的 "_version"。主 JSON 解不开 = 号都读不出来。 */
  override numberOf(raw: Files, current: TenantNames): Version | null { return parseVersion(this.#main(this.#files(raw, current))[VERSION_KEY]); }
  /** 拒读的 property 自己拿着（交给叫的人放进元婴）；文件夹里别的没读的东西由读这一份的人带着。 */
  override keeps(lease: Lease): boolean { return lease.place.startsWith(P); }

  part(inFolder: Files, current: TenantNames): Parts {
    const raw = this.#files(inFolder, current);
    const T = this.#T, v = this.#main(raw), gp = this.#geometryProperty;
    if (own(v, "_type")) throw new Unreadable(`${T.main} has a _type key (the type is the folder)`);
    for (const k of ["_etag", "_timestamp"]) if (own(v, k) && typeof v[k] !== "string") throw new Unreadable(`${T.main}: ${k} is not a string`);
    // 除了下划线开头的键，每个键是一个 property；值得是字典（不是 = 坏了，不猜）
    const inFile = Object.keys(v).filter((k) => !k.startsWith("_"));
    for (const k of inFile) if (!isObj(v[k])) throw new Unreadable(`${T.main}: the value of property ${k} is not an object`);
    // property 的名字照改名和退役的表换成现在的（值照文件里的名字取）；之后只用现在的名字
    const now = current(inFile), names = inFile.map(now);
    const leases: Lease[] = [], unlisted: Record<string, Json> = {};
    let geoName: string | null = null, geoNumber: Json | undefined;
    for (const was of inFile) {
      const name = now(was), value = v[was] as Record<string, Json>;
      if (!this.#listed.has(name)) { unlisted[name] = value; continue; }
      if (gp && name === gp.name && own(value, GEOMETRY_VERSION_KEY)) { geoName = gp.nameIn(value); geoNumber = value[GEOMETRY_VERSION_KEY]; }
      // 有定义的 property：号在它的值里。没有、读不成三个数 = 不知道是哪一版（拒读）。这一格交出去的是原样的值（号还在里面；读了的在 read 里取走）
      leases.push({ place: P + name, who: name, version: own(value, VERSION_KEY) ? parseVersion(value[VERSION_KEY]) : null, raw: value });
    }
    const hasGeo = T.geometry && raw.has(GEOMETRY_FILE);
    if (geoNumber !== undefined && !hasGeo) throw new Unreadable(`${T.main}: ${gp!.name} has ${GEOMETRY_VERSION_KEY} but this folder has no ${GEOMETRY_FILE}`);
    if (geoNumber !== undefined && geoName === null) throw new Unreadable(`${T.main}: ${gp!.name} has ${GEOMETRY_VERSION_KEY} but names no geometry type`);
    let content: AssetValue["content"] = null;
    for (const name of [...raw.keys()].sort(byStr)) {
      if (name === T.main) continue;
      const bytes = raw.get(name)!;
      if (name === GEOMETRY_FILE && hasGeo) {
        // 跟着哪种几何类型：那个 property 的值里写了几何的号 = 它说的那一种（号读不成三个数 = 拒读）；没写 = 没有跟着哪一种（unknown-type，不编号）
        if (geoName === null) leases.push({ place: F + name, who: UNKNOWN_GEOMETRY_TYPE.who, raw: bytes });
        else leases.push({ place: F + name, who: current([geoName])(geoName), version: parseVersion(geoNumber), raw: bytes });
        continue;
      }
      const dot = name.indexOf(".");
      if (content === null && T.content !== null && dot > 0 && dot < name.length - 1 && !name.includes("/") && name.slice(0, dot) === T.content) { content = { format: name.slice(dot + 1), bytes }; continue; }
      leases.push({ place: F + name, who: "", raw: bytes });   // 这种类型没有的文件：带着
    }
    const fields: Record<string, unknown> = { _etag: v._etag ?? null, _timestamp: v._timestamp ?? null, unlisted: { order: names, values: unlisted } satisfies Unlisted, content };
    // 下划线开头的别的键不是 property：这个程序不认识的原样带着（不在声明的字段里 = 不认识的字段）
    for (const k of Object.keys(v)) if (k.startsWith("_") && k !== VERSION_KEY && k !== "_etag" && k !== "_timestamp") fields[k] = v[k];
    return { fields, leases };
  }

  join(pieces: Parts, needs: Version | null): Files {
    const T = this.#T, f = pieces.fields, u = f.unlisted as Unlisted, content = f.content as AssetValue["content"], gp = this.#geometryProperty;
    const out = new Map<string, Uint8Array>(), props = new Map<string, Json>();
    /** 这一版写的有定义的 property（不是原样放回去的）：名字 → 要盖进它的值里的号（键、号）。 */
    const stamps = new Map<string, [string, string][]>();
    let geo: { who: string; version: Version } | null = null;
    for (const l of pieces.leases) {
      if (l.place.startsWith(P)) {
        const name = l.place.slice(P.length);
        props.set(name, l.raw as Json);
        // 带着号来的 = 这一版写的：号盖进值里。没带号来的 = 原样放回去的（拒读的）：一个字不动
        if (l.version != null) stamps.set(name, [[VERSION_KEY, formatVersion(l.version)]]);
        continue;
      }
      const name = l.place.slice(F.length);
      if (name === T.main || out.has(name)) throw new Error(`asset ${this.who}: two things want the file ${JSON.stringify(name)}`);
      out.set(name, l.raw as Uint8Array);
      if (name === GEOMETRY_FILE && l.who !== "" && l.version != null) geo = { who: l.who, version: l.version };
    }
    // 几何的号盖进说几何是哪一种的那个 property 的值里：只在这一版写了那个 property、它说的名字就是这份几何跟着的那一种的时候
    //   （那个 property 是原样放回去的 = 它自己的值里本来就写着；它不在、说的是别的名字 = 这个号没有地方住，不写：下次读照 unknown-type）
    if (geo !== null && gp && stamps.has(gp.name) && gp.nameIn(props.get(gp.name)!) === geo.who) stamps.get(gp.name)!.push([GEOMETRY_VERSION_KEY, formatVersion(geo.version)]);
    for (const [name, value] of Object.entries(u.values)) { if (props.has(name)) throw new Error(`asset ${this.who}: property ${name} is both defined and undefined`); props.set(name, value); }
    for (const [name, marks] of stamps) {
      const keys = marks.map(([k]) => k);
      props.set(name, { ...Object.fromEntries(marks), ...(without(props.get(name), keys) as Record<string, Json>) });
    }
    const es: [string, Json][] = [[VERSION_KEY, formatVersion(needs!)]];
    if (f._etag !== null) es.push(["_etag", f._etag as string]);
    if (f._timestamp !== null) es.push(["_timestamp", f._timestamp as string]);
    // 带着的不认识的下划线键：原样放回去
    for (const [k, x] of Object.entries(f)) if (k.startsWith("_") && k !== "_etag" && k !== "_timestamp") es.push([k, x as Json]);
    // 先后：写的人给的先后在前；别的（拒读的 property）跟在后面
    const order = [...u.order.filter((n) => props.has(n)), ...[...props.keys()].filter((n) => !u.order.includes(n))];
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
    const f = pieces.fields, u = f.unlisted as Unlisted, gp = this.#geometryProperty;
    const properties: [string, Json][] = [];
    for (const name of u.order) {
      const t = pieces.tenants.get(P + name);
      // 读了的有定义的 property：号取走（号只在文件里）
      if (t) properties.push([name, without(t.value, gp && name === gp.name ? [VERSION_KEY, GEOMETRY_VERSION_KEY] : [VERSION_KEY])]);
      else if (own(u.values, name)) properties.push([name, u.values[name]]);
    }
    const notRead = pieces.kept.map((k): NotReadProperty => ({ name: k.place.slice(P.length), value: k.raw as Json, why: k.why }));
    const g = pieces.tenants.get(F + GEOMETRY_FILE);
    return { etag: f._etag as string | null, timestamp: f._timestamp as string | null, properties, notRead, geometry: g ? (g.value as GeometryValue) : null, content: f.content as AssetValue["content"] };
  }

  write(value: AssetValue): Written {
    const T = this.#T, tenants: { place: string; who: string; value: unknown }[] = [], unlisted: Record<string, Json> = {};
    for (const [name, v] of value.properties) {
      if (name.startsWith("_")) throw new Error(`asset ${this.who}: ${name} is not a property name (keys that start with "_" are not properties)`);
      if (!isObj(v)) throw new Error(`asset ${this.who}: the value of property ${name} is not an object`);
      if (this.#listed.has(name)) tenants.push({ place: P + name, who: name, value: v });
      else unlisted[name] = v;
    }
    if (value.geometry !== null) {
      if (!T.geometry || value.geometryType === undefined) throw new Error(`asset ${this.who}: geometry needs a type that carries it and a geometry type`);
      tenants.push({ place: F + GEOMETRY_FILE, who: value.geometryType, value: value.geometry });
    }
    if (value.content !== null && T.content === null) throw new Error(`asset ${this.who}: this type does not carry content`);
    // 拒读的 property：原样放回去（号在它的值里，不另给）
    const verbatim = value.notRead.map((p): Lease => ({ place: P + p.name, who: p.name, raw: p.value }));
    return { fields: { _etag: value.etag, _timestamp: value.timestamp, unlisted: { order: value.properties.map(([n]) => n), values: unlisted } satisfies Unlisted, content: value.content }, tenants, verbatim, needs: this.version };
  }
}

// ───────────── 三维内核 ─────────────

/** 内核里的一样东西。 */
export interface KernelAsset extends AssetValue { readonly type: string; readonly guid: string }
/** 整样拒读的一样东西：类型的名字（可以是这个程序不认识的）、GUID、它那个文件夹里的文件（原样）、为什么没读。 */
export interface NotReadAsset { readonly type: string; readonly guid: string; readonly files: Files; readonly why: NotReadWhy; readonly detail?: string }
export interface KernelValue {
  readonly conventions: Json;
  readonly writtenBy: string;
  readonly assets: readonly KernelAsset[];
  /** 整样拒读的东西：原样交出去（由叫的人放进元婴，占着它的 GUID），存的时候原样递回来。 */
  readonly notRead: readonly NotReadAsset[];
}

const folder = (type: string, guid: string): string => `${type}/${guid}/`;
const cut = (place: string, who: string): string => place.slice(who.length + 1, -1);

export class KernelClient extends Client<Files, KernelValue> {
  readonly who = KERNEL.who;
  readonly version = KERNEL.version;
  override readonly fields = ["written_by", "conventions"];
  override readonly tenants: readonly AnyClient[];
  readonly #isGuid: (s: string) => boolean;
  constructor(format: KernelFormat) {
    super();
    this.#isGuid = format.isGuid;
    const properties = Object.entries(format.properties).map(([name, v]) => member(name, v));
    const geometries = [...Object.entries(format.geometryTypes).filter(([name]) => name !== UNKNOWN_GEOMETRY_TYPE.who).map(([name, v]) => new GeometryTypeClient(name, v)), new GeometryTypeClient(UNKNOWN_GEOMETRY_TYPE.who, null)];
    this.tenants = Object.entries(TYPES).map(([type, T]) => new AssetTypeClient(type, T, properties, geometries, format.geometryTypeProperty));
  }

  #head(raw: Files): Record<string, Json> {
    const bytes = raw.get(KERNEL_HEADER);
    if (bytes === undefined) throw new Unreadable(`no ${KERNEL.place}${KERNEL_HEADER}`);
    return parseObject(bytes, KERNEL_HEADER);
  }
  override numberOf(raw: Files): Version | null { return parseVersion(this.#head(raw).kernel); }
  /** 整样没读的东西（一个 <类型>/<GUID>/ 文件夹）内核自己拿着，交给叫的人放进元婴；别的路径由读这一份的人带着。 */
  override keeps(lease: Lease): boolean { return lease.who !== ""; }

  part(raw: Files, current: TenantNames): Parts {
    const head = this.#head(raw);
    const folders = new Map<string, { who: string; files: Map<string, Uint8Array> }>(), leases: Lease[] = [];
    const split = (path: string): RegExpExecArray | null => { const m = /^([^/]+)\/([^/]+)\/(.+)$/.exec(path); return m && this.#isGuid(m[2]) ? m : null; };
    // asset 类型的名字（文件夹名）照改名和退役的表换成现在的；这一格占哪里跟着现在的名字
    const now = current([...raw.keys()].flatMap((path) => { const m = split(path); return m ? [m[1]] : []; }));
    for (const path of [...raw.keys()].sort(byStr)) {
      if (path === KERNEL_HEADER) continue;
      const m = split(path);
      if (!m) { leases.push({ place: path, who: "", raw: raw.get(path)! }); continue; }   // 不是 <类型>/<GUID>/…：带着
      const type = now(m[1]), place = folder(type, m[2]);
      let e = folders.get(place);
      if (!e) folders.set(place, (e = { who: type, files: new Map() }));
      e.files.set(m[3], raw.get(path)!);
    }
    for (const [place, e] of folders) leases.push({ place, who: e.who, raw: e.files });
    const fields: Record<string, Json> = {};
    for (const [k, v] of Object.entries(head)) if (k !== "kernel") fields[k] = v;
    return { fields, leases };
  }

  join(pieces: Parts, needs: Version | null): Files {
    const out = new Map<string, Uint8Array>();
    const put = (path: string, bytes: Uint8Array): void => {
      if (out.has(path) || path === KERNEL_HEADER) throw new Error(`kernel: two things want the path ${JSON.stringify(path)}`);
      out.set(path, bytes);
    };
    for (const l of pieces.leases) {
      if (l.who === "") { put(l.place, l.raw as Uint8Array); continue; }
      for (const [name, bytes] of l.raw as Files) put(l.place + name, bytes);
    }
    out.set(KERNEL_HEADER, utf8.encode(formatObject([["kernel", formatVersion(needs!)], ...Object.entries(pieces.fields as Record<string, Json>)])));
    return out;
  }

  read(pieces: ReadParts): KernelValue {
    const f = pieces.fields;
    if (typeof f.written_by !== "string") throw new Unreadable(`${KERNEL_HEADER}: written_by is missing or not a string`);
    if (!isObj(f.conventions)) throw new Unreadable(`${KERNEL_HEADER}: conventions is missing or not an object`);
    const assets: KernelAsset[] = [];
    for (const [place, t] of pieces.tenants) assets.push({ ...(t.value as AssetValue), type: t.who, guid: cut(place, t.who) });
    const notRead = pieces.kept.map((k: KeptLease): NotReadAsset => ({ type: k.who, guid: cut(k.place, k.who), files: k.raw as Files, why: k.why, ...(k.detail !== undefined ? { detail: k.detail } : {}) }));
    return { conventions: f.conventions, writtenBy: f.written_by, assets, notRead };
  }

  write(value: KernelValue): Written {
    return {
      fields: { written_by: value.writtenBy, conventions: value.conventions },
      tenants: value.assets.map((a) => ({ place: folder(a.type, a.guid), who: a.type, value: a })),
      verbatim: value.notRead.map((a): Lease => ({ place: folder(a.type, a.guid), who: a.type, raw: a.files })),
      needs: this.version,
    };
  }
}
