// src/document-model/catsup-file/door.ts —— 进门检查（inspect → Door）和打开（大刀第五刀第 5 节）。
// created 2026-11-22 by Claude Opus 5.5（Catsup小弟，大刀第五刀第 3 段）。
// edited 2026-11-24 by Claude Opus 5.5（Catsup小弟，大刀第十八刀第 2 段）：什么算 GUID 的样子改用工件的出口 isGuid（新的线里只留那一处），自己那份正则删了。
// 读只读一遍：每个文件至多读一次、解一次（manifest、每份 JSON、每份几何、每个内容文件）。读盘本身失败（read rejected）= inspect rejected。
// 查规矩要一份工件：用读进来的、结构上没毛病的那些造一份试的；打开时照丢掉之后的重造一份正式的，再从头查一遍规矩。
import { isGuid, type AssetWorkpiece, type Guid } from "../asset-workpiece/index.ts";
import type { Json } from "../undo/index.ts";
import { readGeometry, readMain } from "./format.ts";
import { CONTRACT, TYPES, hasType } from "./types.ts";
import { folderOf, loadAll, makeWorkpiece, type FileOptions, type Manifest, type ReadAsset } from "./options.ts";
import { CatsupFile } from "./file.ts";
import type { FileSource } from "./files.ts";

export interface Problem { readonly at: string; readonly reason: string }
export class OpenRefusedError extends Error {
  readonly problems: readonly Problem[];
  constructor(problems: readonly Problem[]) {
    super(`refused to open: ${problems.map((p) => `${p.at}: ${p.reason}`).join("; ")}`);
    this.name = "OpenRefusedError";
    this.problems = Object.freeze(problems.map((p) => Object.freeze({ at: p.at, reason: p.reason })));
  }
}

/** 「内容文件」怎么认：前半是九行里某一行的 content（image、audio、text）。 */
const CONTENT_NAMES = new Set(Object.values(TYPES).map((t) => t.content).filter((c): c is string => c !== null));
const byStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const isPlain = (v: unknown): v is Record<string, Json> => v !== null && typeof v === "object" && !Array.isArray(v);

/** 进门检查的结果。读只读这一遍。 */
export interface Door {
  /** 不开的。 */
  readonly blocking: readonly Problem[];
  /** 丢掉就能开的。at 是包里的路径：一个文件夹（以 "/" 结尾）或者一个文件。 */
  readonly droppable: readonly Problem[];
  /** 打开。还有 blocking、或者 droppable 里有没写进 drop 的 = 抛 OpenRefusedError，什么都没打开。一个 Door 只能成功打开一次。 */
  open(drop?: readonly string[]): CatsupFile;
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

export async function inspect(source: FileSource, opts: FileOptions): Promise<Door> {
  if (!source || typeof source.paths !== "function" || typeof source.read !== "function") throw new Error("inspect: source is a FileSource { paths(), read() }");
  makeWorkpiece(opts);   // opts 不对 = 当场抛（还没读）
  const blocking: Problem[] = [], droppable: Problem[] = [];
  const paths = [...new Set(source.paths())].sort(byStr);
  let manifest: Manifest | null = null;
  if (!paths.includes("manifest.json")) blocking.push({ at: "manifest.json", reason: "missing" });
  else manifest = checkManifest(await source.read("manifest.json"), blocking);

  // 文件夹：workpiece/<类型>/<GUID>/<文件>
  const folders = new Map<string, { type: string; guid: string; files: string[] }>();
  for (const p of paths) {
    if (p === "manifest.json") continue;
    const m = /^workpiece\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(p);
    if (!m) { droppable.push({ at: p, reason: "not manifest.json or workpiece/<type>/<GUID>/<file>" }); continue; }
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
        // 第 62 刀：derivedEditTime 列是程序打开时从真相算的，文件里不该有；有 = 这一份不是照现在的写法写的，不替人扔掉、不拿它当真
        const detc = opts.derivedEditTime?.[e.type]?.columns ?? [], hit = detc.filter((full) => { const i = full.indexOf("."); return g.domains.get(full.slice(0, i))?.columns.some((c) => c.spec.name === full.slice(i + 1)); });
        if (hit.length) { droppable.push({ at: folder, reason: `geometry: ${hit.join(", ")} ${hit.length > 1 ? "are" : "is"} worked out by the program when the file opens; a file does not carry ${hit.length > 1 ? "them" : "it"}` }); broken = true; break; }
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

  // 规矩：拿结构上没毛病、GUID 不重的那些造一份试的工件，从头查
  const dupe = new Set([...byGuid].filter(([, fs]) => fs.length > 1).map(([g]) => g));
  let usable = read.filter((a) => !dupe.has(a.guid));
  const folderOfGuid = new Map(usable.map((a) => [a.guid, a.folder]));
  const trial = makeWorkpiece(opts);
  for (let i = 0; i < usable.length; i++) {
    // 保险：读的时候没查到、放进工件时被拒的（不该有），照那个文件夹丢得掉报，不让进门检查抛出去
    try { loadAll(trial, [usable[i]], opts, true); }
    catch (e) { droppable.push({ at: usable[i].folder, reason: `load: ${e instanceof Error ? e.message : String(e)}` }); usable.splice(i--, 1); }
  }
  for (const p of trial.problems()) {
    if (p.guid === null) blocking.push({ at: "workpiece/", reason: `${p.rule}: ${p.detail}` });
    else droppable.push({ at: folderOfGuid.get(p.guid) ?? "workpiece/", reason: `${p.rule}: ${p.detail}` });
  }

  const sortP = (ps: Problem[]) => Object.freeze(ps.sort((a, b) => byStr(a.at, b.at) || byStr(a.reason, b.reason)).map((p) => Object.freeze(p)));
  const B = sortP(blocking), D = sortP(droppable);
  let opened = false;
  const door: Door = {
    blocking: B, droppable: D,
    open: (drop: readonly string[] = []) => {
      if (opened) throw new Error("door: already opened once");
      if (!Array.isArray(drop) || drop.some((d) => typeof d !== "string")) throw new Error("door.open: drop is a list of paths");
      const want = new Set(drop), ats = new Set(D.map((p) => p.at));
      const unsolved = [...B, ...D.filter((p) => !want.has(p.at))];
      const stray = [...want].filter((d) => !ats.has(d)).map((d) => ({ at: d, reason: "in drop but not a droppable problem" }));
      if (unsolved.length || stray.length) throw new OpenRefusedError([...unsolved, ...stray]);
      const keep = usable.filter((a) => !want.has(a.folder));
      const aw = makeWorkpiece(opts);
      loadAll(aw, keep, opts);
      const ps = aw.problems();
      if (ps.length) throw new OpenRefusedError(ps.map((p) => ({ at: p.guid === null ? "workpiece/" : folderOfGuid.get(p.guid) ?? "workpiece/", reason: `${p.rule}: ${p.detail}` })));
      opened = true;
      return new CatsupFile(aw, manifest!, keep, [...want].sort(byStr));
    },
  };
  return Object.freeze(door);
}
