// lib/definition-graph/world.ts —— 世界：家、项目、读别的文件、三种状态、跨文件展开、能改的那一份（提案第一节「世界」；定稿 3.1、3.2、3.7；施工单第四十一节第 2 刀）。
// created 2026-11-19 by Claude Opus 5.5（Catsup小弟）
// · 同一份文件只问家一次（open 的 promise 记住）；同一个文件夹只列一次。读到了 = 开一个 ProjectFile（锁着），装 common 和全部部件块，几何不装。
// · 地址从哪儿算起：从这份文件所在的文件夹往上一层一层列，有项目文件（后缀 .catsupproject）的文件夹 = 项目根；最近的那个是起点，一个都没有 = 自己的文件夹。
// · 链接的三种状态（AlienState）：here 跟到底了；pending 那份文件还没到（或者它的地址起点还说不准）；broken 断了，写明为什么。
//   转手（那边那个也是链接）一级一级跟下去；绕回来 = 断（cycle）。嵌入的 = here，就在这份文件里（内容在口岸块里；第 3 刀起照样往下展）。
// · 跨文件展开（这一刀）：从根往下整棵走一遍（不增量）。一份文件里的增量展开照旧是 FileGraph / Expansion；跨文件的增量是以后的事。
// · 根和能改的分开：根定死在开世界时；能改的那一份由 edit() 换（同一时间最多一份，换的时候手上那份有没存的改动 = 拒）。
//   能改的那一份和读的是同一个 ProjectFile，所以别的地方看到的就是活的。
import type { ByteSource, ZipCodec } from "../binary-layout/index.ts";
import { COMMON_BLOCK, ProjectFile, blockId } from "../file-format/index.ts";
import type { Block } from "../undo-tables/index.ts";
import { FileActions, type Outcome, type Refusal } from "./actions.ts";
import { MODEL_SUFFIX, folderOf, isProjectFile, resolveAddress, type AddressBase, type WrittenAddress } from "./address.ts";
import { composeChild, rotation3 } from "../expansion/placement.ts";
import type { HomePath, Where } from "./types.ts";

// ═════════════ 家和项目的口子（由 app 用同步库实现；测试用内存里的假家）═════════════

export interface FolderListing {
  readonly folder: HomePath;
  readonly files: readonly HomePath[];
  readonly folders: readonly HomePath[];
  /** 同步库的 complete:false 照实传过来：列得不全，不当「没有」用。 */
  readonly complete: boolean;
}
export type Fetched =
  | { readonly state: "here"; readonly source: ByteSource }
  | { readonly state: "absent" }
  | { readonly state: "unreadable"; readonly why: "encrypted" | "offline" | "failed"; readonly detail?: string };
export interface HomePort {
  /** 一个文件夹里有什么（一层，不往下走）。 */
  list(folder: HomePath): Promise<FolderListing>;
  /** 按家里的身份拿一份文件。同一个世界里同一个身份只问一次（世界保证）。 */
  open(path: HomePath): Promise<Fetched>;
  /**
   * 往家里放一份新文件（第四十一节第 3 刀续：口岸、提出去用）。只放新的：那个身份上已经有东西 = 不放、回 exists，不覆盖。
   * 没有这一项 = 这个家只读（World.place 回 read-only）。真的实现（同步库、文件夹）是以后接线的事；这一层只定接口。edited by Claude Opus 5.5 2026-11-19
   */
  put?(path: HomePath, bytes: Uint8Array): Promise<Placed>;
}
/** 家放没放进去；不成的为什么。 */
export type Placed =
  | { readonly ok: true }
  | { readonly ok: false; readonly why: "exists" | "read-only" | "offline" | "denied" | "failed"; readonly detail?: string };

// ═════════════ 三种状态和断法 ═════════════

export type BrokenReason =
  | "no-file"          // 地址上没有文件
  | "escapes-home"     // 地址走出了家
  | "bad-address"      // 地址的写法不对，或者来历行没写是哪份文件
  | "unreadable"       // 那份文件读不了：不是工程文件、打不开、加密、没网
  | "no-such-guid"     // 那份文件里没有这个 GUID
  | "kind-mismatch"    // 有，但不是 as 说的那一种
  | "duplicate-guid"   // 那份文件 common 里身份重了
  | "cycle";           // 一级一级跟下去绕回来了
