// test/catsup-file-kit.ts —— 文件库的测试夹具：手写的样本包、选项、比两张「路径 → 字节」的表（大刀第五刀第 8 节）。不叫 .test.ts。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段）。
// 样本照施工单第五刀第 4 节的定义新编：manifest 和每份 JSON 的全文写在这里，几何用字节库的 writeSafetensors 照手写的数造。
// 不读老样本、不 import 老的那一份。
import { writeSafetensors, type Tensor } from "../src/utilities/binary-layout/index.ts";
import { AssetWorkpiece, type AssetDoc, type AssetReader, type AssetWorkpieceOptions, type RuleProblem } from "../src/document-model/asset-workpiece/index.ts";
import { formatObject, memoryFiles, TYPES, type FileSource, type Json } from "../src/catsup-file/index.ts";
import { version } from "../src/backward-compatibility/index.ts";
import { Checkpoint } from "../src/document-model/checkpoint/index.ts";
import { DocumentLoadError } from "../src/document-model/document/index.ts";
import { inspectPackage, newDocumentFile, type CarriedEntry, type Notice, type BlobFactories, type Build, type Difference, type DocumentFile, type FileSide, type Problem, type Snapshot } from "../src/systems/document-lifecycle/document-file.ts";
export { OpenRefusedError, sourceOf } from "../src/systems/document-lifecycle/document-file.ts";
export type { Difference, Problem, Snapshot };

// 上岸表第 116 件（2026-11-30 Claude Fable 5.2）：文件库不再造工件、不再管改没改过。下面这一小段照原来文件库的口（create / inspect / CatsupFile）
//   在 app 壳的协调模块（src/systems/document-lifecycle/document-file.ts）上面拼出来：建的是一份光的工件加检查点（不经文档的口），所以这几份测试还能直接摸工件。
/** 原来文件库收的选项：工件的选项去掉类型（类型 = 文件库那张表的九个名字），加内容怎么建回 blob。 */
export interface FileOptions extends Omit<AssetWorkpieceOptions, "types"> { readonly blobs?: BlobFactories }
interface KitDoc extends FileSide { readonly workpiece: AssetWorkpiece }
/** 夹具里有定义的 property 和几何类型（光的工件没有登记单：这里手写一张）。name、parts、geometry_type 有定义；size、别的名字是没有定义的。
 *  geometry_type = 说几何是哪一种的那个 property（app 壳照它有没有定义接给文件库）：样本里写了它、说的是 mesh 的，几何跟着 mesh；没写的 = unknown_type。 */
