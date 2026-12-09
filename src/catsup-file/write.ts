// src/catsup-file/write.ts —— 写一个包：照一份单子，交出整个包的文件（路径 → 字节）。
// created 2026-11-30 by Claude Fable 5.2。写法从原来的 file.ts（2026-11-22 Claude Opus 5.5，CatsupFile.freeze）搬来。
// 这里不带状态：改没改过、上次写到哪、钉和回话都不在文件库（改没改过归元婴的检查点 src/document-model/checkpoint；
//   「约定」「谁写的」「打开时丢过东西」「带着的东西」由 app 壳的 src/systems/document-lifecycle/document-file.ts 拿着）。导出也叫这里，叫了不影响任何人的改没改过。
// edited 2026-12-04 by Claude Fable 5.2（上岸表第 171 件）：号由每个客户自己写进自己的内容；整样拒读的东西、拒读的 property 由叫的人原样递回来（AssetSource.notRead…）。
// rewritten 2026-12-03 by Claude Fable 5.2（上岸表第 165 件）：包照文件协议大局图的样子写（容器的清单、内核的头、每样东西的小表），
//   （2026-12-04 夜起没有小表：号住在主 JSON 最上面和每个 property 的值里，见 kernel.ts）
//   经 src/backward-compatibility 的 save：认识的由客户写，带着的原样放回原来的格子。每次写整个包（原来「只写改过的」那一种没有人用，拿掉了）。
//   排的那一下（snapshot，同步）定下来的：每样东西的 property、几何的字节；内容当场叫 toBytes。别的客户的值可以是还没到的，files() 里等。
import { save, type Carried, type Skipped } from "../backward-compatibility/index.ts";
import type { KernelAsset, KernelValue, NotReadAsset } from "./kernel.ts";
import type { AssetSource, Json, Manifest } from "./shapes.ts";
import { CannotWriteError, hasGeometry, writeGeometry } from "./format.ts";
import { containerOf, type PackageFormat } from "./read.ts";
import type { ContainerValue, Thumbnail } from "./container.ts";
import { KERNEL, TYPES, UNKNOWN_GEOMETRY_TYPE, hasType } from "./types.ts";

