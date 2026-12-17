// src/catsup-file/read.ts —— 读一个包：每个文件读一遍，照客户的声明读进来，交回读好的内容、拒读的东西、带着的东西、坏了的、要对人说的事。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段，原来叫 door.ts：进门检查和打开）。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 116 件）：只剩「读」。照读好的内容建文档、问规矩、人选丢掉哪些，由 app 壳的 src/systems/document-lifecycle/document-file.ts 做。这里不 import 元婴。
// rewritten 2026-12-03 / 12-04 by Claude Fable 5.2（上岸表第 165、171 件）：包是文件协议大局图的样子（zip 容器 → 三维内核 → asset 类型；
//   容器 → 叫的人递进来的别的客户）。号对不对得上、读不读、带不带着，全部由 src/backward-compatibility 的 open 办；这里没有任何版本的判断。
//   · 整份不开：容器、内核的号对不上、读不出来、坏了。以前的整数契约号 = 清单里没有读得成三个数的容器的号 = 不开，不转换。
//   · 版本不对拒读的、不认识的：原样带着。作品里整样拒读的东西、拒读的 property 交出去（notReadAssets、ReadAsset.notRead），由叫的人放进元婴；
//     别的由读这一份的人带着（carried），存的时候原样递回来。
//   · 坏了的（号对得上、内容读不懂）：不带着，交一张单子（damaged），怎么办由叫的人定。
//   · 一个 GUID 不止一个文件夹 = 不开（blocking）。
//   · 有要转的旧 major（edited 2026-12-17 by Claude Opus 5.5，列的默认值工单第 2 刀）：叫的人没说人同意了 = 什么都没读，交回单子（needsConsent），
//     叫的人问过人再来一次（consented）。blocking 里同时有一条，所以不看单子的人照旧开不了。
// 读只读一遍：每个文件至多读一次。读盘本身失败（read rejected）= readPackage rejected。
import { formatVersion, listCarried, open, type Carried, type CarriedEntry, type Conversion, type Notice, type NotReadWhy, type Version } from "../backward-compatibility/index.ts";
import { ContainerClient, oldContractOf, type ContainerTenant, type ContainerValue, type Files, type Thumbnail } from "./container.ts";
import { KernelClient, type KernelValue } from "./kernel.ts";
import type { Json, Manifest, ReadAsset } from "./shapes.ts";
import { KERNEL, folderOf } from "./types.ts";
import type { FileSource } from "./files.ts";

export interface Problem { readonly at: string; readonly reason: string }

/** 包的样子，读和写用同一份；都由叫的人递进来（文件库不认识 property 的名字、不 import 元婴）：
 *  什么样的名字算 GUID；每个有定义的 property、每种登记过的几何类型现在的号；容器除了三维内核之外还转租给谁。 */
export interface PackageFormat {
  isGuid(s: string): boolean;
  /** property 名 → 它的定义现在的号。不在里面的 property = 没有定义的：没有号，值原样交出去。 */
  readonly properties: Readonly<Record<string, Version>>;
  /** 几何类型 → 现在的号。 */
  readonly geometryTypes: Readonly<Record<string, Version>>;
  /** 说「这样东西的几何是哪一种」的那个 property：名字（得是有定义的），和从它的值里读出几何类型的名字的读法。
   *  几何的号住在这个 property 的值里。不给 = 没有哪份几何跟着登记过的几何类型。 */
  readonly geometryTypeProperty?: { readonly name: string; nameIn(value: Json): string | null };
  readonly tenants?: readonly ContainerTenant[];
}
/** 照包的样子搭出最外面的客户。 */
export function containerOf(format: PackageFormat): ContainerClient {
  if (!format || typeof format.isGuid !== "function" || !format.properties || !format.geometryTypes) throw new Error("catsup-file: format is { isGuid(s), properties, geometryTypes, geometryTypeProperty?, tenants? }");
  return new ContainerClient([{ place: KERNEL.place, client: new KernelClient(format) }, ...(format.tenants ?? [])], [KERNEL.who]);
}

/** 整样拒读的一样东西（号这个程序不认识、号读不出来、类型不认识）：它的文件夹、GUID、类型的名字、文件夹里的文件（原样）、为什么。 */
export interface NotReadAsset { readonly folder: string; readonly guid: string; readonly type: string; readonly files: Files; readonly why: NotReadWhy; readonly detail?: string }