export type AlienState =
  /** 跟到底的那一样；hops = 一路经过的链接（第一个是问的那一个），嵌入的、自己的 = 空。 */
  | { readonly state: "here"; readonly at: Where; readonly hops: readonly Where[]; readonly how: "own" | "link" | "embed" }
  | { readonly state: "pending"; readonly file: HomePath }
  | { readonly state: "broken"; readonly reason: BrokenReason; readonly written: WrittenAddress | null; readonly at: Where | null };

export interface WorldOptions {
  readonly home: HomePort;
  readonly codec: ZipCodec;
  /** 清单里 saved_by 写什么。 */
  readonly savedBy: string;
  readonly devChecks?: boolean;
  /** 交给 ProjectFile（测试要确定的 GUID 就递一个）。 */
  readonly mintGuid?: () => string;
}
export type FileState = "here" | "pending" | "absent" | "unreadable";
export interface FileInfo {
  readonly path: HomePath;
  readonly state: FileState;
  /** 地址从哪儿算起；还没算完 = null。 */
  readonly base: AddressBase | null;
  /** 这一份所在文件夹有几份项目文件（≥ 2 = 门面说不清，定稿 3.1，只标不挑）。 */
  readonly projectFilesHere: number;
  /** 读不了的为什么。 */
  readonly why?: string;
}
export type WorldEvent =
  | { readonly kind: "arrived"; readonly files: readonly HomePath[] }
  | { readonly kind: "edited"; readonly path: HomePath | null };

// ═════════════ 跨文件展开（整棵走一遍）═════════════

export interface WorldObject {
  /** 上一级物体在单子里的下标；根 = -1。 */
  readonly parent: number;
  /** 部件路径：从根往下每一级的部件 GUID（每一级的上下文是上一级到的那份文件）。 */
  readonly path: readonly string[];
  /** 这个物体的部件住在哪份文件（根 = null）。 */
  readonly part: Where | null;
  /** 摆的定义跟到底之后在哪；还没到的、断了的 = null。 */
  readonly definition: Where | null;
  readonly kind: "mesh" | "brep" | "empty" | null;
  /** 4×3 行优先（最后一列平移），米。 */
  readonly matrix: Float64Array;
  /** 藏、锁一路传下来（跨文件照传；层这一刀不跨文件，见施工记录）。 */
  readonly hidden: boolean;
  readonly locked: boolean;
  /** 部件摆的是从别处来的：链接 / 嵌入的状态。自己的定义 = null。 */
  readonly alien: AlienState | null;
  /** 这一样在它上面那条路上已经出现过：照样列出来，不再往下展。 */
  readonly cycle: boolean;
  /** 不往下展的别的原因：部件那一块没装、部件住哪一块说不清（unloaded）；到了物体数的上限（over-budget）。嵌入的照样展（第 3 刀）。 */
  readonly stopped: "unloaded" | "over-budget" | null;
}
export interface WorldExpansion {
  readonly objects: readonly WorldObject[];
  /** 展开时碰到、还没读的文件（调的人 fetch 之后再展开一次）。 */
  readonly wanted: readonly HomePath[];
  /** 没有 pending 的链接。 */
  readonly complete: boolean;
}

interface Slot { state: FileState; base: AddressBase | null; projectFilesHere: number; why?: string; file: ProjectFile | null }
interface ImportFacts { readonly how: string; readonly as: string | null; readonly remote: string; readonly path: string | null; /** 外面那份文件那一行的 GUID（口岸块的身份）。 */ readonly file: string | null }
interface PartFacts { readonly guid: string; readonly of: string; readonly t: number[]; readonly r: Float64Array; readonly s: number[]; readonly hidden: boolean; readonly locked: boolean }

const IDENTITY = (): Float64Array => Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0);
const key = (w: Where): string => `${w.file}\u0000${w.guid}`;
const refuse = (code: Refusal["code"], message: string): Outcome<never> => ({ ok: false, refusal: { code, message } });

export class World {
  readonly root: HomePath;
  private readonly _o: WorldOptions;
  private readonly _slots = new Map<HomePath, Slot>();
  private readonly _asked = new Map<HomePath, Promise<void>>();
  private readonly _lists = new Map<HomePath, Promise<FolderListing>>();
  private readonly _subs = new Set<(e: WorldEvent) => void>();
  private _editable: HomePath | null = null;
  private _actions: FileActions | null = null;

  private constructor(o: WorldOptions, root: HomePath) { this._o = o; this.root = root; }

