// src/app/home.ts —— 一份文档的家：存、改名、离开、换一份文档的唯一入口。纯模块：不碰 DOM、不碰持久化，全部经 ports 递进来。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 132 件）。提案 = ai-docs/20261202-no-library-home-interface-proposal.md 第五节 5.1；
//   照写歌仓 src/app/home.ts（2026-10-21 Claude Fable 5.1）的做法：家是互斥的几种状态，换家只有一个出口，存 = 回家（一个动作）。
// 三种家（edited by Claude Fable 5.2 2026-12-09，上岸表第 137 件「接库」）：
//   · 图库里的一份（library）：身份 = 同步库里的身份（`夹/名.catsup`）；字节经 ports.library 写进同步库（先落本机，能传就顺手传）。
//   · 硬盘上的一个文件（file，拿得到句柄）。
//   · 还没有家（none）。拿不到句柄时的下载不是另一种家：文档仍然是还没有家，每次存 = 出一次下载的面板。
//     pendingFolder 不是 null = 挂着图库时新建出来的：等着安家，改了第一笔就存进图库的这个夹（照写歌、老三维的做法：空白的不落盘）。
// 规矩：
//   · 存 = 回家：图库里的 = 写进同步库；硬盘上的文件 = 写回原文件，写之前对一下修改时间，在外面被改过先问；
//     还没有家 = 挂着图库就存进图库现在开着的夹，没挂 = 开保存框（取消 = 到此为止，不改成弹下载），拿不到句柄 = 出下载的面板，人点了下载或者分享才算存了。
//   · 不悄悄写人硬盘上的文件：硬盘上的文件只在人按存的那一下写。图库里的一份由文档的生命周期照节律叫 save({ implicit: true })（自动保存）。
//   · 新建之后一笔没动 = 没什么可存。
//   · 换家只有 setHome 一个出口：离开图库里的一份、换成图库里的另一份，都在这里告诉同步库「现在开着的是谁」（ports.library.active），
//     不然自动保存会把新文档的字节写进上一份的身份（写歌 2026-10-21 修过的毛病）。
//   · 排字节、写文件出错 = 抛出去（抛之前把钉的那一份放掉）；叫的那一处报给人。
import type { FileHandle } from "./local-file.ts";

export type Home =
  | { readonly kind: "library"; readonly identifier: string }                              // 图库里的一份
  | { readonly kind: "file"; readonly handle: FileHandle; readonly mtime: number | null }   // 硬盘上的一个文件；mtime = 打开时、上次写回时看到的修改时间
  | { readonly kind: "none"; readonly pendingFolder?: string | null };                      // 还没有家；pendingFolder = 等着安家进图库的哪个夹

/** switch 落到这里 = Home 加了一种、这一处没跟上。 */
export function assertNever(x: never): never { throw new Error("home: non-exhaustive switch: " + JSON.stringify(x)); }

export type SaveOutcome =
  | { readonly k: "blank" }                           // 新建之后一笔没动：没什么可存
  | { readonly k: "written"; readonly name: string }     // 写回了原文件，或者存成了一个新文件
  | { readonly k: "stored"; readonly name: string; readonly pushed: boolean; /** 没传上去的原因（同步库说的）。 */ readonly why?: string; /** 这一下是第一次进图库。 */ readonly born?: true }   // 存进了图库（本机一定落了）
  | { readonly k: "tookCloud"; readonly name: string }   // 存的时候撞上云端的新版本，人在同步库的面里选了「云端覆盖本地」：本机那一份已经换成云端的，内存里这一份要整份重读
  | { readonly k: "downloaded"; readonly name: string }  // 拿不到句柄：人在下载的面板上点了下载或者分享
  | { readonly k: "locked" }                          // 修改锁锁着：一个字节都没写（上岸表第 134 件）
  | { readonly k: "declined" }                        // 文件在外面被改过，人没让覆盖
  | { readonly k: "cancelled" };                      // 保存框取消了，或者下载的面板关了
export type RenameOutcome =
  | { readonly k: "renamed"; readonly name: string; /** 图库里：云端旧名字的那一份留着。 */ readonly oldKept?: boolean }
  | { readonly k: "same" }
  | { readonly k: "fileHome"; readonly name: string }
  | { readonly k: "taken" }        // 图库里：新名字被占着，没改
  | { readonly k: "cancelled" };   // 图库里：同步库问「云端旧的那一份怎么办」时人选了取消

