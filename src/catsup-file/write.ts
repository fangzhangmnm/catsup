// src/catsup-file/write.ts —— 写一个包：照一份「写哪些、删哪些」的单子，交出要删的路径和要写的字节（上岸表第 116 件）。
// created 2026-11-30 by Claude Fable 5.2。写法从原来的 file.ts（2026-11-22 Claude Opus 5.5，CatsupFile.freeze）搬来，字节一个不变。
// 这里不带状态：改没改过、上次写到哪、钉和回话都不在文件库（改没改过归元婴的检查点 src/document-model/checkpoint；
//   「约定」「谁写的」「打开时丢过东西」由 app 壳的 src/app/document-file.ts 拿着）。导出也叫这里，叫了不影响任何人的改没改过。
// edited 2026-12-02 by Claude Fable 5.2（上岸表第 133 件，契约 19）：单子上多一栏 workbench（模块名 → JSON），写成 workbench/<模块>.json；里面是什么这里不看。
// edited 2026-12-03 by Claude Fable 5.2（契约 20，注册的目录）：单子上多一栏 registered（目录 → 它下面的文件），原样写进去；里面是什么这里不看。
import type { AssetSource, Json, Manifest } from "./shapes.ts";
import { CannotWriteError, hasGeometry, writeGeometry, writeMain } from "./format.ts";
import { CONTRACT, TYPES, checkRegisteredDirectories, folderOf, hasType } from "./types.ts";