export interface Snapshot {
  /** 整个包的文件（路径 → 字节；先后 = 写进 zip 的先后，由容器定：清单、别的照路径、缩略图最后）。可以叫好几次，给同一份。有一样内容、一个客户的值交不出来 = rejected。 */
  files(): Promise<ReadonlyMap<string, Uint8Array>>;
  /** files() 交出来之后：让给带着的东西、没写进文件的每一格（拒读的一个字节不动）。之前 = 空的。 */
  skipped(): readonly Skipped[];
}
/** 写的单子。 */
export interface WritePlan {
  /** 要写的东西（GUID；都得在 source 里）= 这个包里的全部东西。 */
  readonly write: readonly string[];
  readonly manifest: Manifest;
  /** 容器转租出去的别的客户的值：是谁 → 值（可以是还没到的）。没给的客户 = 不写（它那一格带着东西的照旧放回去）。 */
  readonly tenants?: Readonly<Record<string, unknown>>;
  /** 带着的东西（读的时候交出来的那一份）。新建的不用给。 */
  readonly carried?: Carried;
  /** 包里的缩略图（上岸表第 140 件；可以是还没到的）。不给、null = 这个包里没有缩略图。 */
  readonly thumbnail?: Thumbnail | null | Promise<Thumbnail | null>;
}
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 照单子排好一份要写的。property、几何当场定；内容当场叫 toBytes（交出来的是这一下的字节）。有一样写不出来 = 抛 CannotWriteError，什么都没排。 */
export function snapshot(source: AssetSource, format: PackageFormat, plan: WritePlan): Snapshot {
  if (!plan || typeof plan !== "object" || !Array.isArray(plan.write)) throw new Error("snapshot: plan is { write, manifest, tenants?, carried? }");
  const m = plan.manifest;
  if (!m || typeof m !== "object" || typeof m.writtenBy !== "string") throw new Error("snapshot: plan.manifest is { conventions, writtenBy }");
  const container = containerOf(format);
  const fixed: { asset: Omit<KernelAsset, "content">; content: { format: string; bytes: Promise<Uint8Array> } | null }[] = [], notRead: NotReadAsset[] = [];
  for (const g of [...new Set(plan.write)].sort(byStr)) {
    // 整样拒读的东西：原样递回去，不看里面
    const whole = source.notReadAsset?.(g);
    if (whole) { notRead.push({ type: whole.type, guid: g, files: whole.files, why: "unknown-tenant" }); continue; }
    const d = source.doc(g);
    if (!d) throw new CannotWriteError(`${g}: it is on the list to write but the source does not have it`);
    if (!hasType(d._type)) throw new CannotWriteError(`${g}: type ${d._type} is not one of ${Object.keys(TYPES).join(", ")}`);
    const T = TYPES[d._type], b = source.content(g), geo = hasGeometry(source, g);
    if (b && T.content === null) throw new CannotWriteError(`${g}: type ${d._type} does not carry content but it has a blob`);
    if (!T.geometry && geo) throw new CannotWriteError(`${g}: type ${d._type} does not carry tables but it has ${source.domains(g).length ? `domains ${source.domains(g).join(", ")}` : "table notes"}`);
    // 几何跟着哪种几何类型：说几何是哪一种的那个 property（叫的人递的）的值里说的是登记过的名字 = 那一种；没有那个 property、没说、说的别的 = unknown-type（不编号）
    const gp = format.geometryTypeProperty, said = geo && gp && Object.prototype.hasOwnProperty.call(d, gp.name) ? gp.nameIn(d[gp.name]) : null;
    const gt = said !== null && Object.prototype.hasOwnProperty.call(format.geometryTypes, said) ? said : UNKNOWN_GEOMETRY_TYPE.who;
    // property 的值定在这一下：照内存里的先后，值拷一份
    const properties: [string, Json][] = [];
    for (const k of Object.keys(d)) if (k !== "_type" && k !== "_etag" && k !== "_timestamp") properties.push([k, JSON.parse(JSON.stringify(d[k])) as Json]);
    let content: { format: string; bytes: Promise<Uint8Array> } | null = null;
    if (b) {
      // 字节当场要（第七刀第 5 节；第 73 条 W4）：排的那一下就叫 toBytes；同步抛的也留到 files() 报
      let p: Promise<Uint8Array>;
      try { p = Promise.resolve(b.toBytes()); } catch (e) { p = Promise.reject(e); }
      p.catch(() => {});
      content = { format: b.format, bytes: p };
    }
    fixed.push({
      asset: { type: d._type, guid: g, etag: d._etag, timestamp: d._timestamp, properties, notRead: (source.notReadProperties?.(g) ?? []).map((p) => ({ ...p, why: "unknown-tenant" as const })), geometry: geo ? { bytes: writeGeometry(source, g) } : null, ...(geo ? { geometryType: gt } : {}) },
      content,
    });
  }
  const others = Object.entries(plan.tenants ?? {}).map(([who, v]): [string, Promise<unknown>] => { const p = Promise.resolve(v); p.catch(() => {}); return [who, p]; });
  if (others.some(([who]) => who === KERNEL.who)) throw new Error(`snapshot: ${KERNEL.who} is written from the source, not from plan.tenants`);
  const thumbnail = Promise.resolve(plan.thumbnail ?? null);
  thumbnail.catch(() => {});
  const conventions = JSON.parse(JSON.stringify(m.conventions)) as Json, writtenBy = m.writtenBy;
  let done: Promise<ReadonlyMap<string, Uint8Array>> | null = null, skipped: readonly Skipped[] = [];
  return Object.freeze({
    files: () => (done ??= (async () => {
      const assets: KernelAsset[] = [];
      for (const f of fixed) assets.push({ ...f.asset, content: f.content ? { format: f.content.format, bytes: await f.content.bytes } : null });
      const value = new Map<string, unknown>([[KERNEL.who, { conventions, writtenBy, assets, notRead } satisfies KernelValue]]);
      for (const [who, p] of others) value.set(who, await p);
      const out = save(container, { tenants: value, thumbnail: await thumbnail } satisfies ContainerValue, plan.carried);
      skipped = out.skipped;
      return out.raw;   // 先后由容器定（清单、别的照路径、缩略图最后）
    })()),
    skipped: () => skipped,
  });
}