/** 要写的一份，从钉住到回话。 */
export interface PinnedBytes { bytes(): Promise<Uint8Array>; confirm(): void; discard(): void }

/** 同步库那一侧的口（接库：上岸表第 137 件）。家只知道这几样，不认识同步库。 */
export interface LibraryPorts {
  /** 现在挂着图库没有（登录了网盘，或者选了本地文件夹）。 */
  attached(): boolean;
  /** 图库现在开着的夹（"" = 最外面）：新的东西放这里。 */
  folder(): string;
  /** 夹和不带后缀的名字拼成身份；从身份里取不带后缀的名字。 */
  join(folder: string, stem: string): string;
  stemOf(identifier: string): string;
  /** 这个身份被占着没有（本机或者云端）。 */
  occupied(identifier: string): Promise<boolean>;
  /** 写进同步库：本机一定落（落不了 = 抛）。create = 这个身份的第一次写（撞名不覆盖）；implicit = 自动保存（撞上云端的新版本不弹面，留给人处理）；
   *  push = 这一下要不要顺手传（能不能传由同步库那一侧定）。tookCloud = 人在面里选了「云端覆盖本地」。 */
  write(identifier: string, bytes: Uint8Array, o: { readonly create: boolean; readonly implicit: boolean; readonly push: boolean }): Promise<{ readonly pushed: boolean; readonly why?: string; readonly tookCloud?: boolean }>;
  /** 改身份（撞名不覆盖）。 */
  rename(from: string, to: string): Promise<{ readonly ok: true; readonly oldKept?: boolean } | { readonly ok: false; readonly why: "taken" | "cancelled" }>;
  /** 开着的换了：现在开着的是图库里的哪一份（null = 不是图库里的）。 */
  active(identifier: string | null): void;
}

export interface HomePorts {
  readonly file: {
    canPickSave(): boolean;
    pickSave(suggestedName: string): Promise<FileHandle | null>;
    writeTo(h: FileHandle, bytes: Uint8Array): Promise<void>;
    mtime(h: FileHandle): Promise<number | null>;
    isStale(seen: number | null, now: number | null): boolean;
  };
  /** 同步库的口。不给 = 这一页没有图库。 */
  readonly library?: LibraryPorts;
  /** 钉一份要写的。 */
  pin(): PinnedBytes;
  /** 改过没存。 */
  dirty(): boolean;
  /** 新建之后一笔没动。 */
  blank(): boolean;
  /** 修改锁锁着没有（上岸表第 134 件）。不给 = 不锁。还没有家的不归锁管。 */
  locked?(): boolean;
  /** 新文档刚存成了硬盘上的一个文件：这个句柄生来解着（上岸表第 134 件）。在把家换成它之前、同一个同步段里叫。 */
  onFileBorn?(h: FileHandle): void;
  /** 文件名的后缀（".catsup"）。 */
  readonly suffix: string;
  /** 撞名时加在名字后面的短码（四位十六进制）。 */
  fresh?(): string;
  readonly ask: {
    /** 改过没存，要离开：true = 丢掉继续。 */
    discard(what: string): Promise<boolean>;
    /** 文件在外面被改过：true = 照样覆盖。 */
    overwriteStale(fileName: string): Promise<boolean>;
    /** 拿不到句柄：出下载的面板。true = 人点了下载或者分享；false = 关了。 */
    download(bytes: Uint8Array, fileName: string): Promise<boolean>;
  };
  /** 存成了。 */
  onSaved(): void;
  /** 家换了。 */
  onHome(prev: Home, next: Home): void;
  /** 名字换了。 */
  onName(): void;
}

