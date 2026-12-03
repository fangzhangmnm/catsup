// src/catsup-file/read.ts —— 读一个包：每个文件读一遍，交回读好的内容和文件本身的毛病（上岸表第 116 件）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段，原来叫 door.ts：进门检查和打开）。
// edited 2026-11-30 by Claude Fable 5.2（上岸表第 116 件）：只剩「读」。造工件、查规矩、打开都搬走了：照读好的内容建文档、问规矩、人选丢掉哪些，
//   由 app 壳的 src/app/document-file.ts 把这里和文档的口接起来。这里不 import 元婴。
// edited 2026-12-02 by Claude Fable 5.2（上岸表第 133 件，契约 19）：workpiece/ 里面照旧严格；workpiece/ 外面只认 manifest.json 和 workbench/<模块>.json
//   （工作台的文件：解成 JSON 原样交回，里面是什么这里不看）；别的一律不读、不算毛病，记进「没读的」（unread）。user 12-02 夜：不读、不弹框、不写回、说一句。
// edited 2026-12-03 by Claude Fable 5.2（契约 20，注册的目录）：叫的人递一张注册的目录的单子（opts.registered），这些目录下的文件原样交回（路径 → 字节），里面是什么这里不看。
// 读只读一遍：每个文件至多读一次、解一次（manifest、每份 JSON、每份几何、每个内容文件）。读盘本身失败（read rejected）= readPackage rejected。
import type { Json, Manifest, ReadAsset } from "./shapes.ts";
import { readGeometry, readMain } from "./format.ts";
import { CONTRACT, TYPES, checkRegisteredDirectories, folderOf, hasType } from "./types.ts";
import type { FileSource } from "./files.ts";

export interface Problem { readonly at: string; readonly reason: string }

/** 「内容文件」怎么认：前半是九行里某一行的 content（image、audio、text）。 */
const CONTENT_NAMES = new Set(Object.values(TYPES).map((t) => t.content).filter((c): c is string => c !== null));
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const isPlain = (v: unknown): v is Record<string, Json> => v !== null && typeof v === "object" && !Array.isArray(v);

/** 读一个包的结果。 */
export interface PackageRead {
  /** 不开的（文件本身的）。at 是包里的路径。 */
  readonly blocking: readonly Problem[];
  /** 丢掉就能开的（文件本身的）。at 是包里的路径：一个文件夹（以 "/" 结尾）或者一个文件。 */
  readonly droppable: readonly Problem[];
  /** manifest 读得懂 = 它；读不懂、没有 = null（blocking 里有一条）。 */
  readonly manifest: Manifest | null;
  /** 读得懂的东西（结构上没毛病、GUID 不重的）。放不放得进文档、过不过规矩，这里不知道。 */
  readonly assets: readonly ReadAsset[];
  /** workbench/<模块>.json：模块名 → 解出来的 JSON。里面是什么文件库不看。 */
  readonly workbench: ReadonlyMap<string, Json>;
  /** 注册的目录：目录 → 它下面的文件（包里的整条路径 → 字节）。单子上的每个目录都有一项（包里没有 = 空的）。里面是什么文件库不看。 */
  readonly registered: ReadonlyMap<string, ReadonlyMap<string, Uint8Array>>;
  /** workpiece/ 外面没读的（不认识的路径、解不成 JSON 的工作台文件）。不是毛病：不挡打开、不用人选；存的时候不写回。 */
  readonly unread: readonly Problem[];
}
/** 读的选项。isGuid：什么样的名字算 GUID——这个判法的主人是元婴，由调的人递进来，文件库不另写一份。 */
export interface ReadOptions {
  isGuid(s: string): boolean;
  /** 注册的目录（以 "/" 结尾；规矩见 types.ts 的 checkRegisteredDirectories）。不给 = 没有。 */
  readonly registered?: readonly string[];
}

