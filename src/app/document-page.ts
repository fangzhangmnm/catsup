// src/app/document-page.ts —— 文档的生命周期接到网页上：问人的对话框、浏览器的文件接口、压缩、拖进来、关页的挽留框、装成 PWA 之后双击打开。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 132 件）。文档的生命周期本身（规矩）在 src/systems/document-lifecycle/document-lifecycle.ts，不碰 DOM；这里只有接线和给人看的话。
// 总接线 src/app/boot.ts 只叫 mountDocumentPage 一次，递进来四样只有总接线知道的：怎么建文档、新文档里放什么、一份文档能不能装、怎么装和怎么收。
// 给人看的话：
//   · 拿不到句柄时的下载面板照写歌的做法（提案第三节）：一行「文件名 · 大小。下载或分享到『文件』里；以后从菜单『打开』」，钮 = 分享（触屏设备、能分享文件时才有）、下载、关。
//   · 整份拒开、丢掉就能开的：先一段人话，下面照原样列每一条（包里的路径：原因）。
//   · 上一个大版本存的：说明要转换什么，「转换并打开」「不打开」。
//   · 带着的单子（读不了的数据）2026-12-10 搬进大纲窗的一页（src/user-space/interaction/lists/carried.ts），这里不再有面板。
//   · 关页：改过没存 = 浏览器的挽留框。不写家。
//   · 崩溃影子（上岸表第 135 件）：规矩在 src/systems/document-lifecycle/crash-shadow.ts，这里只接三样浏览器的东西——
//     一秒一次的钟和「页面到后台了」；行李牌拿在这一页手里（Web Locks：页面崩了、关了浏览器自己放，所以别的窗口里开着的文档的帧不会被当成上次留下来的）；
//     开机时上次留下来的帧，一次一条、不挡画面地问：恢复、丢弃、这次不管（点 × 也是这次不管）。
import { englishUI, uiText } from "../controller/ui-language.ts";
import { APP_VERSION } from "../version.ts";
import { CRASH_DB_NAME, DOC_EXT, defaultDocName, downloadStamp, hex4 } from "../config.ts";
import { crashStore, mintLuggageTag } from "./crash-store.ts";
import type { ShadowPorts } from "../systems/document-lifecycle/crash-shadow.ts";
import { showNotice } from "./ui/notice.ts";
import { initSheets, openChoiceSheet, openConfirmSheet, openInputSheet } from "./ui/sheets.ts";
import { deliverFile, downloadFile, preferShare } from "./share-or-download.ts";
import { streamZipCodec } from "./zip-codec.ts";
import * as localFile from "./local-file.ts";
import { openDocumentLifecycle, type DocumentLifecycle, type Leftover, type LifecycleDeps, type LifecycleDocument } from "../systems/document-lifecycle/document-lifecycle.ts";
import type { Problem } from "../systems/document-lifecycle/document-file.ts";

/** 列给人看最多几条；多的说还有几条。 */
const MAX_LINES = 12;
const listOf = (ps: readonly Problem[]): string => {
  const lines = ps.slice(0, MAX_LINES).map((p) => `${p.at}${uiText("：", ": ")}${p.reason}`);
  if (ps.length > MAX_LINES) lines.push(uiText(`……还有 ${ps.length - MAX_LINES} 条`, `…and ${ps.length - MAX_LINES} more`));
  return lines.join("\n");
};
const sizeOf = (n: number): string => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const fileOf = (bytes: Uint8Array, name: string): File => new File([bytes as unknown as BlobPart], name, { type: "application/x-catsup" });

