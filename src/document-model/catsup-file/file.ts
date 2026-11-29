// src/document-model/catsup-file/file.ts —— 打开之后的那一份：改没改过、钉一份要写的、写成之后回话（大刀第五刀第 6 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段起骨架，第 4 段补全）。
// 改没改过的存法（统筹定的）：一张「存档点的戳」（GUID → 戳和类型）＋ 一份「现在和它不一样的东西」的名单；
//   名单靠订阅 workpiece.onChanges 维护：每次变动里报到的每一样东西都重查一遍（第九刀：按「东西」排好的清单，不靠「换戳在哪个组件下面」）。
//   读 dirty 不扫全部东西。edited 2026-11-23 by Claude Opus 5.5（第九刀）
// 这份名单登记进工件的名单，叫 UnsavedAssets（大刀第二十二刀第 1 节；「承重」一栏上岸表第 93 件拿掉了）：rebuild = 存档点上的和现在在的每样东西重查一遍；
//   拍照 = 和存档点不一样的 GUID（照字符串排好）；scratch 同样的查法现算一份、不动名单。喂法不变（照旧听发布）。
//   文件关了：两张照片都交 null（这张表不在了）、rebuild 什么都不做（统筹 11-25）。edited 2026-11-25 by Claude Opus 5.5（Catsup小弟）
// 上岸表第 93 件（edited 2026-11-29 by Claude Fable 5.2）：这份名单搬成一样派生数据 src/derived-data/unsaved-assets（继承 DerivedData），这里只递两个问法、
//   每次发布之后告诉它「这次碰过哪几样」。行为照旧：发布之后当场问它一次（下面 #views 那一笔要看「现在算不算改过」），所以它还是每次发布比碰过的那几样。
//   文件关了 = 它也关掉、从名单上拿下来（原来是留在名单上交 null）。
import type { AssetDoc, AssetWorkpiece, Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { CannotWriteError, hasGeometry, writeGeometry, writeMain } from "./format.ts";
import { CONTRACT, TYPES, hasType } from "./types.ts";
import { UnsavedAssets } from "../../derived-data/unsaved-assets/index.ts";
import { folderOf, loadAll, makeWorkpiece, type FileOptions, type Manifest, type ReadAsset } from "./options.ts";

export interface Snapshot {
  /** true = 整份：包里原来的全不要，只留 files() 这些。false = 只有和存档点不一样的。 */
  readonly full: boolean;
  /** 先从原来的包里删掉的：以 "/" 结尾的 = 这个文件夹下的全部；别的 = 这一个文件。照字典序，不重。full 时是空的。 */
  readonly remove: readonly string[];
  /** 再写进去的（路径 → 字节）。可以叫好几次，给同一份。有一个 blob 交不出字节 = rejected。 */
  files(): Promise<ReadonlyMap<string, Uint8Array>>;
}
export interface Difference {
  readonly at: string;
  readonly guid: Guid | null;
  readonly how: "added" | "changed" | "removed" | "dropped";
}

interface Saved { readonly stamp: string | null; readonly type: string }
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const isPlain = (v: unknown): v is Record<string, Json> => v !== null && typeof v === "object" && !Array.isArray(v);
function deepFreeze<T>(v: T): T {
  if (v !== null && typeof v === "object") { for (const x of Object.values(v as object)) deepFreeze(x); Object.freeze(v); }
  return v;
}
/** 钉的那一下顺带记下的东西（只在这个文件里）。 */
const META = new WeakMap<Snapshot, { readonly writtenBy: string; readonly delta: ReadonlyMap<Guid, Saved | null>; readonly views: ReadonlyMap<Guid, number> }>();

export class CatsupFile {
  readonly #aw: AssetWorkpiece;
  readonly #conventions: Json;
  #writtenBy: string;
  readonly #saved = new Map<Guid, Saved>();
  readonly #unsaved: UnsavedAssets;
  /** 另记的一笔（大刀第三十五刀；设计稿 20261122-json-ports-and-asset-family-design.md「只动了不算改过的地方的，另记一笔、下一次存盘时顺手写」）：
   *  和存档点比戳没变、可是动过的（只动了不算改过的地方：选区、现在在哪一层）。不算改过、不脏、不进 differences；钉的时候照样写进去。
   *  值 = 第几次动它（钉了之后回话时，那之后又动过的留着）。 */
  readonly #views = new Map<Guid, number>();
  #viewTick = 0;
  #dropped: readonly string[];
  #pending: Snapshot | null = null;
  #unsub: (() => void) | null;

  /** 文件库里用（inspect / create 造）。 */
  constructor(aw: AssetWorkpiece, manifest: Manifest, assets: readonly ReadAsset[], dropped: readonly string[]) {
    this.#aw = aw;
    this.#conventions = deepFreeze(JSON.parse(JSON.stringify(manifest.conventions)) as Json);
    this.#writtenBy = manifest.writtenBy;
    for (const a of assets) this.#saved.set(a.guid, { stamp: a.doc._etag, type: a.type });
    this.#dropped = Object.freeze(dropped.slice());
    this.#unsaved = new UnsavedAssets(aw.derived, { same: (g) => this.#same(g), everyone: () => this.#everyone() });
    this.#unsaved.now();   // 建的时候就算好留着：和原来一样，从打开的这一刻起跟
    this.#unsub = aw.onChanges((c) => {
      this.#unsaved.touched(c.assets.keys());
      const diff = this.#unsaved.now();
      for (const g of c.assets.keys()) if (!diff.has(g) && aw.reader.has(g)) this.#views.set(g, ++this.#viewTick);
    });
  }

  #live(): void { if (this.#unsub === null) throw new Error("catsup-file: this file is closed"); }
  /** 和存档点比一样不一样（只读存档点和工件，不读名单）。 */
  #same(g: Guid): boolean {
    const s = this.#saved.get(g), d = (this.#aw.reader.find(g, []) as AssetDoc | undefined);
    return s === undefined ? d === undefined : d !== undefined && d._etag === s.stamp && d._type === s.type;
  }
  get #diff(): ReadonlySet<Guid> { return this.#unsaved.now(); }
  /** 存档点上的和现在在的每样东西（不重）。 */
  #everyone(): Set<Guid> { const out = new Set<Guid>(this.#saved.keys()); for (const g of this.#aw.reader.guids()) out.add(g); return out; }

  get workpiece(): AssetWorkpiece { this.#live(); return this.#aw; }
  get conventions(): Json { this.#live(); return this.#conventions; }
  get writtenBy(): string { this.#live(); return this.#writtenBy; }
  get dirty(): boolean { this.#live(); return this.#diff.size > 0 || this.#dropped.length > 0; }
  get pending(): Snapshot | null { this.#live(); return this.#pending; }

  differences(): readonly Difference[] {
    this.#live();
    const out: Difference[] = [];
    for (const g of this.#diff) {
      const s = this.#saved.get(g), d = (this.#aw.reader.find(g, []) as AssetDoc | undefined);
      if (d === undefined) out.push({ at: folderOf(s!.type, g), guid: g, how: "removed" });
      else out.push({ at: folderOf(d._type, g), guid: g, how: s === undefined ? "added" : "changed" });
    }
    for (const p of this.#dropped) out.push({ at: p, guid: null, how: "dropped" });
    return Object.freeze(out.sort((a, b) => byStr(a.at, b.at) || byStr(a.how, b.how)).map((x) => Object.freeze(x)));
  }

  freeze(opts: { readonly full?: boolean; readonly writtenBy?: string } = {}): Snapshot {
    this.#live();
    if (!opts || typeof opts !== "object") throw new Error("freeze: opts is { full?, writtenBy? }");
    if (opts.full !== undefined && typeof opts.full !== "boolean") throw new Error("freeze: full is a boolean");
    if (opts.writtenBy !== undefined && typeof opts.writtenBy !== "string") throw new Error("freeze: writtenBy is a string");
    if (this.#aw.busy) throw new Error("freeze: a step is open");
    if (this.#pending !== null) throw new Error("freeze: the last snapshot has not been answered (confirm or discard it first)");
    const full = opts.full === true, writtenBy = opts.writtenBy ?? this.#writtenBy, r = this.#aw.reader;
    const targets = full ? [...r.guids()].sort(byStr) : [...new Set([...this.#diff, ...this.#views.keys()])].filter((g) => r.has(g)).sort(byStr);
    // 先全部排好（JSON、几何当场定；blob 当场叫 toBytes），有一样写不出来 = 抛，什么都没钉
    const fixed = new Map<string, Uint8Array>(), waits: [string, Promise<Uint8Array>][] = [];
    for (const g of targets) {
      const d = (r.find(g, []) as AssetDoc | undefined)!;
      if (!hasType(d._type)) throw new CannotWriteError(`${g}: type ${d._type} is not one of ${Object.keys(TYPES).join(", ")}`);
      const T = TYPES[d._type], dir = folderOf(d._type, g), b = r.blob(g);
      if (b && T.content === null) throw new CannotWriteError(`${g}: type ${d._type} does not carry content but it has a blob`);
      if (!T.geometry && hasGeometry(r, g)) throw new CannotWriteError(`${g}: type ${d._type} does not carry tables but it has ${r.domains(g).length ? `domains ${r.domains(g).join(", ")}` : "table notes"}`);   // 契约号 7 里不许带表（第八刀第 4 节）
      fixed.set(dir + T.main, writeMain(d));
      if (hasGeometry(r, g)) fixed.set(dir + "geometry.safetensors", writeGeometry(r, g, new Set(this.#aw.derivedEditTime[d._type] ?? [])));
      if (b) {
        // 字节当场要（第七刀第 5 节；第 73 条 W4）：钉的那一下就叫 toBytes，交出来的是这一下的字节；同步抛的也留到 files() 报
        let p: Promise<Uint8Array>;
        try { p = Promise.resolve(b.toBytes()); } catch (e) { p = Promise.reject(e); }
        waits.push([`${dir}${T.content}.${b.format}`, p]);
      }
    }
    fixed.set("manifest.json", new TextEncoder().encode(JSON.stringify({ contract: CONTRACT, written_by: writtenBy, conventions: this.#conventions })));
    for (const [, p] of waits) p.catch(() => {});   // 交不出字节在 files() 那里报
    const remove = new Set<string>(), delta = new Map<Guid, Saved | null>();
    for (const g of this.#diff) {
      const s = this.#saved.get(g), d = (r.find(g, []) as AssetDoc | undefined);
      if (s) remove.add(folderOf(s.type, g));
      if (d) remove.add(folderOf(d._type, g));
      delta.set(g, d ? { stamp: d._etag, type: d._type } : null);
    }
    // 另记的那一笔：整个文件夹照现在的样子重写（戳没变，存档点不动）
    for (const g of this.#views.keys()) { const d = (r.find(g, []) as AssetDoc | undefined); if (d && !this.#diff.has(g)) remove.add(folderOf(d._type, g)); }
    for (const p of this.#dropped) remove.add(p);
    let done: Promise<ReadonlyMap<string, Uint8Array>> | null = null;
    const snap: Snapshot = Object.freeze({
      full,
      remove: Object.freeze(full ? [] : [...remove].sort(byStr)),
      files: () => (done ??= (async () => {
        const all = new Map(fixed);
        for (const [path, p] of waits) all.set(path, await p);
        return new Map([...all].sort((a, b) => byStr(a[0], b[0])));
      })()),
    });
    META.set(snap, { writtenBy, delta, views: new Map(this.#views) });
    this.#pending = snap;
    return snap;
  }

  confirm(snapshot: Snapshot): void {
    this.#live();
    if (snapshot !== this.#pending || this.#pending === null) throw new Error("confirm: that is not the pending snapshot");
    const m = META.get(snapshot)!;
    for (const [g, s] of m.delta) { if (s) this.#saved.set(g, s); else this.#saved.delete(g); }
    this.#unsaved.touched(m.delta.keys());   // 存档点挪了：这几样重新比
    for (const [g, k] of m.views) if (this.#views.get(g) === k) this.#views.delete(g);   // 钉的那一刻之后又动过的留着
    this.#dropped = Object.freeze([]);
    this.#writtenBy = m.writtenBy;
    this.#pending = null;
  }

  discard(snapshot: Snapshot): void {
    this.#live();
    if (snapshot !== this.#pending || this.#pending === null) throw new Error("discard: that is not the pending snapshot");
    this.#pending = null;
  }

  close(): void {
    this.#live();
    this.#unsub!();
    this.#unsub = null;
    this.#unsaved.close();
  }
}

/** 新建一份空的。conventions、writtenBy 都要给（文件库不替人定默认）。 */
export function create(opts: FileOptions, manifest: { readonly conventions: Json; readonly writtenBy: string }): CatsupFile {
  if (!manifest || typeof manifest !== "object") throw new Error("create: manifest is { conventions, writtenBy }");
  if (!isPlain(manifest.conventions)) throw new Error("create: conventions is a JSON object");
  if (typeof manifest.writtenBy !== "string") throw new Error("create: writtenBy is a string");
  const aw = makeWorkpiece(opts);
  loadAll(aw, [], opts);
  return new CatsupFile(aw, { conventions: manifest.conventions, writtenBy: manifest.writtenBy }, [], []);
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