  /** 开一个世界：先把根读进来。根读不了也开得出来（file(root).state 说为什么），展开是空的。 */
  static async open(o: WorldOptions, root: HomePath): Promise<World> {
    const w = new World(o, root);
    await w.fetch([root]);
    return w;
  }

  // ───────────── 读文件 ─────────────

  /** 把要的文件读进来（同一个身份只问一次家）。这一次真去问了的读完发一次 arrived。 */
  async fetch(paths: readonly HomePath[]): Promise<void> {
    const fresh: HomePath[] = [];
    for (const p of paths) if (!this._asked.has(p)) { fresh.push(p); this._asked.set(p, this._fetchOne(p)); }
    await Promise.all(paths.map((p) => this._asked.get(p)!));
    if (fresh.length) this._emit({ kind: "arrived", files: fresh });
  }
  private async _fetchOne(p: HomePath): Promise<void> {
    const slot: Slot = { state: "pending", base: null, projectFilesHere: 0, file: null };
    this._slots.set(p, slot);
    const [got, base] = await Promise.all([this._o.home.open(p), this._baseOf(p)]);
    slot.base = base.base; slot.projectFilesHere = base.here;
    if (got.state === "absent") { slot.state = "absent"; return; }
    if (got.state === "unreadable") { slot.state = "unreadable"; slot.why = got.detail ? `${got.why}: ${got.detail}` : got.why; return; }
    try {
      const f = await ProjectFile.open(got.source, { codec: this._o.codec, savedBy: this._o.savedBy, devChecks: this._o.devChecks, ...(this._o.mintGuid ? { mintGuid: this._o.mintGuid } : {}) });
      // 锁着的文件不让装块（ProjectFile.load）：先解锁、装完再锁上。装块不是改动（第 66 条），这一下什么都不写。
      f.unlock();
      try {
        await f.load(COMMON_BLOCK);
        for (const b of f.blocks()) if ((b.kind === "parts" || b.kind === "embed") && !b.broken) { try { await f.load(b.id); } catch { /* 读不出的块留着没装：展开到这里标 unloaded */ } }
      } finally { f.lock(); }
      slot.file = f; slot.state = "here";
    } catch (e) { slot.state = "unreadable"; slot.why = `failed: ${(e as Error).message}`; }
  }
  private _list(folder: HomePath): Promise<FolderListing> {
    let l = this._lists.get(folder);
    if (!l) { l = this._o.home.list(folder); this._lists.set(folder, l); }
    return l;
  }
  /** 往上一层一层列，找项目根（定稿 3.2）。 */
  private async _baseOf(file: HomePath): Promise<{ base: AddressBase; here: number }> {
    const roots: HomePath[] = [];
    let complete = true, here = 0, folder = folderOf(file), first = true;
    for (;;) {
      const l = await this._list(folder);
      const n = l.files.filter(isProjectFile).length;
      if (first) here = n;
      if (n > 0) roots.push(folder);
      else if (!l.complete && !roots.length) complete = false;   // 更近的那一层说不准有没有项目文件
      if (folder === "") break;
      folder = folderOf(folder); first = false;
    }
    const base = roots.length ? roots[0] : folderOf(file);
    return { base: { file, base, kind: roots.length ? "project-root" : "own-folder", roots, complete }, here };
  }