export interface HomeKeeper {
  readonly home: Home;
  /** 带后缀的文件名（硬盘上的文件 = 句柄的名字）。 */
  fileName(): string;
  /** 换一份文档：整个家换掉。换家只有这一个口。name = 不带后缀的名字（还没有家时下次存用它）。 */
  load(home: Home, name: string): void;
  /** 存 = 回家。人按的要在人的手势里叫；implicit = 自动保存（只对图库里的一份有意义）；push = false = 只落本机。 */
  save(o?: { readonly implicit?: boolean; readonly push?: boolean }): Promise<SaveOutcome>;
  /** 存进图库的这个夹（还没有家的、硬盘上的文件都可以；已经在图库里 = 照常存）。名字沿用，撞名加短码。 */
  intoLibrary(folder: string, o?: { readonly implicit?: boolean }): Promise<SaveOutcome>;
  /** 改名：硬盘上的文件改不了（去文件管理器里改）；还没有家 = 改下次存的名字；图库里的 = 改身份（撞名不覆盖）。 */
  rename(raw: string): Promise<RenameOutcome>;
  /** 离开这一份（新建、打开别的）：图库里的先存（自动保存的东西没什么可丢）；别的改过没存先问。true = 可以离开。 */
  leave(what: string): Promise<boolean>;
  /** 图库里的这一份在图库那一头被挪了、改了名：换成新的身份。不在图库里、不是这一份 = 什么都不做。 */
  moved(from: string, to: string): void;
  /** 放下图库里的身份（这一份在图库那一头进了回收站、退出了登录）→ 还没有家。不在图库里 = 什么都不做。 */
  release(): void;
}

/** 文件名里不许有的字去掉。 */
const fileSafe = (s: string): string => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim();