function checkManifest(bytes: Uint8Array, blocking: Problem[]): Manifest | null {
  const at = "manifest.json", bad = (reason: string) => { blocking.push({ at, reason }); return null; };
  let v: unknown;
  try { v = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch { return bad("not UTF-8 JSON"); }
  if (!isPlain(v)) return bad("not a JSON object");
  if (typeof v.contract !== "number") return bad("no contract number");
  if (v.contract !== CONTRACT) return bad(v.contract > CONTRACT ? `contract ${v.contract} is newer than ${CONTRACT} (this program reads ${CONTRACT})` : `contract ${v.contract} is older than ${CONTRACT} (this program reads ${CONTRACT})`);
  let ok = true;
  if (typeof v.written_by !== "string") { blocking.push({ at, reason: "written_by is missing or not a string" }); ok = false; }
  if (!isPlain(v.conventions)) { blocking.push({ at, reason: "conventions is missing or not an object" }); ok = false; }
  const extra = Object.keys(v).filter((k) => k !== "contract" && k !== "written_by" && k !== "conventions");
  if (extra.length) { blocking.push({ at, reason: `unknown keys: ${extra.join(", ")}` }); ok = false; }
  return ok ? { conventions: v.conventions as Json, writtenBy: v.written_by as string } : null;
}

export async function readPackage(source: FileSource, opts: ReadOptions): Promise<PackageRead> {
  if (!source || typeof source.paths !== "function" || typeof source.read !== "function") throw new Error("readPackage: source is a FileSource { paths(), read() }");
  if (!opts || typeof opts.isGuid !== "function") throw new Error("readPackage: opts is { isGuid(s) }");
  const isGuid = opts.isGuid;
  const blocking: Problem[] = [], droppable: Problem[] = [], unread: Problem[] = [];
  const workbench = new Map<string, Json>();
  const dirs = checkRegisteredDirectories(opts.registered ?? [], "readPackage");
  const registered = new Map<string, Map<string, Uint8Array>>(dirs.map((d) => [d, new Map()]));
  const paths = [...new Set(source.paths())].sort(byStr);
  let manifest: Manifest | null = null;
  if (!paths.includes("manifest.json")) blocking.push({ at: "manifest.json", reason: "missing" });
  else manifest = checkManifest(await source.read("manifest.json"), blocking);

  // 文件夹：workpiece/<类型>/<GUID>/<文件>
  const folders = new Map<string, { type: string; guid: string; files: string[] }>();
  for (const p of paths) {
    if (p === "manifest.json") continue;
    if (!p.startsWith("workpiece/")) {
      const dir = dirs.find((d) => p.startsWith(d));
      if (dir !== undefined) { registered.get(dir)!.set(p, await source.read(p)); continue; }
      const w = /^workbench\/([^/]+)\.json$/.exec(p);
      if (!w) { unread.push({ at: p, reason: "not read: outside workpiece/ and not a file this program knows" }); continue; }
      try { workbench.set(w[1], JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await source.read(p))) as Json); }
      catch { unread.push({ at: p, reason: "not read: not UTF-8 JSON" }); }
      continue;
    }
    const m = /^workpiece\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(p);
    if (!m) { droppable.push({ at: p, reason: "not workpiece/<type>/<GUID>/<file>" }); continue; }
    if (!hasType(m[1])) { droppable.push({ at: p, reason: `type ${m[1]} is not one of ${Object.keys(TYPES).join(", ")}` }); continue; }
    const f = folderOf(m[1], m[2]);
    let e = folders.get(f);
    if (!e) folders.set(f, (e = { type: m[1], guid: m[2], files: [] }));
    e.files.push(m[3]);
  }
  // 一个 GUID 不止一个文件夹 = 不开
  const byGuid = new Map<string, string[]>();
  for (const [f, e] of folders) if (isGuid(e.guid)) { const l = byGuid.get(e.guid) ?? []; l.push(f); byGuid.set(e.guid, l); }
  for (const [g, fs] of byGuid) if (fs.length > 1) blocking.push({ at: "workpiece/", reason: `GUID ${g} has more than one folder: ${fs.join(", ")}` });

  const read: ReadAsset[] = [];
  for (const [folder, e] of folders) {
    const T = TYPES[e.type];
    if (!isGuid(e.guid)) { droppable.push({ at: folder, reason: `${e.guid} is not a lowercase 8-4-4-4-12 GUID` }); continue; }
    if (!e.files.includes(T.main)) { droppable.push({ at: folder, reason: `no ${T.main}` }); continue; }
    const doc = readMain(await source.read(folder + T.main), e.type);
    if (typeof doc === "string") { droppable.push({ at: folder, reason: `${T.main}: ${doc}` }); continue; }
    let geo: Exclude<ReturnType<typeof readGeometry>, string> | null = null, content: ReadAsset["content"] = null, broken = false;
    for (const name of e.files.slice().sort(byStr)) {
      if (name === T.main) continue;
      const at = folder + name;
      if (name === "geometry.safetensors") {
        if (!T.geometry) { droppable.push({ at, reason: `type ${e.type} does not carry geometry` }); continue; }
        const g = readGeometry(await source.read(at));
        if (typeof g === "string") { droppable.push({ at: folder, reason: `geometry: ${g}` }); broken = true; break; }
        geo = g;
        continue;
      }
      const dot = name.indexOf(".");
      const isContent = dot > 0 && dot < name.length - 1 && T.content !== null && name.slice(0, dot) === T.content;
      if (isContent) {
        if (content) { droppable.push({ at, reason: `a second content file (${folder}${T.content}.${content.format} is the first)` }); continue; }
        content = { format: name.slice(dot + 1), bytes: await source.read(at) };
        continue;
      }
      if (T.content === null && dot > 0 && CONTENT_NAMES.has(name.slice(0, dot))) { droppable.push({ at, reason: `type ${e.type} does not carry content` }); continue; }
      droppable.push({ at, reason: "not a file this type has" });
    }
    if (broken) continue;
    read.push({ folder, guid: e.guid, type: e.type, doc, domains: geo?.domains ?? new Map(), notes: geo?.notes ?? null, content });
  }

  const dupe = new Set([...byGuid].filter(([, fs]) => fs.length > 1).map(([g]) => g));
  return { blocking, droppable, manifest, assets: read.filter((a) => !dupe.has(a.guid)), workbench, registered, unread };
}