  /** 一个文件夹里有什么（同一个文件夹只列一次）。 */
  listFolder(folder: HomePath): Promise<FolderListing> { return this._list(folder); }
  /** 往家里放一份新文件（家的 put）。放成了就忘掉那个文件夹列过的结果，下次重新列。家抛的原样抛。 */
  async place(path: HomePath, bytes: Uint8Array): Promise<Placed> {
    if (!this._o.home.put) return { ok: false, why: "read-only" };
    const r = await this._o.home.put(path, bytes);
    // 放成了：它所在的文件夹、以及往上每一层都重新列（新文件可能带出一个新的子文件夹，上一层的列表里还没有它）。edited by Claude Opus 5.5 2026-11-19
    if (r.ok) for (let d: HomePath = folderOf(path); ; d = folderOf(d)) { this._lists.delete(d); if (d === "") break; }
    return r;
  }
  /** 一份空的新工程文件，选项和这个世界读文件用的一样（口岸、提出去在内存里先编好）。 */
  newFile(): ProjectFile {
    return ProjectFile.create({ codec: this._o.codec, savedBy: this._o.savedBy, devChecks: this._o.devChecks, ...(this._o.mintGuid ? { mintGuid: this._o.mintGuid } : {}) });
  }
  /**
   * 一份文件所在的那个项目（最外面一层项目根）往下所有的模型文件（后缀 .catsup，第 3 刀「帮我找」「谁在用它」用）。
   * 不在任何项目里 = 只有它自己。complete = 往下列的每一层都列全了。
   */
  async projectFiles(of: HomePath): Promise<{ readonly files: readonly HomePath[]; readonly complete: boolean }> {
    await this.fetch([of]);
    const b = this.file(of)!.base!;
    if (b.kind !== "project-root") return { files: [of], complete: b.complete };
    const files: HomePath[] = [];
    let complete = true;
    const walk = async (folder: HomePath): Promise<void> => {
      const l = await this._list(folder);
      if (!l.complete) complete = false;
      for (const f of l.files) if (f.endsWith(MODEL_SUFFIX)) files.push(f);
      for (const d of l.folders) await walk(d);
    };
    await walk(b.roots[b.roots.length - 1]);
    return { files: files.sort(), complete };
  }

  file(path: HomePath): FileInfo | null {
    const s = this._slots.get(path);
    return s ? { path, state: s.state, base: s.base, projectFilesHere: s.projectFilesHere, ...(s.why !== undefined ? { why: s.why } : {}) } : null;
  }
  /** 读到了的那份文件（锁着，除非它是能改的那一份）。没读到 = null。 */
  projectFile(path: HomePath): ProjectFile | null { return this._slots.get(path)?.file ?? null; }

  onChange(cb: (e: WorldEvent) => void): () => void { this._subs.add(cb); return () => { this._subs.delete(cb); }; }
  private _emit(e: WorldEvent): void { for (const cb of [...this._subs]) cb(e); }

  // ───────────── 能改的那一份 ─────────────

  get editable(): HomePath | null { return this._editable; }
  editableFile(): ProjectFile | null { return this._editable === null ? null : this.projectFile(this._editable); }
  /** 能改的那一份上的动作（换能改的那份时换一个；QA-1）。没有能改的 = null。 */
  actions(): FileActions | null { return this._actions; }
  /**
   * 换能改的那一份（null = 全只读）。手上那份有没存的改动（ProjectFile 落定过、还没 markSaved）或开着一步 = 拒 unsaved；
   * 要的那份还没读到 = 拒 pending；家里没有、读不了 = 拒 unreadable。换过去 = 旧的锁上、新的解锁。存盘、撤销都在 editableFile() 上由调的人做。
   */
  async edit(path: HomePath | null): Promise<Outcome<void>> {
    const cur = this._editable;
    if (path === cur) return { ok: true, value: undefined };
    if (cur !== null) {
      const f = this.projectFile(cur)!;
      if (f.doc.openStep) return refuse("unsaved", `${cur} has a step open; commit or cancel it before switching`);
      if (f.doc.isDirty()) return refuse("unsaved", `${cur} has changes that are not saved`);
    }
    let next: ProjectFile | null = null;
    if (path !== null) {
      const s = this._slots.get(path);
      if (!s || s.state === "pending") return refuse("pending", `${path} has not arrived yet; fetch it first`);
      if (s.state !== "here") return refuse("unreadable", `${path} is ${s.state}${s.why ? ` (${s.why})` : ""}`);
      next = s.file!;
    }
    if (cur !== null) this.projectFile(cur)!.lock();
    if (next) next.unlock();
    this._editable = path;
    this._actions = next && path !== null ? new FileActions(next, path) : null;
    this._emit({ kind: "edited", path });
    return { ok: true, value: undefined };
  }

  // ───────────── 跨文件的状态 ─────────────