/** 下载的面板。true = 人点了下载或者分享；false = 关了。 */
async function offerDownload(bytes: Uint8Array, name: string): Promise<boolean> {
  const f = fileOf(bytes, name), nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  /** 分享要在点的那一下同步叫起，结果在这里等。 */
  let shared: Promise<boolean> | null = null;
  const share = (): void => {
    shared = navigator.share({ title: name, files: [f] }).then(() => true, (e) => {
      if (e instanceof Error && e.name === "AbortError") return false;   // 人在系统的分享面板上取消了
      downloadFile(f);                                                    // 系统不让分享 = 改成下载
      return true;
    });
  };
  const canShare = preferShare() && !!nav.canShare?.({ files: [f] });
  const pick = await openChoiceSheet<"share" | "download">((englishUI ? `Save as ${DOC_EXT}` : `存成 ${DOC_EXT}`), (englishUI ? `${name} · ${sizeOf(bytes.length)}. Download or share to Files. Choose Open from the menu to resume.` : `${name} · ${sizeOf(bytes.length)}。下载或分享到「文件」里；以后从菜单「打开」。`), [
    ...(canShare ? [{ label: uiText("分享", "Share"), value: "share" as const, onPick: share }] : []),
    { label: uiText("下载", "Download"), value: "download" as const, primary: true, onPick: () => downloadFile(f) },
  ]);
  if (pick === null) return false;
  return pick === "share" ? await shared! : true;
}

const ask: LifecycleDeps<LifecycleDocument>["ask"] = {
  discard: (what) => openConfirmSheet(uiText("改过还没存", "Unsaved changes"), (englishUI ? `${what} will discard unsaved changes.` : `${what}的话，没存的改动会丢掉。`), { okLabel: uiText("丢掉，继续", "Discard and continue"), cancelLabel: uiText("回去", "Go back"), danger: true }),
  // 图库里的一份存不进本机（同步库落不了盘）时也走这一句
  overwriteStale: (fileName) => openConfirmSheet(uiText("文件在外面被改过", "File changed on disk"), englishUI ? `${fileName} was modified elsewhere. Overwrite those changes?` : `${fileName} 在这里打开之后被别的程序改过。照样存 = 用现在的样子盖掉它。`, { okLabel: uiText("盖掉", "Overwrite"), cancelLabel: uiText("不存", "Don’t save"), danger: true }),
  download: offerDownload,
  droppable: (fileName, problems) => openConfirmSheet((englishUI ? `Unsupported data in ${fileName}` : `${fileName} 里有读不懂的东西`),
    englishUI ? `These items cannot be read. They will be dropped on save. Your original file is unchanged until you save.\n\n${listOf(problems)}` : `下面这些读不懂。丢掉它们就能打开；丢掉的东西在下次存的时候才从文件里拿掉，不存 = 文件不变。\n\n${listOf(problems)}`, { okLabel: uiText("丢掉这些，打开", "Discard and open"), cancelLabel: uiText("不打开", "Cancel"), warning: true }),
  // 上一个大版本存的（列的默认值工单第 2 刀，2026-12-17 Claude Opus 5.5）：一次打开合成一个框
  convert: (fileName, says) => openConfirmSheet(uiText("打开要先转换格式", "Convert this project?"), englishUI ? `${fileName} needs conversion before opening. Only the in-memory copy changes. Saving in the new format may prevent older versions from reading the file.\n\n${says.join("\n\n")}` : `${fileName} 是上一个大版本存的，打开要把它转换成这一版的格式：\n\n${says.join("\n\n")}\n\n转换只在内存里做，文件现在不动；打开之后存的时候，才照新的格式写回去（写成新的之后，旧版的程序读不全它）。`, { okLabel: uiText("转换并打开", "Convert and open"), cancelLabel: uiText("不打开", "Cancel") }),
  refused: async (fileName, why, problems) => { await openConfirmSheet((englishUI ? `Could not open ${fileName}` : `打不开 ${fileName}`), `${why}\n\n${listOf(problems)}`, { okLabel: uiText("知道了", "Got it"), noCancel: true }); },
  rename: (now) => openInputSheet(uiText("改名", "Rename"), { message: uiText("下次存的时候用这个名字。", "Use this name the next time you save."), defaultValue: now, okLabel: uiText("改", "Rename") }),
  // 回到文件的样子（上岸表第 154 件；user 12-09「先做能做的，不说谎」）：三个钮；这一下不能反悔，面板上不写「可以反悔」
  revert: (fileName, changed) => openChoiceSheet<"revert" | "exportFirst">(uiText("回到文件的样子", "Revert to saved"), uiText(`重新读一遍 ${fileName} 存着的样子${changed ? "，这里改了还没存进去的都丢掉" : "（这里没有没存的改动；文件在外面被改过的话读到的是新的）"}。回去之后不能撤销。`,
    `Reload ${fileName} as it was last saved. ${changed ? "Unsaved changes here will be lost." : "There are no unsaved changes here. If the file was changed elsewhere, you get the new version."} This cannot be undone.`), [
    { label: uiText("回到文件的样子", "Revert to saved"), value: "revert", danger: changed },
    ...(changed ? [{ label: uiText("先导出一份副本，再回", "Export a copy first"), value: "exportFirst" as const, primary: true }] : []),
  ]),
  exportForm: (fileName) => openChoiceSheet<"sealed" | "plain">(uiText("导出一份副本", "Export a copy"), uiText(`${fileName} 是加密的。加密的副本要口令才打得开（7-Zip 输口令也能开）；明文的副本谁拿到都能看。`, `${fileName} is encrypted. An encrypted copy needs the passphrase to open (7-Zip works too). Anyone can open an unencrypted copy.`), [
    { label: uiText("加密的副本", "Encrypted copy"), value: "sealed", primary: true },
    { label: uiText("明文的副本", "Unencrypted copy"), value: "plain", danger: true },
  ]),
  decrypt: (fileName, inLibrary) => openConfirmSheet(uiText("解除加密？", "Remove encryption?"), inLibrary ? uiText(`${fileName} 会变回明文，存在这台设备和云端（网盘的版本历史里也是明文）。`, `${fileName} will be stored unencrypted on this device and in the cloud, including the cloud version history.`)
    : uiText(`${fileName} 下次存的时候写成明文，谁拿到文件都能看。`, `${fileName} will be written unencrypted the next time you save. Anyone with the file can open it.`), { okLabel: uiText("解除加密", "Remove encryption"), cancelLabel: uiText("回去", "Go back"), danger: true }),
};