export const KIT_DEFINITIONS = Object.freeze({ properties: Object.freeze({ name: version(1, 0, 0), parts: version(1, 0, 0), geometry_type: version(1, 0, 0) }), geometryTypes: Object.freeze({ mesh: version(1, 0, 0) }), definitionOnly: new Set<string>() as ReadonlySet<string>, blobKinds: Object.freeze({}) });
function buildOf(o: FileOptions): Build<KitDoc> {
  if (!o || typeof o !== "object") throw new Error("catsup-file-kit: opts is { sources, commands, rules?, quotaBytes?, devChecks?, blobs? }");
  const { blobs: _b, ...rest } = o;
  return (contents) => {
    const aw = new AssetWorkpiece({ ...rest, types: Object.fromEntries(Object.entries(TYPES).map(([t, T]) => [t, { tables: T.geometry, blob: T.content !== null }])) });
    for (const c of contents) {
      try {
        aw.load.asset(c.guid, c.doc);
        for (const [domain, t] of c.domains) aw.load.table(c.guid, domain, t.rows, t.columns);
        if (c.notes) aw.load.tableNotes(c.guid, c.notes);
        if (c.blob) aw.load.blob(c.guid, c.blob);
      } catch (e) { throw new DocumentLoadError(c.guid, e); }
    }
    return { workpiece: aw, reader: aw.reader as AssetReader, definitions: KIT_DEFINITIONS, checkpoint: new Checkpoint(aw), checkRules: (): readonly RuleProblem[] => aw.problems() };
  };
}
/** 原来的 CatsupFile 的样子：协调模块的 DocumentFile 加一个 workpiece。 */
export class CatsupFile {
  readonly #f: DocumentFile<KitDoc>;
  constructor(f: DocumentFile<KitDoc>) { this.#f = f; }
  get workpiece(): AssetWorkpiece { return this.#f.document.workpiece; }
  get conventions(): Json { return this.#f.conventions; }
  get writtenBy(): string { return this.#f.writtenBy; }
  get dirty(): boolean { return this.#f.dirty; }
  get pending(): Snapshot | null { return this.#f.pending; }
  differences(): readonly Difference[] { return this.#f.differences(); }
  freeze(o?: { readonly writtenBy?: string }): Snapshot { return this.#f.freeze(o); }
  confirm(s: Snapshot): void { this.#f.confirm(s); }
  discard(s: Snapshot): void { this.#f.discard(s); }
}
export function create(o: FileOptions, manifest: { readonly conventions: Json; readonly writtenBy: string }): CatsupFile {
  return new CatsupFile(newDocumentFile({ build: buildOf(o), ...(o?.blobs !== undefined ? { blobs: o.blobs } : {}) }, manifest));
}
export async function inspect(source: FileSource, o: FileOptions): Promise<{ readonly blocking: readonly Problem[]; readonly droppable: readonly Problem[]; readonly carried: readonly CarriedEntry[]; readonly notices: readonly Notice[]; open(drop?: readonly string[]): CatsupFile }> {
  const door = await inspectPackage(source, { build: buildOf(o), ...(o?.blobs !== undefined ? { blobs: o.blobs } : {}) });
  return Object.freeze({ blocking: door.blocking, droppable: door.droppable, carried: door.carried, notices: door.notices, open: (drop?: readonly string[]) => new CatsupFile(door.open(drop)) });
}
import { commands, gid } from "./asset-workpiece-kit.ts";
import { CommandRegistry } from "../src/document-model/command-registry/index.ts";
import { registerAssetCommands } from "../src/document-model/asset-commands/index.ts";
import type { AssetWriter } from "../src/document-model/asset-workpiece/index.ts";
export { gid };

export const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
export const dec = (b: Uint8Array): string => new TextDecoder().decode(b);
export const T = (dtype: Tensor["dtype"], shape: number[], xs: number[]): Tensor =>
  ({ dtype, shape, data: dtype === "F64" ? Float64Array.from(xs) : dtype === "I32" ? Int32Array.from(xs) : Uint8Array.from(xs) });
/** 文件头里一列的声明（契约 15，上岸表第 97 件）：只写一个字符串 = 行号列、指着那种图元；写全 = 原样。 */
export type Declare = Record<string, string | { type: string; of?: string; unit?: string; names?: string[] }>;
/** 造一份几何的字节（契约 18，上岸表第 127 件：一列一个数组）。ts 的键照旧写成「图元种类.列名」（在第一个点断开）；
 *  这里把它们翻成文件里的样子：数组照图元种类、列名排好叫 "0"、"1"……，文件头的 attributes = 一列一条声明的清单（和文件库写出去的一样）。
 *  列的种类照数组自己造：F64 = generic_float、I32 = generic_int、BOOL = bool；declare 里点到的列照 declare（U8 的列要自己写成 enum）。
 *  default_value 照类型写（行号列 −1，别的 0），和文件库写出去的一样（列的默认值工单第 1 刀，2026-12-17）。
 *  键里没有点的数组、declare 点到却不在的列：原样带着（造坏的文件用）。meta 里自己带了 attributes = 数组和文件头都原样用，不翻（造坏的文件头用）。 */
export const st = (ts: Record<string, Tensor>, meta: Record<string, string> = {}, declare: Declare = {}): Uint8Array => {
  if (Object.prototype.hasOwnProperty.call(meta, "attributes")) return writeSafetensors(new Map(Object.entries(ts)), meta);
  const cut = (k: string): [string, string] | null => { const i = k.indexOf("."); return i < 0 ? null : [k.slice(0, i), k.slice(i + 1)]; };
  const cols = Object.keys(ts).filter((k) => cut(k)).map((k) => ({ key: k, domain: cut(k)![0], name: cut(k)![1] }));
  const by = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  cols.sort((a, b) => by(a.domain, b.domain) || by(a.name, b.name));
  const out = new Map<string, Tensor>(), list: unknown[] = [];
  cols.forEach((c, i) => {
    const t = ts[c.key], d = declare[c.key];
    const dec = typeof d === "string" ? { type: "index", of: d } : d ?? { type: t.dtype === "F64" ? "generic_float" : t.dtype === "I32" ? "generic_int" : t.dtype === "BOOL" ? "bool" : "enum" };
    const empty = (dec as { default_value?: unknown }).default_value ?? new Array((t.shape[1] as number | undefined) ?? 1).fill(dec.type === "index" ? -1 : 0);
    list.push({ domain: c.domain, name: c.name, ...dec, default_value: empty, array: String(i) });
    out.set(String(i), t);
  });
  for (const k of Object.keys(ts)) if (!cut(k)) out.set(k, ts[k]);   // 没人点到的数组：原样（造坏的用）
  for (const [k, d] of Object.entries(declare)) if (!cols.some((c) => c.key === k)) { const c = cut(k) ?? [k, ""]; list.push({ domain: c[0], name: c[1], ...(typeof d === "string" ? { type: "index", of: d } : d), array: `missing:${k}` }); }   // 点到不在的列：照写（造坏的用）
  return writeSafetensors(out, list.length ? { ...meta, attributes: JSON.stringify(list) } : meta);
};

/** 不算改过的地方（大刀第八刀第 3 节）：definitions 的 sel.on、pt.sel、k.s 三列（第三十五刀起照写进文件）。 */
export const FILE_UNSTAMPED = Object.freeze({ definitions: { columns: ["sel.on", "pt.sel", "k.s"] } });
/** 选项：戳从 m1、时刻从 n1 起数；命令表借第四刀的例子命令 + 十二条 asset.* 底层命令（第三十刀之前：存盘三份改走命令）；devChecks 默认开着（第七刀第 4 节）；清单 = FILE_UNSTAMPED。 */
export function opts(extra: Partial<FileOptions> = {}): FileOptions {
  let n = 0;
  const reg = new CommandRegistry<AssetWriter>(); commands(reg.table); registerAssetCommands(reg);
  return { sources: { mintEtag: () => `m${++n}`, now: () => `n${n}` }, commands: reg.table, devChecks: true, unstamped: FILE_UNSTAMPED, ...extra } as FileOptions;
}

/** 样本包的写法（上岸表第 165、171 件：样本照文件协议大局图的结构重出；2026-12-04 夜：property 的值是字典，号住在值里，没有小表了）：
 *  下面每个样本只手写每样东西的 property（值是字典）和几何；容器的清单 manifest.json、内核的头 workpiece/kernel.json、文件里的号由 pack 照着补上：
 *  主 JSON 最上面的 "_version"（这样东西的类型的号）、有定义的 property 的值里的 "_version"、说的是登记过的几何类型又带着 geometry.safetensors 的
 *  geometry_type 的值里的 "_geometry_version"，都是 1.0.0；值里自己已经写了的那个号 = 原样。entries 里的 "manifest.json" 那一项只是个记号，不看它的值。
 *  一样东西的主 JSON 解不成对象（造坏的包）、自己写了最上面的 "_version" = 整份原样；自己给了 workpiece/kernel.json = 原样。排版照文件库的 formatObject。 */
export const MANIFEST = "(the container manifest and the kernel header are generated by pack)";
export const KERNEL_HEAD = { written_by: "hand", conventions: { unit: "m", up: "+z" } };
export const VERSION = "1.0.0";
const kernelHead = (head: { written_by: string; conventions: Json }): Uint8Array => enc(formatObject([["kernel", "22.0.0"], ["written_by", head.written_by], ["conventions", head.conventions]]));
/** 几个样本包并成一个：文件并在一起（内核的头、容器的清单都一样）。 */
export function mergePacks(...packs: ReadonlyMap<string, Uint8Array>[]): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const p of packs) for (const [path, b] of p) out.set(path, b);
  return new Map([...out].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)));
}
export function pack(entries: Record<string, Uint8Array | string>, head: { written_by: string; conventions: Json } = KERNEL_HEAD): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>(), paths = Object.keys(entries), DEF = KIT_DEFINITIONS;
  for (const [p, v] of Object.entries(entries)) {
    if (p === "manifest.json") continue;
    const m = /^workpiece\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(p);
    let bytes = typeof v === "string" ? enc(v) : v;
    if (m && typeof v === "string" && TYPES[m[1]]?.main === m[3]) {
      let j: unknown = null;
      try { j = JSON.parse(v); } catch { /* 造坏的：原样 */ }
      if (j !== null && typeof j === "object" && !Array.isArray(j) && !Object.prototype.hasOwnProperty.call(j, "_version")) {
        const o = j as Record<string, Json>, rest = Object.keys(o).filter((k) => k !== "_etag" && k !== "_timestamp");
        const has = (x: object, k: string): boolean => Object.prototype.hasOwnProperty.call(x, k);
        const dict = (v: Json): v is { [k: string]: Json } => v !== null && typeof v === "object" && !Array.isArray(v);
        const geo = TYPES[m[1]].geometry && paths.includes(p.slice(0, -m[3].length) + "geometry.safetensors");
        /** 有定义的 property 的值：补上号（放在最前面）；值里自己写了的不动。不是字典的（造坏的）原样。 */
        const stamped = (k: string, v: Json): Json => {
          if (k.startsWith("_") || !dict(v) || !has(DEF.properties, k)) return v;
          const typed = k === "geometry_type" && geo && typeof v.value === "string" && has(DEF.geometryTypes, v.value);
          return { ...(has(v, "_version") ? {} : { _version: VERSION }), ...(typed && !has(v, "_geometry_version") ? { _geometry_version: VERSION } : {}), ...v };
        };
        bytes = enc(formatObject([["_version", VERSION], ...(["_etag", "_timestamp"] as const).filter((k) => k in o).map((k): [string, Json] => [k, o[k]]), ...rest.map((k): [string, Json] => [k, stamped(k, o[k])])]));
      }
    }
    out.set(p, bytes);
  }
  if (!out.has("workpiece/kernel.json")) out.set("workpiece/kernel.json", kernelHead(head));
  if (Object.prototype.hasOwnProperty.call(entries, "manifest.json") && typeof entries["manifest.json"] === "string" && entries["manifest.json"] !== MANIFEST) out.set("manifest.json", enc(entries["manifest.json"] as string));
  else out.set("manifest.json", enc(formatObject([["container", "3.0.0"], ["tenants", [{ place: "workpiece/", who: "catsup_kernel" }]]])));
  return new Map([...out].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)));
}
const D = (n: number) => `workpiece/definitions/${gid(n)}/`;

// 行号列（大刀第二十四刀）：契约 15 起（上岸表第 97 件）每一列的声明都在文件头保留的键 attributes 里，行号列 = { type: "index", of }；这里经 st 的第三个参数写。
// 契约 18（上岸表第 127 件）：行号列一格 = −1（不指着任何一行）或者一个行号，没有「写了没有」那一排。
/** 一个盒子：八个点、六张面（四个号一张，行号列指着 pt）、一列二维宽 1 的权重；说明里还有一条不是备注的。
 *  它说自己的几何类型是 mesh（夹具里登记过的名字）：几何跟着 mesh 的号。别的样本没说 = unknown_type。 */
export function boxPack(): Map<string, Uint8Array> { return pack(boxEntries()); }
/** 盒子那个样本没过 pack 之前的样子（造坏的包从这里改）。 */
export function boxEntries(): Record<string, Uint8Array | string> {
  const p = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1];
  const f = [0, 3, 2, 1, 4, 5, 6, 7, 0, 1, 5, 4, 1, 2, 6, 5, 2, 3, 7, 6, 3, 0, 4, 7];
  return ({
    "manifest.json": MANIFEST,
    [D(1) + "properties.json"]: `{ "_etag": "e-box", "_timestamp": "2026-11-22T10:00:00Z", "name": { "value": "box" }, "geometry_type": { "value": "mesh" }, "size": { "value": [1, 1, 1] } }`,
    [D(1) + "geometry.safetensors"]: st({
      "pt.p": T("F64", [8, 3], p), "pt.w": T("F64", [8, 1], [1, 1, 1, 1, 0.5, 0.5, 0.5, 0.5]),
      "fc.v": T("I32", [6, 4], f),
    }, { about: "a unit box" }, { "fc.v": "pt" }),
  });
}

/** 一张带洞的面：外圈四个点、洞四个点；环上的点（lp，行号列指着 pt）、每个环从哪起（rg，指着 lp）；面的「洞是第几个环」是行号列（指着 rg）。 */
export function holePack(): Map<string, Uint8Array> {
  return pack({
    "manifest.json": MANIFEST,
    [D(2) + "properties.json"]: `{ "_etag": "e-hole", "_timestamp": "2026-11-22T10:01:00Z", "name": { "value": "face with a hole" } }`,
    [D(2) + "geometry.safetensors"]: st({
      "pt.p": T("F64", [8, 2], [0, 0, 4, 0, 4, 4, 0, 4, 1, 1, 1, 3, 3, 3, 3, 1]),
      "lp.v": T("I32", [8], [0, 1, 2, 3, 4, 5, 6, 7]),
      "rg.start": T("I32", [2], [0, 4]),
      "fc.hole": T("I32", [1], [1]),
      "fc.smooth": T("BOOL", [1], [0]),
    }, {}, { "fc.hole": "rg", "lp.v": "pt", "rg.start": "lp" }),
  });
}

/** 摆着两个东西的房子：房子的 parts（{ items: 清单 }）指着两个定义；一个层、一个原点。房子那份 JSON 放不进一行。 */
export function housePack(): Map<string, Uint8Array> {
  const part = (n: number, x: number) => `    { "definition": { "ref": "${gid(n)}" }, "layer": { "ref": "${gid(7)}" }, "at": [${x}, 0, 0] }`;
  return pack({
    "manifest.json": MANIFEST,
    [D(3) + "properties.json"]: `{\n  "_etag": "e-house",\n  "_timestamp": "2026-11-22T10:02:00Z",\n  "name": { "value": "house" },\n  "parts": { "items": [\n${part(4, 0)},\n${part(5, 2.5)}\n  ] }\n}`,
    [D(4) + "properties.json"]: `{ "_etag": "e-door", "_timestamp": "2026-11-22T10:02:00Z", "name": { "value": "door" } }`,
    [D(5) + "properties.json"]: `{ "_etag": "e-win", "_timestamp": "2026-11-22T10:02:00Z", "name": { "value": "window" }, "note": { "value": "a property nobody defined" } }`,
    [`workpiece/layers/${gid(7)}/layer.json`]: `{ "_etag": "e-layer", "_timestamp": "2026-11-22T10:02:00Z", "name": { "value": "walls" }, "visible": { "value": true } }`,
    [`workpiece/import_origins/${gid(8)}/import_origin.json`]: `{ "_etag": "e-origin", "_timestamp": "2026-11-22T10:02:00Z", "of": { "value": { "ref": "${gid(3)}" } } }`,
  });
}

export const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82);
/** 带一张 PNG 贴图的材质：材质指着贴图；贴图那份 JSON 没有戳（读进来 = null）。 */
export function materialPack(): Map<string, Uint8Array> {
  return pack({
    "manifest.json": MANIFEST,
    // 一行放不下（165 个码元 > 160）：一项一行，里层的 color 放得下就一行
    [`workpiece/materials/${gid(10)}/material.json`]: `{\n  "_etag": "e-mat",\n  "_timestamp": "2026-11-22T10:03:00Z",\n  "name": { "value": "brick" },\n  "color": { "texture": { "ref": "${gid(11)}" } },\n  "size_m": { "value": 0.25 }\n}`,
    [`workpiece/images/${gid(11)}/image.json`]: `{ "name": { "value": "bricks.png" }, "中文的键": { "value": "中文的值" } }`,
    [`workpiece/images/${gid(11)}/image.png`]: PNG,
  });
}

/** 带一张 ora 的画的贴图（画的字节由调的人给：画的包装自己造一张空白的画交出来的）。 */
export function oraPack(ora: Uint8Array): Map<string, Uint8Array> {
  return pack({
    "manifest.json": MANIFEST,
    [`workpiece/images/${gid(12)}/image.json`]: `{ "_etag": "e-ora", "_timestamp": "2026-11-22T10:04:00Z", "name": { "value": "face paint" }, "painted": { "value": true } }`,
    [`workpiece/images/${gid(12)}/image.ora`]: ora,
  });
}

/** 两张表一样吗：一样 = null；不一样 = 第一处说明。 */
export function mapDiff(a: ReadonlyMap<string, Uint8Array>, b: ReadonlyMap<string, Uint8Array>): string | null {
  const ka = [...a.keys()].sort(), kb = [...b.keys()].sort();
  if (ka.join("\n") !== kb.join("\n")) return `paths differ: [${ka.filter((k) => !b.has(k)).join(", ")}] vs [${kb.filter((k) => !a.has(k)).join(", ")}]`;
  for (const k of ka) {
    const x = a.get(k)!, y = b.get(k)!;
    if (x.length !== y.length || x.some((v, i) => v !== y[i])) return `${k} differs:\n${dec(x).slice(0, 400)}\n--- vs ---\n${dec(y).slice(0, 400)}`;
  }
  return null;
}

/** 进门 → 没有问题 → 打开。 */
export async function openClean(files: ReadonlyMap<string, Uint8Array>, o: FileOptions = opts()): Promise<CatsupFile> {
  const d = await inspect(memoryFiles(files), o);
  if (d.blocking.length || d.droppable.length || d.carried.length || d.notices.length) throw new Error(`not clean: ${JSON.stringify([...d.blocking, ...d.droppable, ...d.carried.map((c) => ({ ...c, version: null })), ...d.notices])}`);
  return d.open();
}

/** 读的面上的样子：每样东西的 JSON、每张表活着的行照先后（每一列的种类宽度和数、有没有）、说明、blob 的格式名和字节。 */
export async function lookOf(r: import("../src/document-model/asset-workpiece/index.ts").AssetReader): Promise<string> {
  const out: string[] = [];
  for (const g of [...r.guids()].sort()) {
    out.push(`${g} ${JSON.stringify((r.find(g, []) as AssetDoc | undefined))}`);
    for (const k of r.domains(g).slice().sort()) {
      const t = r.table(g, k)!, live: number[] = [];
      for (let i = 0; i < t.end; i++) if (t.alive(i)) live.push(i);
      for (const c of [...t.columns()].sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0))) {   // 文件里列的先后按对齐和名字排，不是内存里的先后：照名字比
        const w = c.tuple_size ?? 1, d = t.column(c.name);
        out.push(`  ${k}.${c.name} ${c.type}${c.tuple_size === undefined ? "" : `x${w}`} ${live.map((i) => Array.from(d).slice(i * w, i * w + w).join(" ")).join(",")}`);
      }
    }
    const n = r.tableNotes(g); if (n) out.push(`  notes ${JSON.stringify(n)}`);
    const b = r.blob(g); if (b) out.push(`  blob ${b.format} ${Array.from(await b.toBytes()).join(",")}`);
  }
  return out.join("\n");
}