  /**
   * 一样东西（at.file 里的 at.guid）从哪来、跟到底在哪：自己的资源 = here（how own）；嵌入的 = here（就在这份文件里，how embed）；
   * 链接的 = 照地址去那份文件找 remote_guid，那边也是链接就接着跟（hops 记一路经过的）。
   */
  alien(at: Where): AlienState {
    const seen = new Set<string>();
    const hops: Where[] = [];
    let cur = at, want: string | null = null;
    for (;;) {
      const s = this._slots.get(cur.file);
      if (!s || s.state === "pending") return { state: "pending", file: cur.file };
      const written = hops.length ? this._import(this._slots.get(hops[hops.length - 1].file)!.file!, hops[hops.length - 1].guid)?.path ?? null : null;
      if (s.state === "absent") return { state: "broken", reason: "no-file", written, at: cur };
      if (s.state === "unreadable") return { state: "broken", reason: "unreadable", written, at: cur };
      seen.add(key(cur));
      const f = s.file!, r = f.resolveWhy(cur.guid);
      // 断的两种：这份文件里没有它（没有行、只有占位行）；common 身份重了（数据层的 commonBroken，问谁都答断）
      if (r.kind === null) return { state: "broken", reason: r.why.startsWith(`${cur.guid} has no row`) || r.why.startsWith(`${cur.guid} is only an absent row`) ? "no-such-guid" : "duplicate-guid", written, at: cur };
      const kind = r.kind;
      if (!kind.startsWith("alien:")) {
        if (want !== null && kind !== want) return { state: "broken", reason: "kind-mismatch", written, at: cur };
        return { state: "here", at: cur, hops, how: hops.length ? "link" : "own" };
      }
      const im = this._import(f, cur.guid);
      if (!im) return { state: "broken", reason: "no-such-guid", written, at: cur };
      if (want !== null && im.as !== want) return { state: "broken", reason: "kind-mismatch", written, at: cur };
      if (im.how === "embed") return { state: "here", at: cur, hops, how: "embed" };
      if (im.path === null) return { state: "broken", reason: "bad-address", written: null, at: cur };
      if (!s.base!.complete) return { state: "pending", file: cur.file };
      const ra = resolveAddress(s.base!, im.path);
      if (!ra.ok) return { state: "broken", reason: ra.problem === "escapes-home" ? "escapes-home" : "bad-address", written: im.path, at: cur };
      const next: Where = { file: ra.target, guid: im.remote };
      hops.push(cur);
      if (seen.has(key(next))) return { state: "broken", reason: "cycle", written: im.path, at: next };
      want = im.as; cur = next;
    }
  }
  /** common 里一个 GUID 的来历行（第一行）和它指着的外面的文件的地址。 */
  private _import(f: ProjectFile, guid: string): ImportFacts | null {
    const c = f.doc.block(COMMON_BLOCK)!, E = c.tables.get("entity")!, e = E.rowOf(guid);
    if (e < 0) return null;
    const rs = E.referrersIn(e, "imports", "entity");
    if (!rs.length) return null;
    const I = c.tables.get("imports")!, r = rs[0];
    let path: string | null = null, file: string | null = null;
    if (I.has("file")[r] === 1) {
      const fr = I.col("file")[r], xs = E.referrersIn(fr, "external_file", "entity");
      file = E.guid(fr);
      if (xs.length) path = c.tables.get("external_file")!.text("path", xs[0]);
    }
    return { how: I.text("how", r), as: I.has("as")[r] === 1 ? I.text("as", r) : null, remote: I.guidAt("remote_guid", r), path, file };
  }

  // ───────────── 跨文件展开 ─────────────