/** 导出一份副本：触屏 = 分享，电脑 = 下载（src/app/share-or-download.ts）。交回要说的一句；人取消了 = null。 */
async function deliver(bytes: Uint8Array, fileName: string): Promise<string | null> {
  let said: string | null = null;
  await deliverFile(fileOf(bytes, fileName), fileName, (t) => { said = t; });
  return said;
}

/** 崩溃影子的口：库 = 这台设备上 app 自己的 IndexedDB（src/app/crash-store.ts）；行李牌拿在这一页手里 = Web Locks（没有这个接口的浏览器 = 不分辨别的窗口）。 */
function crashPorts(): ShadowPorts {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  const lockName = (tag: string): string => `${CRASH_DB_NAME}:${tag}`;
  /** 这一页拿着的牌 → 放掉它的那一下。 */
  const mine = new Map<string, () => void>();
  let warned = false;
  return {
    store: crashStore, mintTag: mintLuggageTag, now: () => Date.now(),
    ...(locks ? {
      hold(tag) { void locks.request(lockName(tag), { ifAvailable: true }, (got) => (got ? new Promise<void>((free) => { mine.set(tag, free); }) : undefined)).catch(() => {}); },
      release(tag) { mine.get(tag)?.(); mine.delete(tag); },
      heldElsewhere: async (tag) => !mine.has(tag) && ((await locks.query()).held ?? []).some((l) => l.name === lockName(tag)),
    } : {}),
    // 崩溃影子是附加层：存不住（库打不开、满了）只在控制台说，头一次另外在页面上说一句
    report(what, e) {
      console.warn(`crash shadow: could not ${what}:`, e);
      if (!warned) { warned = true; showNotice({ id: "crash-shadow-off", level: "warning", text: uiText("这台设备上存不住崩溃影子：没存就关掉、崩掉的话找不回来。存和导出照常。", "Crash recovery is unavailable on this device. Unsaved work is lost if the page closes or crashes. Saving and exporting still work.") }); }
    },
  };
}

