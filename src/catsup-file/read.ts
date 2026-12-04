// src/catsup-file/read.ts —— 读一个包：每个文件读一遍，照客户的声明读进来，交回读好的内容、带着的东西、要对人说的事。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段，原来叫 door.ts：进门检查和打开）。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 116 件）：只剩「读」。照读好的内容建文档、问规矩、人选丢掉哪些，由 app 壳的 src/app/document-file.ts 做。这里不 import 元婴。
// rewritten 2026-12-03 by Claude Fable 5.2（上岸表第 165 件）：包换成文件协议大局图的样子（zip 容器 2.0.0 → 三维内核 21.0.0 → asset 类型 → property / 几何类型；
//   容器 → 叫的人递进来的别的客户）。号对不对得上、读不读、带不带着，全部由 src/backward-compatibility 的 open 办；这里没有任何版本的判断。
//   · 整份不开：容器、内核封着（号对不上、读不懂）。以前的整数契约号 = 清单里没有读得成三个数的容器的号 = 不开，不转换。
//   · 别的读不懂的、不认识的一律带着（carried），存的时候原样写回；不再有「丢掉就能开的」「没读的、不写回的」。
//   · 一个 GUID 不止一个文件夹 = 不开（blocking）。
// 读只读一遍：每个文件至多读一次。读盘本身失败（read rejected）= readPackage rejected。
import { listCarried, open, type Carried, type CarriedEntry, type Notice, type Version } from "../backward-compatibility/index.ts";
import { ContainerClient, numberOf, oldContractOf, type ContainerTenant } from "./container.ts";
import { KernelClient, type KernelValue } from "./kernel.ts";
import type { Manifest, ReadAsset } from "./shapes.ts";
import { KERNEL, folderOf } from "./types.ts";
import type { FileSource } from "./files.ts";

export interface Problem { readonly at: string; readonly reason: string }

/** 包的样子，读和写用同一份；都由叫的人递进来（文件库不认识 property 的名字、不 import 元婴）：
 *  什么样的名字算 GUID；每种 property、每种登记过的几何类型现在的号；容器除了三维内核之外还转租给谁。 */
export interface PackageFormat {
  isGuid(s: string): boolean;
  /** property 名 → 现在的号。不在里面的 property = 不认识的：值照旧交出去，它在小表里的那一行原样带着。 */
  readonly properties: Readonly<Record<string, Version>>;
  /** 几何类型 → 现在的号。 */
  readonly geometryTypes: Readonly<Record<string, Version>>;
  readonly tenants?: readonly ContainerTenant[];
}
/** 照包的样子搭出最外面的客户。 */
export function containerOf(format: PackageFormat): ContainerClient {
  if (!format || typeof format.isGuid !== "function" || !format.properties || !format.geometryTypes) throw new Error("catsup-file: format is { isGuid(s), properties, geometryTypes, tenants? }");
  return new ContainerClient([{ place: KERNEL.place, client: new KernelClient(format) }, ...(format.tenants ?? [])], [KERNEL.who]);
}

/** 读一个包的结果。 */
export interface PackageRead {
  /** 整份不开：起头的那一格（是谁、在哪、为什么）。开了 = null。 */
  readonly refused: (Notice & { /** 清单里是以前那个整数的契约号 = 那个数。 */ readonly oldContract: number | null }) | null;
  /** 不开的（文件本身的）。at 是包里的路径。整份不开时也有一条（英文的原因）。 */
  readonly blocking: readonly Problem[];
  /** 内核的头读出来的；整份不开 = null。 */
  readonly manifest: Manifest | null;
  /** 读得懂的东西（GUID 不重的）。放不放得进文档、过不过规矩，这里不知道。 */
  readonly assets: readonly ReadAsset[];
  /** 容器转租出去的别的客户读出来的值：是谁 → 值（文件里没有、封着的不在里面）。里面是什么文件库不看。 */
  readonly tenants: ReadonlyMap<string, unknown>;
  /** 带着的东西：存的时候原样递回来。 */
  readonly carried: Carried;
  /** 带着的东西的单子（是什么、多大）。 */
  readonly carriedList: readonly CarriedEntry[];
  /** 要对人说一句的事（文件比程序新、有封着带走的）。 */
  readonly notices: readonly Notice[];
}

const reasonOf = (n: Notice): string => `${n.who}${n.where.length ? ` at ${n.where.join("")}` : ""}: ${n.kind}${n.detail !== undefined ? ` (${n.detail})` : ""}`;
const NOTHING: Carried = { fields: [], leases: [], tenants: new Map() };

export async function readPackage(source: FileSource, format: PackageFormat): Promise<PackageRead> {
  if (!source || typeof source.paths !== "function" || typeof source.read !== "function") throw new Error("readPackage: source is a FileSource { paths(), read() }");
  const container = containerOf(format);
  const raw = new Map<string, Uint8Array>();
  for (const p of [...new Set(source.paths())].sort()) raw.set(p, await source.read(p));
  const r = open(container, { version: numberOf(raw), raw });
  if (r.kind === "needs-consent") throw new Error("readPackage: a conversion from an old major needs consent, and no such conversion is wired");
  if (r.kind === "refused") {
    return { refused: { ...r.cause, oldContract: oldContractOf(raw) }, blocking: [{ at: r.cause.where.join("") || "manifest.json", reason: reasonOf(r.cause) }], manifest: null, assets: [], tenants: new Map(), carried: NOTHING, carriedList: [], notices: [r.cause] };
  }
  const kernel = r.value.get(KERNEL.who) as KernelValue;
  const blocking: Problem[] = [], byGuid = new Map<string, string[]>();
  for (const a of kernel.assets) { const l = byGuid.get(a.guid) ?? []; l.push(folderOf(a.type, a.guid)); byGuid.set(a.guid, l); }
  for (const [g, fs] of byGuid) if (fs.length > 1) blocking.push({ at: KERNEL.place, reason: `GUID ${g} has more than one folder: ${fs.join(", ")}` });
  const assets: ReadAsset[] = [];
  for (const a of kernel.assets) {
    if (byGuid.get(a.guid)!.length > 1) continue;
    const g = a.geometry !== null && "parsed" in a.geometry ? a.geometry.parsed : null;
    const doc: Record<string, unknown> = { _type: a.type, _etag: a.etag, _timestamp: a.timestamp };
    for (const [k, v] of a.properties) Object.defineProperty(doc, k, { value: v, enumerable: true, writable: true, configurable: true });
    assets.push({ folder: folderOf(a.type, a.guid), guid: a.guid, type: a.type, doc: doc as ReadAsset["doc"], domains: g?.domains ?? new Map(), notes: g?.notes ?? null, content: a.content, rows: a.rows });
  }
  const tenants = new Map(r.value);
  tenants.delete(KERNEL.who);
  return { refused: null, blocking, manifest: { conventions: kernel.conventions, writtenBy: kernel.writtenBy }, assets, tenants, carried: r.carried, carriedList: listCarried(r.carried), notices: r.notices };
}
