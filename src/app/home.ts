// src/app/home.ts —— 一份文档的家：存、改名、离开、换一份文档的唯一入口。纯模块：不碰 DOM、不碰持久化，全部经 ports 递进来。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 132 件）。提案 = ai-docs/20261202-no-library-home-interface-proposal.md 第五节 5.1；
//   照写歌仓 src/app/home.ts（2026-10-21 Claude Fable 5.1）的做法：家是互斥的几种状态，换家只有一个出口，存 = 回家（一个动作）。
// 无地阶段两种家：硬盘上的一个文件（拿得到句柄）、还没有家。拿不到句柄时的下载不是另一种家：文档仍然是还没有家，每次存 = 出一次下载的面板。
// 接库（上岸表第 137 件）= Home 加一种、HomePorts 加一组库的口、每个动作多一个分支。
// 规矩：
//   · 存 = 回家：硬盘上的文件 = 写回原文件，写之前对一下修改时间，在外面被改过先问；还没有家 = 开保存框（取消 = 到此为止，不改成弹下载）；
//     拿不到句柄 = 出下载的面板，人点了下载或者分享才算存了。
//   · 不悄悄写人硬盘上的文件：这个模块只在 save() 里写。
//   · 新建之后一笔没动 = 没什么可存。
//   · 排字节、写文件出错 = 抛出去（抛之前把钉的那一份放掉）；叫的那一处报给人。
import type { FileHandle } from "./local-file.ts";

export type Home =
  | { readonly kind: "file"; readonly handle: FileHandle; readonly mtime: number | null }   // 硬盘上的一个文件；mtime = 打开时、上次写回时看到的修改时间
  | { readonly kind: "none" };                                                             // 还没有家

/** switch 落到这里 = Home 加了一种、这一处没跟上。 */
export function assertNever(x: never): never { throw new Error("home: non-exhaustive switch: " + JSON.stringify(x)); }

export type SaveOutcome =
  | { readonly k: "blank" }                           // 新建之后一笔没动：没什么可存
  | { readonly k: "written"; readonly name: string }     // 写回了原文件，或者存成了一个新文件
  | { readonly k: "downloaded"; readonly name: string }  // 拿不到句柄：人在下载的面板上点了下载或者分享
  | { readonly k: "locked" }                          // 修改锁锁着：一个字节都没写（上岸表第 134 件）
  | { readonly k: "declined" }                        // 文件在外面被改过，人没让覆盖
  | { readonly k: "cancelled" };                      // 保存框取消了，或者下载的面板关了
export type RenameOutcome = { readonly k: "renamed"; readonly name: string } | { readonly k: "same" } | { readonly k: "fileHome"; readonly name: string };

/** 要写的一份，从钉住到回话。 */
export interface PinnedBytes { bytes(): Promise<Uint8Array>; confirm(): void; discard(): void }

export interface HomePorts {
  readonly file: {
    canPickSave(): boolean;
    pickSave(suggestedName: string): Promise<FileHandle | null>;
    writeTo(h: FileHandle, bytes: Uint8Array): Promise<void>;
    mtime(h: FileHandle): Promise<number | null>;
    isStale(seen: number | null, now: number | null): boolean;
  };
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
  /** 存 = 回家。要在人的手势里叫。 */
  save(): Promise<SaveOutcome>;
  /** 改名：硬盘上的文件改不了（去文件管理器里改）；还没有家 = 改下次存的名字。 */
  rename(raw: string): RenameOutcome;
  /** 离开这一份（新建、打开别的）：改过没存先问。true = 可以离开。 */
  leave(what: string): Promise<boolean>;
}

/** 文件名里不许有的字去掉。 */
const fileSafe = (s: string): string => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim();

export function createHome(init: { readonly home: Home; readonly name: string }, ports: HomePorts): HomeKeeper {
  let home: Home = init.home, name = init.name;
  const bare = (fileName: string): string => (fileName.toLowerCase().endsWith(ports.suffix) ? fileName.slice(0, -ports.suffix.length) : fileName);
  /** 换家的唯一出口。 */
  function setHome(next: Home): void {
    const prev = home;
    home = next;
    if (prev.kind !== next.kind || (prev.kind === "file" && next.kind === "file" && prev.handle !== next.handle)) ports.onHome(prev, next);
  }
  function setName(n: string): void { if (n === name) return; name = n; ports.onName(); }
  /** 钉一份、排成字节、交给 write；出错 = 放掉钉的那一份再抛。写成了不在这里回话（叫的人定什么时候算写成）。 */
  async function pinned<T>(use: (bytes: Uint8Array) => Promise<T>): Promise<{ pin: PinnedBytes; value: T }> {
    const pin = ports.pin();
    try { return { pin, value: await use(await pin.bytes()) }; }
    catch (e) { pin.discard(); throw e; }
  }

  async function save(): Promise<SaveOutcome> {
    const h = home;
    if (h.kind === "none" && ports.blank()) return { k: "blank" };
    if (h.kind !== "none" && ports.locked?.()) return { k: "locked" };
    switch (h.kind) {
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

  function rename(raw: string): RenameOutcome {
    const h = home;
    switch (h.kind) {
      case "file": return { k: "fileHome", name: h.handle.name };
      case "none": { const s = fileSafe(bare(raw)); if (!s || s === name) return { k: "same" }; setName(s); return { k: "renamed", name: s }; }
      default: return assertNever(h);
    }
  }

  return {
    get home() { return home; },
    fileName: () => (home.kind === "file" ? home.handle.name : name + ports.suffix),
    load(h, n) { setHome(h); setName(h.kind === "file" ? bare(h.handle.name) : n); },
    save, rename,
    leave: (what) => (ports.dirty() ? ports.ask.discard(what) : Promise.resolve(true)),
  };
}