/** 开机：上次没存就关了、崩了留下来的帧，一次问一条（新的在前），不挡画面。 */
async function askLeftovers(lifecycle: DocumentLifecycle): Promise<void> {
  const queue = [...(await lifecycle.leftovers())];
  const p2 = (n: number): string => String(n).padStart(2, "0");
  const next = (): void => {
    const l: Leftover | undefined = queue.shift();
    if (!l) return;
    const t = new Date(l.at), when = `${t.getMonth() + 1}/${t.getDate()} ${p2(t.getHours())}:${p2(t.getMinutes())}`;
    showNotice({
      id: "crash-shadow-leftover", level: "warning", timeoutMs: null,
      text: uiText(`上次没存的「${l.name}」还留着一份（${when}，${l.home === "file" ? "硬盘上的文件改过没存回去的样子" : "还没有家的文档"}）。恢复 = 开成一份新的、还没有家的文档。`,
        `Unsaved work from last time: ${l.name} (${when}, ${l.home === "file" ? "changes not saved back to the file" : "never saved to a file"}). Restore opens it as a new unsaved document.`),
      actions: [
        { label: uiText("恢复", "Restore"), primary: true, onClick: () => { void lifecycle.recover(l).finally(next); } },
        { label: uiText("丢弃", "Discard"), onClick: () => { void lifecycle.forget(l).finally(next); } },
        { label: uiText("这次不管", "Skip"), onClick: next },
      ],
    });
  };
  next();
}

/** 只有总接线知道的几样（workbench = 装着的那一份的工作台的值，workbenchTenant = 工作台的客户：上岸表第 133、165 件）。 */
export type DocumentPageParts<D extends LifecycleDocument> = Pick<LifecycleDeps<D>, "build" | "blobs" | "seed" | "runStep" | "fits" | "show" | "hide" | "workbench" | "workbenchTenant" | "directories" | "library" | "thumbnail" | "thumbnailReady" | "seal">;

/** dropOther = 拖进来的不是 .catsup 时交给谁（导入图片；导入工单第一期第 3 刀）：交回 true = 接了。不给 = 不接。 */
export function mountDocumentPage<D extends LifecycleDocument>(parts: DocumentPageParts<D>, dropOther?: (files: readonly File[]) => boolean): DocumentLifecycle {
  initSheets();
  const lifecycle = openDocumentLifecycle({
    englishUI,
    ...parts,
    codec: streamZipCodec,
    manifest: { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: `CatsUp ${APP_VERSION}` },
    file: { canPickSave: localFile.canPickSave, pickSave: localFile.pickSave, writeTo: localFile.writeTo, mtime: localFile.mtime, isStale: localFile.isStale, pickOpen: localFile.pickOpen },
    ask, deliver,
    defaultName: () => defaultDocName(),
    stamp: () => downloadStamp(),
    suffix: DOC_EXT,
    fresh: hex4,
    crash: crashPorts(),
  });
  // 崩溃影子：一秒一次的钟；页面到后台了（iPad 上页面在后台会被系统收掉）不等空闲。开机问上次留下来的。
  window.setInterval(() => { void lifecycle.shadowTick(); }, 1000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void lifecycle.shadowFlush(); });
  void askLeftovers(lifecycle);
  // 关页：改过没存 = 浏览器的挽留框
  window.addEventListener("beforeunload", (e) => { if (lifecycle.state().dirty) { e.preventDefault(); e.returnValue = ""; } });
  // 拖进来：先认第一个 .catsup（加密的副本是 .catsup.zip）；没有 = 交给 dropOther（图片 = 导入）；都不认 = 不做事
  const hasFiles = (e: DragEvent): boolean => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  window.addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener("drop", (e) => {
    if (!e.dataTransfer || !hasFiles(e)) return;
    e.preventDefault();   // 不认的文件也不让浏览器把页面换成它
    const grab = localFile.grabDrop(e.dataTransfer);
    if (grab) void localFile.fromGrab(grab).then((p) => lifecycle.openPicked(p));
    else dropOther?.([...e.dataTransfer.files]);
  });
  // 装成 PWA 之后双击 .catsup
  localFile.consumeLaunchFiles((h) => { void localFile.readHandle(h).then((p) => lifecycle.openPicked(p)); });
  return lifecycle;
}
