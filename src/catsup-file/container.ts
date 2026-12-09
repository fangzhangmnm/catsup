// src/catsup-file/container.ts —— zip 容器：最外面的客户，不认识 app（文件协议大局图第一组；上岸表第 165、171 件）。
// created 2026-12-03 by Claude Fable 5.2。edited 2026-12-04（上岸表第 171 件；user 12-04：号归客户自己管，房东只做两件事）。
// 包（路径 → 字节）里容器自己的只有一个文件 manifest.json：
//   { "container": "2.0.0", "tenants": [ { "place": "workpiece/", "who": "catsup-kernel" }, … ] }
//   container = 容器自己的号（这份内容最低需要的号）：容器自己读、自己写。
//   tenants = 这块地方给了谁，每个客户一行：占哪里（一个目录，以 "/" 结尾）· 是谁。不写租客的号：号是租客自己的事。
//   容器对每个租客只做两件事：记下这块地方给了谁；把那个目录下的文件原样交给它。里面是什么不看。
//   没人认领的路径（不在任何一行的目录下面）、清单里不认识的键：原样带着，原样写回。
// 缩略图（上岸表第 140 件，2026-12-09 Claude Opus 5.5；键名 12-03 起留着）：容器自己的一个字段，不是租客。
//   清单里 "thumbnail": "thumbnail.jpg" = 包的根上那个文件就是缩略图；没有这个键 = 没有缩略图。值（Thumbnail）= 图的种类 + 字节，容器不看图里面。
//   图是派生的（每次存的时候现拍一张），所以读的时候宽：键的值不是根上一个 .jpg / .png、或者指的文件不在 = 这份没有缩略图（不挡打开），
//   那个文件（在的话）照没人认领的路径带着；存的时候这一格照这一次交的写（没交 = 不写这个键）。
//   包里的先后：manifest.json 第一个、别的照路径、缩略图最后一个（照画画软件的 .ora：zip 的目录在文件尾巴上，图库只拉尾巴的一小段就拿得到目录和缩略图，不下载整份）。
// 加密不在这里（user 2026-12-04）：整份文件的加密在这个文件外面，由家族的加密库再包一层，文件库和容器不知道；单个 blob 的加密归它的主人。
// 转租给谁由装的人递进来（三维内核、工作台、注册的目录……）；容器不认识其中任何一个。
// 没有清单、清单解不开 = 号都读不出来；号对得上、清单的样子不对（一行缺一栏、两行的目录一个套着一个）= 坏了：容器是最外面的，两种都是整份不开。
import { Client, Unreadable, formatVersion, parseVersion, type AnyClient, type Lease, type Parts, type ReadParts, type TenantNames, type Version, type Written } from "../backward-compatibility/index.ts";
import { formatObject } from "./format.ts";
import type { Json } from "./shapes.ts";
import { CONTAINER, badPlaces } from "./types.ts";

/** 包里的文件：路径 → 字节。客户拿到的是自己那个目录下面的（路径相对那个目录）。 */
export type Files = ReadonlyMap<string, Uint8Array>;
/** 容器转租出去的一个客户：占哪个目录（以 "/" 结尾）、是谁。它的 Raw = 那个目录下面的文件（Files）。 */
export interface ContainerTenant { readonly place: string; readonly client: AnyClient }