export function createHome(init: { readonly home: Home; readonly name: string }, ports: HomePorts): HomeKeeper {
  let home: Home = init.home, name = init.name;
  const lib = ports.library;
  const bare = (fileName: string): string => (fileName.toLowerCase().endsWith(ports.suffix) ? fileName.slice(0, -ports.suffix.length) : fileName);
  const same = (a: Home, b: Home): boolean =>
    a.kind === "library" ? b.kind === "library" && a.identifier === b.identifier
    : a.kind === "file" ? b.kind === "file" && a.handle === b.handle
    : b.kind === "none";
  /** 换家的唯一出口。 */
  function setHome(next: Home): void {
    const prev = home;
    home = next;
    if (same(prev, next)) return;
    if (prev.kind === "library" || next.kind === "library") lib?.active(next.kind === "library" ? next.identifier : null);
    ports.onHome(prev, next);
  }
  function setName(n: string): void { if (n === name) return; name = n; ports.onName(); }
  /** 钉一份、排成字节、交给 write；出错 = 放掉钉的那一份再抛。写成了不在这里回话（叫的人定什么时候算写成）。 */
  async function pinned<T>(use: (bytes: Uint8Array) => Promise<T>): Promise<{ pin: PinnedBytes; value: T }> {
    const pin = ports.pin();
    try { return { pin, value: await use(await pin.bytes()) }; }
    catch (e) { pin.discard(); throw e; }
  }
  /** 给新进图库的这一份定身份：名字沿用，撞名加短码（不加序号）。 */
  async function mint(l: LibraryPorts, folder: string): Promise<string> {
    let id = l.join(folder, name);
    for (let n = 0; n < 50 && (await l.occupied(id)); n++) id = l.join(folder, `${name}-${ports.fresh?.() ?? String(n + 2)}`);
    return id;
  }
  async function storeAt(l: LibraryPorts, identifier: string, o: { create: boolean; implicit: boolean; push: boolean }, from: Home): Promise<SaveOutcome> {
    const fileName = l.stemOf(identifier) + ports.suffix;
    const { pin, value: w } = await pinned((b) => l.write(identifier, b, o));
    if (w.tookCloud) { pin.discard(); return { k: "tookCloud", name: fileName }; }
    pin.confirm();
    if (home === from) {   // 写的间隙没换家才记（换了家 = 别把别人的家改成这个身份）
      if (o.create) { setHome({ kind: "library", identifier }); setName(l.stemOf(identifier)); }
      ports.onSaved();
    }
    return { k: "stored", name: fileName, pushed: w.pushed, ...(w.why !== undefined ? { why: w.why } : {}), ...(o.create ? { born: true as const } : {}) };
  }
  async function intoLibrary(folder: string, o: { implicit?: boolean } = {}): Promise<SaveOutcome> {
    const h = home;
    if (!lib || !lib.attached()) throw new Error("home: no library is attached");
    if (h.kind === "library") return storeAt(lib, h.identifier, { create: false, implicit: !!o.implicit, push: true }, h);
    if (h.kind === "none" && ports.blank()) return { k: "blank" };
    return storeAt(lib, await mint(lib, folder), { create: true, implicit: !!o.implicit, push: true }, h);
  }

  async function save(o: { implicit?: boolean; push?: boolean } = {}): Promise<SaveOutcome> {
    const h = home;
    if (h.kind === "none" && ports.blank()) return { k: "blank" };
    if (h.kind !== "none" && ports.locked?.()) return { k: "locked" };
    switch (h.kind) {
      case "library": {
        if (!lib) throw new Error("home: a library home without library ports");
        return storeAt(lib, h.identifier, { create: false, implicit: !!o.implicit, push: o.push !== false }, h);
      }
      case "file": {
        const now = await ports.file.mtime(h.handle);
        if (ports.file.isStale(h.mtime, now) && !(await ports.ask.overwriteStale(h.handle.name))) return { k: "declined" };
        const { pin } = await pinned((b) => ports.file.writeTo(h.handle, b));
        pin.confirm();
        if (home === h) home = { kind: "file", handle: h.handle, mtime: await ports.file.mtime(h.handle) };
        ports.onSaved();
        return { k: "written", name: h.handle.name };
      }
      case "none": {
        if (lib?.attached()) return intoLibrary(h.pendingFolder ?? lib.folder(), { implicit: !!o.implicit });   // 挂着图库：存 = 存进图库
        if (ports.file.canPickSave()) {
          const handle = await ports.file.pickSave(name + ports.suffix);   // 先开保存框（在手势里），再排字节
          if (!handle) return { k: "cancelled" };
          const { pin } = await pinned((b) => ports.file.writeTo(handle, b));
          const mtime = await ports.file.mtime(handle);
          pin.confirm();
          ports.onFileBorn?.(handle);
          setHome({ kind: "file", handle, mtime });
          setName(bare(handle.name) || name);
          ports.onSaved();
          return { k: "written", name: handle.name };
        }
        const fileName = name + ports.suffix;
        const { pin, value: took } = await pinned((b) => ports.ask.download(b, fileName));
        if (!took) { pin.discard(); return { k: "cancelled" }; }
        pin.confirm();
        ports.onSaved();
        return { k: "downloaded", name: fileName };
      }
      default: return assertNever(h);
    }
  }

  async function rename(raw: string): Promise<RenameOutcome> {
    const h = home, s = fileSafe(bare(raw));
    switch (h.kind) {
      case "file": return { k: "fileHome", name: h.handle.name };
      case "none": { if (!s || s === name) return { k: "same" }; setName(s); return { k: "renamed", name: s }; }
      case "library": {
        if (!lib) throw new Error("home: a library home without library ports");
        if (!s || s === lib.stemOf(h.identifier)) return { k: "same" };
        const slash = h.identifier.lastIndexOf("/"), to = lib.join(slash < 0 ? "" : h.identifier.slice(0, slash), s);
        const r = await lib.rename(h.identifier, to);
        if (!r.ok) return { k: r.why };
        if (home === h) { setHome({ kind: "library", identifier: to }); setName(s); }
        return { k: "renamed", name: s, ...(r.oldKept ? { oldKept: true } : {}) };
      }
      default: return assertNever(h);
    }
  }

  async function leave(what: string): Promise<boolean> {
    if (!ports.dirty()) return true;
    if (home.kind !== "library") return ports.ask.discard(what);
    // 图库里的：自动保存的东西没什么可丢，先存再走。存不成（本机落不了）= 和别的家一样问人
    try { const r = await save({ implicit: true }); if (r.k === "stored") return true; }
    catch { /* 落到下面问人 */ }
    return ports.ask.discard(what);
  }

  return {
    get home() { return home; },
    fileName: () => (home.kind === "file" ? home.handle.name : name + ports.suffix),
    load(h, n) { setHome(h); setName(h.kind === "file" ? bare(h.handle.name) : h.kind === "library" && lib ? lib.stemOf(h.identifier) : n); },
    save, intoLibrary, rename, leave,
    moved(from, to) { if (home.kind === "library" && home.identifier === from && lib) { setHome({ kind: "library", identifier: to }); setName(lib.stemOf(to)); } },
    release() { if (home.kind === "library") setHome({ kind: "none" }); },
  };
}
