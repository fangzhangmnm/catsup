// src/systems/document-lifecycle/ports.ts —— 文档的生命周期这一家向装它的那一方要的两样东西的窄的样子：一个文件的句柄、崩溃影子的库。
// created 2026-12-09 by Claude Fable 5.2（上岸表第 168 件：文档的生命周期立成系统层的一家；提案 ai-docs/20261209-document-lifecycle-system-proposal.md）。
// 这一家不 import app 壳：浏览器的文件接口（src/app/local-file.ts）、IndexedDB 里的崩溃影子的库（src/app/crash-store.ts）照这里的样子实现，
// Node.js 里换一组实现（上岸表第 169 件，无头骑士）。这里只有类型。

/** 往一个文件里写。 */
export interface Writable { write(data: BlobPart): Promise<void>; close(): Promise<void> }
/** 硬盘上的一个文件的句柄：名字、读、写。浏览器里 = FileSystemFileHandle 用到的那三样。 */
export interface FileHandle { name: string; getFile(): Promise<File>; createWritable(): Promise<Writable> }
/** 拿到手的一个文件：字节、句柄（拿不到 = null）、打开那一刻的修改时间。 */
export interface Picked { name: string; bytes: Uint8Array; handle: FileHandle | null; mtime: number | null }

/** 行李牌：崩溃影子的库里一帧的名字，一份开着的文档一张。 */
export type LuggageTag = string;
/** 一帧上写的几样（不含字节）。 */
export interface CrashFrameMeta {
  state: "crash" | "pending-adoption";
  /** 给恢复的提示看的名字，不是身份。 */
  name: string;
  /** 拍的时刻（毫秒）。 */
  at: number;
  homeKind: "file" | "transient";
}
/** 崩溃影子的库里这一家用到的四个口。 */
export interface CrashStore {
  /** 同一张行李牌覆盖写，只留一帧。 */
  put(tag: LuggageTag, bytes: Blob, meta: CrashFrameMeta): Promise<void>;
  /** 人明说丢掉、存成了：删。 */
  discard(tag: LuggageTag): Promise<void>;
  /** 开机：留下来的每一帧上写的几样，新的在前。 */
  listAtBoot(): Promise<(CrashFrameMeta & { tag: LuggageTag })[]>;
  /** 取走一帧（取和删是一下）。不在了 = null。 */
  adopt(tag: LuggageTag): Promise<Blob | null>;
}