export const MANIFEST = "manifest.json";
const utf8 = new TextEncoder();
const isObj = (v: unknown): v is Record<string, Json> => v !== null && typeof v === "object" && !Array.isArray(v);
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function parseManifest(raw: Files): Record<string, Json> {
  const bytes = raw.get(MANIFEST);
  if (bytes === undefined) throw new Unreadable(`no ${MANIFEST}`);
  let v: unknown;
  try { v = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { throw new Unreadable(`${MANIFEST} is not UTF-8 JSON`); }
  if (!isObj(v)) throw new Unreadable(`${MANIFEST} is not a JSON object`);
  return v;
}
/** 清单里有没有以前那个整数的契约号（只用来把「为什么不开」说清楚）。 */
export function oldContractOf(raw: Files): number | null {
  try { const c = parseManifest(raw).contract; return typeof c === "number" ? c : null; } catch { return null; }
}

/** 只读包里的缩略图（图库的卡片用；上岸表第 140 件后一半，2026-12-09 Claude Opus 5.5）：读清单、取清单写的那一个文件，别的不解开。
 *  清单读不出来、没写缩略图、写的不是根上一张 .jpg / .png、那个文件不在 = null（和打开时宽的读法一样；缩略图是派生的，不说为什么）。 */
export async function readThumbnail(source: { paths(): Iterable<string>; read(path: string): Promise<Uint8Array> }): Promise<Thumbnail | null> {
  const paths = new Set(source.paths());
  if (!paths.has(MANIFEST)) return null;
  let m: Record<string, Json>;
  try { m = parseManifest(new Map([[MANIFEST, await source.read(MANIFEST)]])); } catch { return null; }
  const type = thumbnailTypeOf(m.thumbnail);
  if (type === null || !paths.has(m.thumbnail as string)) return null;
  return { type, bytes: await source.read(m.thumbnail as string) };
}
/** 包里的缩略图：图的种类 + 字节。 */
export interface Thumbnail { readonly type: ThumbnailType; readonly bytes: Uint8Array }
export type ThumbnailType = "image/jpeg" | "image/png";
const THUMBNAIL_FILE: Readonly<Record<ThumbnailType, string>> = { "image/jpeg": "thumbnail.jpg", "image/png": "thumbnail.png" };
/** 清单里写的缩略图的文件名 → 种类。不是根上一个 .jpg / .jpeg / .png = null。 */
function thumbnailTypeOf(name: unknown): ThumbnailType | null {
  if (typeof name !== "string" || name === "" || name.includes("/") || name.includes("\\") || name === MANIFEST) return null;
  const n = name.toLowerCase();
  return n.endsWith(".png") ? "image/png" : n.endsWith(".jpg") || n.endsWith(".jpeg") ? "image/jpeg" : null;
}
function checkThumbnail(t: unknown): Thumbnail | null {
  if (t === null) return null;
  const o = t as Partial<Thumbnail> | undefined;
  if (!o || typeof o !== "object" || !Object.hasOwn(THUMBNAIL_FILE, o.type as string) || !(o.bytes instanceof Uint8Array)) throw new Error("container: thumbnail is null or { type: \"image/jpeg\" | \"image/png\", bytes: Uint8Array }");
  return { type: o.type as ThumbnailType, bytes: o.bytes };
}

/** 读出来 / 要写的：每个租客（是谁 → 它的值）、缩略图（没有 = null）。 */
export interface ContainerValue { readonly tenants: ReadonlyMap<string, unknown>; readonly thumbnail: Thumbnail | null }

export class ContainerClient extends Client<Files, ContainerValue> {
  readonly who = CONTAINER.who;
  readonly version = CONTAINER.version;
  override readonly fields = ["thumbnail"];
  override readonly tenants: readonly AnyClient[];
  override readonly cannotDoWithout: readonly string[];
  readonly #places: ReadonlyMap<string, string>;

  /** essential = 离不了谁（是谁的名字）：它拒读、它坏了、文件里没有它 = 整份不开。 */
  constructor(tenants: readonly ContainerTenant[], essential: readonly string[]) {
    super();
    const why = badPlaces(tenants.map((t) => t.place));
    if (why !== null) throw new Error(`container: tenant place ${why}`);
    const whos = tenants.map((t) => t.client.who);
    if (new Set(whos).size !== whos.length) throw new Error("container: two tenants with the same name");
    for (const e of essential) if (!whos.includes(e)) throw new Error(`container: ${e} is essential but not a tenant`);
    this.tenants = tenants.map((t) => t.client);
    this.cannotDoWithout = essential.slice();
    this.#places = new Map(tenants.map((t) => [t.client.who, t.place]));
  }

  override numberOf(raw: Files): Version | null { return parseVersion(parseManifest(raw).container); }

  part(raw: Files, current: TenantNames): Parts {
    const m = parseManifest(raw), rows = m.tenants;
    if (!Array.isArray(rows)) throw new Unreadable(`${MANIFEST}: tenants is not a list`);
    const listed: { place: string; who: string }[] = [];
    for (const [n, r] of rows.entries()) {
      if (!isObj(r) || Object.keys(r).some((k) => k !== "place" && k !== "who") || typeof r.place !== "string" || typeof r.who !== "string" || !r.who) throw new Unreadable(`${MANIFEST}: tenants[${n}] is not { place, who }`);
      listed.push({ place: r.place, who: r.who });
    }
    const now = current(listed.map((r) => r.who));   // 租客的名字照改名和退役的表换成现在的；占哪里是清单里写的，不动
    const leases: (Lease & { raw: Map<string, Uint8Array> | Uint8Array })[] = listed.map((r) => ({ place: r.place, who: now(r.who), raw: new Map<string, Uint8Array>() }));
    const why = badPlaces(leases.map((l) => l.place));
    if (why !== null) throw new Unreadable(`${MANIFEST}: tenants: ${why}`);
    if (new Set(leases.map((l) => l.who)).size !== leases.length) throw new Unreadable(`${MANIFEST}: tenants: a name is listed twice`);
    const claimed = leases.slice();
    // 缩略图：清单里写的是根上的一个图、文件也在 = 容器的；不然 = 没有（那个文件照没人认领的路径带着）
    const tt = thumbnailTypeOf(m.thumbnail), tb = tt !== null ? raw.get(m.thumbnail as string) : undefined;
    const thumbnail: Thumbnail | null = tt !== null && tb !== undefined ? { type: tt, bytes: tb } : null;
    for (const path of [...raw.keys()].sort(byStr)) {
      if (path === MANIFEST || (thumbnail !== null && path === m.thumbnail)) continue;
      const l = claimed.find((x) => path.startsWith(x.place));
      if (l) (l.raw as Map<string, Uint8Array>).set(path.slice(l.place.length), raw.get(path)!);
      else leases.push({ place: path, who: "", raw: raw.get(path)! });   // 没人认领的路径
    }
    const fields: Record<string, Json> = {};
    for (const [k, v] of Object.entries(m)) if (k !== "container" && k !== "tenants" && k !== "thumbnail") fields[k] = v;
    return { fields: { ...fields, thumbnail }, leases };
  }

  join(pieces: Parts, needs: Version | null): Files {
    const out = new Map<string, Uint8Array>(), rows: Json[] = [];
    const put = (path: string, bytes: Uint8Array): void => {
      if (out.has(path) || path === MANIFEST) throw new Error(`container: two things want the path ${JSON.stringify(path)}`);
      out.set(path, bytes);
    };
    const { thumbnail, ...others } = pieces.fields as Record<string, unknown>;
    const t = checkThumbnail(thumbnail ?? null), tName = t === null ? null : THUMBNAIL_FILE[t.type];
    for (const l of [...pieces.leases].sort((a, b) => byStr(a.place, b.place))) {
      if (l.who === "") { put(l.place, l.raw as Uint8Array); continue; }
      rows.push({ place: l.place, who: l.who });
      for (const [rel, bytes] of l.raw as Files) put(l.place + rel, bytes);
    }
    if (t !== null && tName !== null) put(tName, t.bytes);
    const head: [string, Json][] = [["container", formatVersion(needs!)], ...(tName !== null ? [["thumbnail", tName] as [string, Json]] : []), ...Object.entries(others as Record<string, Json>), ["tenants", rows]];
    // 先后：清单、别的照路径、缩略图最后（文件头注释）
    const rest = [...out].filter(([p]) => p !== tName).sort((a, b) => byStr(a[0], b[0]));
    return new Map<string, Uint8Array>([[MANIFEST, utf8.encode(formatObject(head))], ...rest, ...(t !== null && tName !== null ? [[tName, t.bytes] as [string, Uint8Array]] : [])]);
  }

  read(pieces: ReadParts): ContainerValue {
    const out = new Map<string, unknown>();
    for (const t of pieces.tenants.values()) out.set(t.who, t.value);
    for (const e of this.cannotDoWithout) if (!out.has(e)) throw new Unreadable(`${MANIFEST}: no tenant ${e}`);
    return { tenants: out, thumbnail: (pieces.fields.thumbnail as Thumbnail | null | undefined) ?? null };
  }

  write(value: ContainerValue): Written {
    const thumbnail = checkThumbnail(value.thumbnail);
    const tenants = [...value.tenants].map(([who, v]) => {
      const place = this.#places.get(who);
      if (place === undefined) throw new Error(`container: ${who} is not a tenant`);
      return { place, who, value: v };
    });
    return { fields: { thumbnail }, tenants, needs: this.version };
  }
}

/** 一个目录原样交给它的主人的客户（注册的目录）：值 = 那个目录下面的文件。没有号的概念：格式和号由它的主人自己管，
 *  文件库不看里面、不编号；读不读得了由主人拿到文件之后自己说。 */
export class DirectoryClient extends Client<Files, Files> {
  readonly who: string;
  readonly version = null;
  override readonly fields = ["files"];
  constructor(who: string) { super(); this.who = who; }
  part(raw: Files): Parts { return { fields: { files: raw }, leases: [] }; }
  join(pieces: Parts): Files { return pieces.fields.files as Files; }
  read(pieces: ReadParts): Files { return pieces.fields.files as Files; }
  write(value: Files): Written {
    if (!(value instanceof Map)) throw new Error(`${this.who}: its files are a Map from path to bytes`);
    for (const [path, bytes] of value) if (typeof path !== "string" || !path || path.endsWith("/") || !(bytes instanceof Uint8Array)) throw new Error(`${this.who}: ${JSON.stringify(path)} is not a file path with bytes`);
    return { fields: { files: value }, tenants: [], needs: null };
  }
}