export interface Snapshot {
  /** true = 整份：包里原来的全不要，只留 files() 这些。false = 只有单子上写的那些。 */
  readonly full: boolean;
  /** 先从原来的包里删掉的：以 "/" 结尾的 = 这个文件夹下的全部；别的 = 这一个文件。照字典序，不重。full 时是空的。 */
  readonly remove: readonly string[];
  /** 再写进去的（路径 → 字节）。可以叫好几次，给同一份。有一样内容交不出字节 = rejected。 */
  files(): Promise<ReadonlyMap<string, Uint8Array>>;
}
/** 写的单子。 */
export interface WritePlan {
  readonly full: boolean;
  /** 要写的东西（GUID；都得在 source 里）。 */
  readonly write: readonly string[];
  /** 先删掉的路径（文件夹以 "/" 结尾）。full 时不看。 */
  readonly remove: readonly string[];
  readonly manifest: Manifest;
  /** 工作台的文件：模块名 → JSON，写成 workbench/<模块>.json。不是整份的单子给了这一栏 = 原来的 workbench/ 整个换成这几个。不给 = 不碰。 */
  readonly workbench?: Readonly<Record<string, Json>>;
  /** 注册的目录：目录 → 它下面的全部文件（包里的整条路径 → 字节；可以是还没到的）。给了一个目录 = 包里原来的这个目录整个换成这些。没给的目录 = 不碰（整份的 = 没有）。
   *  有一条路径不在它的目录下面、字节没交出来 = files() rejected。 */
  readonly registered?: Readonly<Record<string, RegisteredFiles | Promise<RegisteredFiles>>>;
}
export type RegisteredFiles = ReadonlyMap<string, Uint8Array>;
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 照单子排好一份要写的。JSON、几何当场定；内容当场叫 toBytes（交出来的是这一下的字节）。有一样写不出来 = 抛 CannotWriteError，什么都没排。 */
export function snapshot(source: AssetSource, plan: WritePlan): Snapshot {
  if (!plan || typeof plan !== "object" || typeof plan.full !== "boolean" || !Array.isArray(plan.write) || !Array.isArray(plan.remove)) throw new Error("snapshot: plan is { full, write, remove, manifest }");
  const m = plan.manifest;
  if (!m || typeof m !== "object" || typeof m.writtenBy !== "string") throw new Error("snapshot: plan.manifest is { conventions, writtenBy }");
  const fixed = new Map<string, Uint8Array>(), waits: [string, Promise<Uint8Array>][] = [];
  for (const g of [...new Set(plan.write)].sort(byStr)) {
    const d = source.doc(g);
    if (!d) throw new CannotWriteError(`${g}: it is on the list to write but the source does not have it`);
    if (!hasType(d._type)) throw new CannotWriteError(`${g}: type ${d._type} is not one of ${Object.keys(TYPES).join(", ")}`);
    const T = TYPES[d._type], dir = folderOf(d._type, g), b = source.content(g);
    if (b && T.content === null) throw new CannotWriteError(`${g}: type ${d._type} does not carry content but it has a blob`);
    if (!T.geometry && hasGeometry(source, g)) throw new CannotWriteError(`${g}: type ${d._type} does not carry tables but it has ${source.domains(g).length ? `domains ${source.domains(g).join(", ")}` : "table notes"}`);   // 契约号 7 里不许带表（第八刀第 4 节）
    fixed.set(dir + T.main, writeMain(d));
    if (hasGeometry(source, g)) fixed.set(dir + "geometry.safetensors", writeGeometry(source, g));
    if (b) {
      // 字节当场要（第七刀第 5 节；第 73 条 W4）：排的那一下就叫 toBytes，交出来的是这一下的字节；同步抛的也留到 files() 报
      let p: Promise<Uint8Array>;
      try { p = Promise.resolve(b.toBytes()); } catch (e) { p = Promise.reject(e); }
      waits.push([`${dir}${T.content}.${b.format}`, p]);
    }
  }
  const wb = plan.workbench;
  if (wb !== undefined) {
    if (wb === null || typeof wb !== "object" || Array.isArray(wb)) throw new Error("snapshot: plan.workbench is { <module>: JSON }");
    for (const [name, j] of Object.entries(wb)) {
      if (!name || name.includes("/")) throw new Error(`snapshot: workbench module name ${JSON.stringify(name)} is not a file name`);
      fixed.set(`workbench/${name}.json`, new TextEncoder().encode(JSON.stringify(j)));
    }
  }
  const reg = plan.registered;
  const regWaits: [string, Promise<RegisteredFiles>][] = [];
  if (reg !== undefined) {
    if (reg === null || typeof reg !== "object" || Array.isArray(reg)) throw new Error("snapshot: plan.registered is { <directory>: files }");
    checkRegisteredDirectories(Object.keys(reg), "snapshot");
    for (const [dir, files] of Object.entries(reg)) { const p = Promise.resolve(files); p.catch(() => {}); regWaits.push([dir, p]); }
  }
  fixed.set("manifest.json", new TextEncoder().encode(JSON.stringify({ contract: CONTRACT, written_by: m.writtenBy, conventions: m.conventions })));
  for (const [, p] of waits) p.catch(() => {});   // 交不出字节在 files() 那里报
  let done: Promise<ReadonlyMap<string, Uint8Array>> | null = null;
  return Object.freeze({
    full: plan.full,
    remove: Object.freeze(plan.full ? [] : [...new Set([...plan.remove, ...(wb !== undefined ? ["workbench/"] : []), ...regWaits.map(([dir]) => dir)])].sort(byStr)),
    files: () => (done ??= (async () => {
      const all = new Map(fixed);
      for (const [path, p] of waits) all.set(path, await p);
      for (const [dir, p] of regWaits) {
        const files = await p;
        if (!(files instanceof Map)) throw new Error(`snapshot: the files of registered directory ${dir} are a Map from path to bytes`);
        for (const [path, bytes] of files) {
          if (!path.startsWith(dir) || path.endsWith("/")) throw new Error(`snapshot: ${JSON.stringify(path)} is not a file under registered directory ${dir}`);
          if (!(bytes instanceof Uint8Array)) throw new Error(`snapshot: ${path} is not bytes`);
          all.set(path, bytes);
        }
      }
      return new Map([...all].sort((a, b) => byStr(a[0], b[0])));
    })()),
  });
}

/** 照 Snapshot 的意思在一张「路径 → 字节」的表上做一遍，交出新的一张（不改 base）。 */
export async function applySnapshot(base: ReadonlyMap<string, Uint8Array>, snapshot: Snapshot): Promise<Map<string, Uint8Array>> {
  if (!(base instanceof Map)) throw new Error("applySnapshot: base is a Map from path to bytes");
  const out = snapshot.full ? new Map<string, Uint8Array>() : new Map(base);
  for (const r of snapshot.remove) {
    if (r.endsWith("/")) { for (const p of [...out.keys()]) if (p.startsWith(r)) out.delete(p); }
    else out.delete(r);
  }
  for (const [p, b] of await snapshot.files()) out.set(p, b);
  return out;
}