/** 读一个包的结果。 */
export interface PackageRead {
  /** 整份不开：起头的那一格（是谁、在哪、为什么）。开了 = null。 */
  readonly cannotOpen: (Notice & { /** 清单里是以前那个整数的契约号 = 那个数。 */ readonly oldContract: number | null }) | null;
  /** 有要转的旧 major、还没有人同意：要转的每一处。不是空的 = 这一次什么都没读，别的各栏都是空的。 */
  readonly needsConsent: readonly Conversion[];
  /** 人同意了、这一次做了的转换（只在内存里做，包不动）。 */
  readonly converted: readonly Conversion[];
  /** 不开的（文件本身的）。at 是包里的路径。整份不开、等人同意时也有一条（英文的原因）。 */
  readonly blocking: readonly Problem[];
  /** 内核的头读出来的；整份不开 = null。 */
  readonly manifest: Manifest | null;
  /** 读得懂的东西（GUID 不重的）。放不放得进文档、过不过规矩，这里不知道。 */
  readonly assets: readonly ReadAsset[];
  /** 整样拒读的东西（GUID 不重的）：由叫的人放进文档（它占着它的 GUID），存的时候原样递回来。 */
  readonly notReadAssets: readonly NotReadAsset[];
  /** 坏了的（号对得上、内容读不懂）：at 是包里的路径（一个文件夹以 "/" 结尾，或者一个文件），reason 是哪里读不懂。没读、没带着。 */
  readonly damaged: readonly Problem[];
  /** 容器转租出去的别的客户读出来的值：是谁 → 值（文件里没有、没读的不在里面）。里面是什么文件库不看。 */
  readonly tenants: ReadonlyMap<string, unknown>;
  /** 包里的缩略图（上岸表第 140 件）；没有、整份不开 = null。是派生的：打开的人不用它，存的时候现拍一张。 */
  readonly thumbnail: Thumbnail | null;
  /** 带着的东西（由读这一份的人拿着的那些）：存的时候原样递回来。 */
  readonly carried: Carried;
  /** 带着的东西的单子（是什么、多大）。 */
  readonly carriedList: readonly CarriedEntry[];
  /** 要对人说一句的事（文件比程序新、有拒读的）。 */
  readonly notices: readonly Notice[];
}

const reasonOf = (n: Notice): string => `${n.who}${n.where.length ? ` at ${n.where.join("")}` : ""}: ${n.kind}${n.detail !== undefined ? ` (${n.detail})` : ""}`;
const NOTHING: Carried = { fields: [], leases: [], tenants: new Map() };
/** 什么都没读。 */
const UNREAD: Omit<PackageRead, "blocking"> = { cannotOpen: null, needsConsent: [], converted: [], manifest: null, assets: [], notReadAssets: [], damaged: [], tenants: new Map(), thumbnail: null, carried: NOTHING, carriedList: [], notices: [] };

/** consented = 人同意了做「读旧 major」的转换。不给 = 没问过：有要转的就交回单子（needsConsent），不读。 */
export async function readPackage(source: FileSource, format: PackageFormat, o: { readonly consented?: boolean } = {}): Promise<PackageRead> {
  if (!source || typeof source.paths !== "function" || typeof source.read !== "function") throw new Error("readPackage: source is a FileSource { paths(), read() }");
  const container = containerOf(format);
  const raw = new Map<string, Uint8Array>();
  for (const p of [...new Set(source.paths())].sort()) raw.set(p, await source.read(p));
  const r = open(container, { raw }, { conversions: o.consented ? "allowed" : "ask" });
  if (r.kind === "needs-consent") return { ...UNREAD, needsConsent: r.conversions, blocking: r.conversions.map((c) => ({ at: c.where.join("") || "manifest.json", reason: `${c.who}: needs a conversion from ${formatVersion(c.from)} to ${formatVersion(c.to)}, and nobody has agreed to it` })) };
  if (r.kind === "cannot-open") {
    return { ...UNREAD, cannotOpen: { ...r.cause, oldContract: oldContractOf(raw) }, blocking: [{ at: r.cause.where.join("") || "manifest.json", reason: reasonOf(r.cause) }], notices: [r.cause] };
  }
  const value = r.value as ContainerValue, kernel = value.tenants.get(KERNEL.who) as KernelValue;
  const blocking: Problem[] = [], byGuid = new Map<string, string[]>();
  for (const a of [...kernel.assets, ...kernel.notRead]) { const l = byGuid.get(a.guid) ?? []; l.push(folderOf(a.type, a.guid)); byGuid.set(a.guid, l); }
  for (const [g, fs] of byGuid) if (fs.length > 1) blocking.push({ at: KERNEL.place, reason: `GUID ${g} has more than one folder: ${fs.join(", ")}` });
  const once = (guid: string): boolean => byGuid.get(guid)!.length === 1;
  const assets: ReadAsset[] = [];
  for (const a of kernel.assets) {
    if (!once(a.guid)) continue;
    const g = a.geometry !== null && "parsed" in a.geometry ? a.geometry.parsed : null;
    const doc: Record<string, unknown> = { _type: a.type, _etag: a.etag, _timestamp: a.timestamp };
    for (const [k, v] of a.properties) Object.defineProperty(doc, k, { value: v, enumerable: true, writable: true, configurable: true });
    assets.push({ folder: folderOf(a.type, a.guid), guid: a.guid, type: a.type, doc: doc as ReadAsset["doc"], domains: g?.domains ?? new Map(), notes: g?.notes ?? null, content: a.content, notRead: a.notRead });
  }
  const notReadAssets = kernel.notRead.filter((a) => once(a.guid)).map((a): NotReadAsset => ({ folder: folderOf(a.type, a.guid), guid: a.guid, type: a.type, files: a.files, why: a.why, ...(a.detail !== undefined ? { detail: a.detail } : {}) }));
  const damaged = r.damaged.map((d): Problem => ({ at: d.where.join(""), reason: d.detail }));
  const tenants = new Map(value.tenants);
  tenants.delete(KERNEL.who);
  return { cannotOpen: null, needsConsent: [], converted: r.converted, blocking, manifest: { conventions: kernel.conventions, writtenBy: kernel.writtenBy }, assets, notReadAssets, damaged, tenants, thumbnail: value.thumbnail, carried: r.carried, carriedList: listCarried(r.carried), notices: r.notices };
}
