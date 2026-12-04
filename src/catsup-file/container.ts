// src/catsup-file/container.ts —— zip 容器：最外面的客户，不认识 app（文件协议大局图第一组；上岸表第 165 件）。
// created 2026-12-03 by Claude Fable 5.2。
// 包（路径 → 字节）里容器自己的只有一个文件 manifest.json：
//   { "container": "2.0.0", "tenants": [ { "place": "workpiece/", "who": "catsup-kernel", "version": "21.0.0" }, … ] }
//   container = 容器这份内容最低需要的号（最外面的客户没有房东，这个号由叫的人取、叫的人写：numberOf / stamp）。
//   tenants = 转租出去的每个客户一行：占哪里（一个目录，以 "/" 结尾）· 是谁 · 号。容器把那个目录下的文件原样交给它，里面是什么不看。
//   没人认领的路径（不在任何一行的目录下面）、清单里不认识的键：原样带着，原样写回。
// 留好的一个位置（上岸表第 140 件接）：清单里的键 thumbnail（缩略图）。别的东西不许用这个名字。
// 加密不在这里（user 2026-12-04）：整份文件的加密在这个文件外面，由家族的加密库再包一层，文件库和容器不知道；单个 blob 的加密归它的主人。
// 转租给谁由装的人递进来（三维内核、工作台、注册的目录……）；容器不认识其中任何一个。
// 清单的样子不对（不是 JSON、一行缺一栏、号读不成三个数、两行的目录一个套着一个）= Unreadable = 整份不开。
import { Client, Unreadable, formatVersion, parseVersion, type AnyClient, type Lease, type Parts, type ReadParts, type Version, type Written } from "../backward-compatibility/index.ts";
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
/** 文件里写着的容器的号。没有清单、读不成三个数（以前的整数契约号也是）= null。 */
export function numberOf(raw: Files): Version | null {
  try { return parseVersion(parseManifest(raw).container); } catch { return null; }
}
/** 清单里有没有以前那个整数的契约号（只用来把「为什么不开」说清楚）。 */
export function oldContractOf(raw: Files): number | null {
  try { const c = parseManifest(raw).contract; return typeof c === "number" ? c : null; } catch { return null; }
}
/** 把容器这份内容最低需要的号写进清单（join 出来的那一份上）。 */
export function stamp(raw: Files, needs: Version): Map<string, Uint8Array> {
  const out = new Map(raw), m = parseManifest(raw);
  out.set(MANIFEST, utf8.encode(formatObject([["container", formatVersion(needs)], ...Object.entries(m).filter(([k]) => k !== "container")])));
  return out;
}

/** 读出来 / 要写的：是谁 → 这个客户的值。 */
export type ContainerValue = ReadonlyMap<string, unknown>;

export class ContainerClient extends Client<Files, ContainerValue> {
  readonly who = CONTAINER.who;
  readonly version = CONTAINER.version;
  override readonly tenants: readonly AnyClient[];
  override readonly cannotDoWithout: readonly string[];
  readonly #places: ReadonlyMap<string, string>;

  /** essential = 离不了谁（是谁的名字）：它封着、文件里没有它 = 整份不开。 */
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

  part(raw: Files): Parts {
    const m = parseManifest(raw), rows = m.tenants;
    if (!Array.isArray(rows)) throw new Unreadable(`${MANIFEST}: tenants is not a list`);
    const leases: Lease[] = [];
    for (const [n, r] of rows.entries()) {
      if (!isObj(r) || Object.keys(r).some((k) => k !== "place" && k !== "who" && k !== "version")) throw new Unreadable(`${MANIFEST}: tenants[${n}] is not { place, who, version }`);
      const v = parseVersion(r.version);
      if (typeof r.place !== "string" || typeof r.who !== "string" || !r.who || v === null) throw new Unreadable(`${MANIFEST}: tenants[${n}] is not { place, who, version }`);
      leases.push({ place: r.place, who: r.who, version: v, raw: new Map<string, Uint8Array>() });
    }
    const why = badPlaces(leases.map((l) => l.place));
    if (why !== null) throw new Unreadable(`${MANIFEST}: tenants: ${why}`);
    if (new Set(leases.map((l) => l.who)).size !== leases.length) throw new Unreadable(`${MANIFEST}: tenants: a name is listed twice`);
    for (const path of [...raw.keys()].sort(byStr)) {
      if (path === MANIFEST) continue;
      const l = leases.find((x) => path.startsWith(x.place));
      if (l) (l.raw as Map<string, Uint8Array>).set(path.slice(l.place.length), raw.get(path)!);
      else leases.push({ place: path, who: "", version: null, raw: raw.get(path)! });   // 没人认领的路径
    }
    const fields: Record<string, Json> = {};
    for (const [k, v] of Object.entries(m)) if (k !== "container" && k !== "tenants") fields[k] = v;
    return { fields, leases };
  }

  join(pieces: Parts): Files {
    const out = new Map<string, Uint8Array>(), rows: Json[] = [];
    const put = (path: string, bytes: Uint8Array): void => {
      if (out.has(path) || path === MANIFEST) throw new Error(`container: two things want the path ${JSON.stringify(path)}`);
      out.set(path, bytes);
    };
    for (const l of [...pieces.leases].sort((a, b) => byStr(a.place, b.place))) {
      if (l.who === "" || l.version === null) { put(l.place, l.raw as Uint8Array); continue; }
      rows.push({ place: l.place, who: l.who, version: formatVersion(l.version) });
      for (const [rel, bytes] of l.raw as Files) put(l.place + rel, bytes);
    }
    out.set(MANIFEST, utf8.encode(formatObject([...Object.entries(pieces.fields as Record<string, Json>), ["tenants", rows]])));
    return out;
  }

  read(pieces: ReadParts): ContainerValue {
    const out = new Map<string, unknown>();
    for (const t of pieces.tenants.values()) out.set(t.who, t.value);
    for (const e of this.cannotDoWithout) if (!out.has(e)) throw new Unreadable(`${MANIFEST}: no tenant ${e}`);
    return out;
  }

  write(value: ContainerValue): Written {
    const tenants = [...value].map(([who, v]) => {
      const place = this.#places.get(who);
      if (place === undefined) throw new Error(`container: ${who} is not a tenant`);
      return { place, who, value: v };
    });
    return { fields: {}, tenants, needs: this.version };
  }
}

/** 一个目录原样交给它的主人的客户（注册的目录）：值 = 那个目录下面的文件，里面是什么文件库不看；是谁、号由注册的人交。 */
export class DirectoryClient extends Client<Files, Files> {
  readonly who: string;
  readonly version: Version;
  override readonly fields = ["files"];
  constructor(who: string, version: Version) { super(); this.who = who; this.version = version; }
  part(raw: Files): Parts { return { fields: { files: raw }, leases: [] }; }
  join(pieces: Parts): Files { return pieces.fields.files as Files; }
  read(pieces: ReadParts): Files { return pieces.fields.files as Files; }
  write(value: Files): Written {
    if (!(value instanceof Map)) throw new Error(`${this.who}: its files are a Map from path to bytes`);
    for (const [path, bytes] of value) if (typeof path !== "string" || !path || path.endsWith("/") || !(bytes instanceof Uint8Array)) throw new Error(`${this.who}: ${JSON.stringify(path)} is not a file path with bytes`);
    return { fields: { files: value }, tenants: [], needs: this.version };
  }
}
