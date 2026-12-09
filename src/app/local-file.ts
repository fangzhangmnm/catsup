// src/app/local-file.ts —— 浏览器的文件接口：选文件打开、问存到哪、写回原文件、拖进来、装成 PWA 之后双击打开。只有浏览器的 API。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 132 件）。照写歌仓 src/app/doc-file.ts（2026-10-07 Claude Opus 5.5 / Claude Fable 5.1）搬的，做法没变：
//   桌面 Chromium 有 File System Access（showOpenFilePicker / showSaveFilePicker）→ 拿得到句柄，存 = 写回原文件；
//   iPad、Safari、被套在别人页面里 → 拿不到句柄：打开 = 选文件（<input type=file>），存 = 交给叫的人出下载的面板。
//   写回之前对一下文件的修改时间（mtime / isStale）：没有 etag，修改时间是不花钱的新鲜度检查。
//   只在人的手势里叫（系统的选文件面板要手势）。不碰同步库、IndexedDB、localStorage。
// 「被套在别人页面里没有」只问部署方式的叶子文件 src/deployment.ts。
import { embedded } from "../deployment.ts";
import { DOC_EXT } from "../config.ts";

// 句柄和拿到手的一个文件的样子由文档的生命周期这一家声明（上岸表第 168 件），这里照着实现。
import type { FileHandle, Picked, Writable } from "../systems/document-lifecycle/ports.ts";
export type { FileHandle, Picked, Writable };

const TYPES = [{ description: "CatsUp 模型（.catsup）", accept: { "application/x-catsup": [DOC_EXT] } }];
/** 打开时多认加密的副本（.catsup.zip）。 */
const OPEN_TYPES = [...TYPES, { description: "加密的 CatsUp 模型（.catsup.zip）", accept: { "application/zip": [".zip"] } }];
/** 认不认这个文件名（打开、拖进来、双击都看它）。 */
/** 认的文件：.catsup，和加密的副本 .catsup.zip（导出加密的副本时的名字，7-Zip 认得；2026-12-09 加密那一件）。 */
export const accepts = (name: string): boolean => { const n = name.toLowerCase(); return n.endsWith(DOC_EXT) || n.endsWith(`${DOC_EXT}.zip`); };
type G = { showOpenFilePicker?: (o: unknown) => Promise<FileHandle[]>; showSaveFilePicker?: (o: unknown) => Promise<FileHandle> };
const g = globalThis as unknown as G;
export const canPickOpen = (): boolean => !embedded() && typeof g.showOpenFilePicker === "function";
export const canPickSave = (): boolean => !embedded() && typeof g.showSaveFilePicker === "function";
const aborted = (e: unknown): boolean => (e as { name?: string }).name === "AbortError";

async function fromFile(f: File, handle: FileHandle | null): Promise<Picked> {
  return { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), handle, mtime: f.lastModified };
}

/** 选文件的 input 还没回话的那一次（交回 null = 当成取消）。 */
let pendingInput: ((p: Picked | null) => void) | null = null;
/** 选一个文件打开。null = 人取消了（取消就到此为止，不改成再弹一个选文件的框）。 */
export async function pickOpen(): Promise<Picked | null> {
  if (canPickOpen()) {
    let hs: FileHandle[];
    try { hs = await g.showOpenFilePicker!({ types: OPEN_TYPES, multiple: false, excludeAcceptAllOption: false }); }
    catch (e) { if (aborted(e)) return null; throw e; }
    return readHandle(hs[0]!);
  }
  // 拿不到句柄：选文件。人取消了 = input 的 cancel 事件（没有这个事件的老浏览器什么都不说）；
  //   所以再叫一次 pickOpen 时，上一次还没回话的当成取消了（不然等它的那一处永远等下去）。
  pendingInput?.(null);
  return new Promise((resolve, reject) => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = `${DOC_EXT},.zip`; inp.hidden = true;
    const done = (p: Picked | null): void => { if (pendingInput === done) pendingInput = null; inp.remove(); resolve(p); };
    pendingInput = done;
    inp.addEventListener("change", async () => {
      const f = inp.files?.[0];
      if (!f) { done(null); return; }
      try { done(await fromFile(f, null)); } catch (e) { if (pendingInput === done) pendingInput = null; inp.remove(); reject(e); }
    }, { once: true });
    inp.addEventListener("cancel", () => done(null), { once: true });
    document.body.append(inp);
    inp.click();
  });
}
/** 读一个句柄（选的、拖的、双击的都走这里）。 */
export async function readHandle(h: FileHandle): Promise<Picked> { return fromFile(await h.getFile(), h); }

/** 问人存到哪。null = 人取消了。先问 canPickSave()；要在人的手势里叫。 */
export async function pickSave(suggestedName: string): Promise<FileHandle | null> {
  try { return await g.showSaveFilePicker!({ suggestedName, types: TYPES }); }
  catch (e) { if (aborted(e)) return null; throw e; }
}
/** 把字节写进这个文件（整份覆盖；浏览器先写临时文件，close 时换上去）。 */
export async function writeTo(h: FileHandle, bytes: Uint8Array): Promise<void> {
  const w = await h.createWritable();
  await w.write(bytes as unknown as BlobPart);
  await w.close();
}
/** 句柄现在的修改时间。读不到 = null。 */
export async function mtime(h: FileHandle): Promise<number | null> {
  try { return (await h.getFile()).lastModified; } catch { return null; }
}
/** 上次看到的和现在的都知道、而且不一样 = 文件在外面被改过。有一边不知道 = 不算。 */
export const isStale = (seen: number | null, now: number | null): boolean => seen != null && now != null && seen !== now;

/** 拖进来的文件：必须在 drop 事件里同步叫（事件返回之后 dataTransfer.items 就空了）；读字节在 fromGrab 里。只认第一个认得的文件；没有 = null。 */
export interface Grab { file: File; handle: Promise<FileHandle | null> }
export function grabDrop(dt: DataTransfer): Grab | null {
  type Item = DataTransferItem & { getAsFileSystemHandle?: () => Promise<({ kind: string } & FileHandle) | null> };
  for (const it of [...(dt.items ?? [])] as Item[]) {
    if (it.kind !== "file") continue;
    const file = it.getAsFile();
    if (!file || !accepts(file.name)) continue;
    const handle = it.getAsFileSystemHandle && !embedded()
      ? it.getAsFileSystemHandle().then((h) => (h && h.kind === "file" ? h : null), () => null)
      : Promise.resolve(null);
    return { file, handle };
  }
  for (const file of [...(dt.files ?? [])]) if (accepts(file.name)) return { file, handle: Promise.resolve(null) };
  return null;
}
export async function fromGrab(gr: Grab): Promise<Picked> { return fromFile(gr.file, await gr.handle); }

/** 装成 PWA 之后双击 .catsup 打开（manifest 的 file_handlers）。没装、不支持 = 什么都不做。 */
export function consumeLaunchFiles(cb: (h: FileHandle) => void): void {
  const lq = (globalThis as unknown as { launchQueue?: { setConsumer(f: (p: { files?: unknown[] }) => void): void } }).launchQueue;
  if (!lq) return;
  lq.setConsumer((p) => { for (const f of p.files ?? []) { const h = f as FileHandle; if (accepts(h.name)) cb(h); } });
}