  /** 从根文件里的 root 定义往下整棵走一遍。maxObjects 含根，到了就停（那一个标 over-budget）。 */
  expand(root: string, opts: { readonly maxObjects: number }): WorldExpansion {
    const out: WorldObject[] = [];
    const wanted = new Set<HomePath>();
    let complete = true;
    const visit = (parent: number, path: readonly string[], part: Where | null, file: HomePath, guid: string, M: Float64Array, hidden: boolean, locked: boolean, stack: readonly string[]): void => {
      const s = this._slots.get(file);
      let def: Where | null = null, alien: AlienState | null = null, stopped: WorldObject["stopped"] = null;
      if (!s || s.state !== "here") { alien = s && s.state !== "pending" ? { state: "broken", reason: s.state === "absent" ? "no-file" : "unreadable", written: null, at: { file, guid } } : { state: "pending", file }; }
      else {
        const k = s.file!.resolve(guid);
        if (k === "definition") def = { file, guid };
        else {
          alien = this.alien({ file, guid });
          // 嵌入的（第 3 刀）：内容在这份文件的口岸里，照普通定义往下展（种类在口岸块里、部件块挂在口岸下面）
          if (alien.state === "here") { if (alien.how === "embed" || this._slots.get(alien.at.file)!.file!.resolve(alien.at.guid) === "definition") def = alien.at; else alien = { state: "broken", reason: "kind-mismatch", written: null, at: alien.at }; }
        }
      }
      if (alien?.state === "pending") { complete = false; if (!this._asked.has(alien.file)) wanted.add(alien.file); }
      const cycle = def !== null && stack.includes(key(def));
      const me = out.length;
      const kind = def ? this._kindOf(def) : null;
      const parts = def && !cycle && stopped === null ? this._parts(def) : null;
      if (def && !cycle && stopped === null && parts === null) stopped = "unloaded";
      out.push({ parent, path, part, definition: def, kind, matrix: M, hidden, locked, alien, cycle, stopped });
      if (!parts || !def) return;
      const down = [...stack, key(def)];
      for (const p of parts) {
        if (out.length >= opts.maxObjects) { (out[me] as { stopped: WorldObject["stopped"] }).stopped = "over-budget"; return; }
        const C = new Float64Array(12);
        composeChild(M, 0, C, 0, p.r, 0, p.s, p.t, 0);
        visit(me, [...path, p.guid], { file: def.file, guid: p.guid }, def.file, p.of, C, hidden || p.hidden, locked || p.locked, down);
      }
    };
    if (opts.maxObjects >= 1) visit(-1, [], null, this.root, root, IDENTITY(), false, false, []);
    return { objects: out, wanted: [...wanted], complete };
  }
  /** 展开、把碰到的没读的文件读进来、再展开，直到没有新的要读（测试和第一次打开用）。 */
  async expandAll(root: string, opts: { readonly maxObjects: number }): Promise<WorldExpansion> {
    for (;;) {
      const x = this.expand(root, opts);
      if (!x.wanted.length) return x;
      await this.fetch(x.wanted);
    }
  }
  private _kindOf(d: Where): "mesh" | "brep" | "empty" | null {
    const f = this._slots.get(d.file)!.file!;
    // 自己的定义：common 里那一行；嵌入的：它那个口岸块里那一行（口岸没装 = 说不清）
    const im = this._import(f, d.guid);
    const c = im?.how === "embed" && im.file !== null ? f.doc.block(blockId("embed", im.file)) : f.doc.block(COMMON_BLOCK);
    if (!c) return null;
    const E = c.tables.get("entity")!, e = E.rowOf(d.guid);
    const rs = e < 0 ? [] : E.referrersIn(e, "definition", "entity");
    if (!rs.length) return null;
    const k = c.tables.get("definition")!.text("kind", rs[0]);
    return k === "mesh" || k === "brep" || k === "empty" ? k : null;
  }
  /** 一个定义的部件（照行号的先后）；部件那一块没装、住哪一块说不清 = null。 */
  private _parts(d: Where): PartFacts[] | null {
    const f = this._slots.get(d.file)!.file!, home = f.homeOf(d.guid);
    if (home === null) return null;
    const b: Block | undefined = f.doc.block(blockId("parts", home));
    if (!b) return null;
    const E = b.tables.get("entity")!, dr = E.rowOf(d.guid);
    if (dr < 0) return [];
    const P = b.tables.get("part")!, pe = P.col("entity"), of = P.col("of");
    const one = (t: string, e: number): number => { const rs = E.referrersIn(e, t, "entity"); return rs.length ? rs[0] : -1; };
    const out: PartFacts[] = [];
    for (const r of [...E.referrersIn(dr, "part", "in")].sort((x, y) => x - y)) {
      const e = pe[r];
      const t = [0, 0, 0], s = [1, 1, 1], R = Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
      const pr = one("position", e);
      if (pr >= 0) { const T = b.tables.get("position")!, v = T.col("xyz"), k = T.grid("xyz")?.step ?? 1; for (let j = 0; j < 3; j++) t[j] = v[3 * pr + j] * k; }
      const rr = one("rotation", e);
      if (rr >= 0) { const Rt = b.tables.get("rotation")!, ax = Rt.col("axis"); rotation3(ax[3 * rr], ax[3 * rr + 1], ax[3 * rr + 2], Rt.col("angle")[rr], R, 0); }
      const sr = one("scale", e);
      if (sr >= 0) { const v = b.tables.get("scale")!.col("xyz"); for (let j = 0; j < 3; j++) s[j] = v[3 * sr + j]; }
      out.push({ guid: E.guid(e), of: E.guid(of[r]), t, r: R, s, hidden: one("hidden", e) >= 0, locked: one("locked", e) >= 0 });
    }
    return out;
  }
}
