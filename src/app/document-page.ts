// src/app/document-page.ts —— 文档的生命周期接到网页上：问人的对话框、浏览器的文件接口、压缩、拖进来、关页的挽留框、装成 PWA 之后双击打开。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 132 件）。文档的生命周期本身（规矩）在 src/app/document-lifecycle.ts，不碰 DOM；这里只有接线和给人看的话。
// 总接线 src/app/boot.ts 只叫 mountDocumentPage 一次，递进来四样只有总接线知道的：怎么建文档、新文档里放什么、一份文档能不能装、怎么装和怎么收。
// 给人看的话：
//   · 拿不到句柄时的下载面板照写歌的做法（提案第三节）：一行「文件名 · 大小。下载或分享到『文件』里；以后从菜单『打开』」，钮 = 分享（触屏设备、能分享文件时才有）、下载、关。
//   · 整份拒开、丢掉就能开的：先一段人话，下面照原样列每一条（包里的路径：原因）。
//   · 关页：改过没存 = 浏览器的挽留框。不写家。
import { APP_VERSION } from "../version.ts";
import { DOC_EXT, defaultDocName, downloadStamp } from "../config.ts";
import { initSheets, openChoiceSheet, openConfirmSheet, openInputSheet } from "./ui/sheets.ts";
import { deliverFile, downloadFile, preferShare } from "./share-or-download.ts";
import { streamZipCodec } from "./zip-codec.ts";
import * as localFile from "./local-file.ts";
import { openDocumentLifecycle, type DocumentLifecycle, type LifecycleDeps, type LifecycleDocument } from "./document-lifecycle.ts";
import type { Problem } from "./document-file.ts";

/** 列给人看最多几条；多的说还有几条。 */
const MAX_LINES = 12;
const listOf = (ps: readonly Problem[]): string => {
  const lines = ps.slice(0, MAX_LINES).map((p) => `${p.at}：${p.reason}`);
  if (ps.length > MAX_LINES) lines.push(`……还有 ${ps.length - MAX_LINES} 条`);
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
  const pick = await openChoiceSheet<"share" | "download">(`存成 ${DOC_EXT}`, `${name} · ${sizeOf(bytes.length)}。下载或分享到「文件」里；以后从菜单「打开」。`, [
    ...(canShare ? [{ label: "分享", value: "share" as const, onPick: share }] : []),
    { label: "下载", value: "download" as const, primary: true, onPick: () => downloadFile(f) },
  ]);
  if (pick === null) return false;
  return pick === "share" ? await shared! : true;
}

const ask: LifecycleDeps<LifecycleDocument>["ask"] = {
  discard: (what) => openConfirmSheet("改过还没存", `${what}的话，没存的改动会丢掉。`, { okLabel: "丢掉，继续", cancelLabel: "回去", danger: true }),
  overwriteStale: (fileName) => openConfirmSheet("文件在外面被改过", `${fileName} 在这里打开之后被别的程序改过。照样存 = 用现在的样子盖掉它。`, { okLabel: "盖掉", cancelLabel: "不存", danger: true }),
  download: offerDownload,
  droppable: (fileName, problems) => openConfirmSheet(`${fileName} 里有读不懂的东西`,
    `下面这些读不懂。丢掉它们就能打开；丢掉的东西在下次存的时候才从文件里拿掉，不存 = 文件不变。\n\n${listOf(problems)}`, { okLabel: "丢掉这些，打开", cancelLabel: "不打开", warning: true }),
  refused: async (fileName, why, problems) => { await openConfirmSheet(`打不开 ${fileName}`, `${why}\n\n${listOf(problems)}`, { okLabel: "知道了", noCancel: true }); },
  rename: (now) => openInputSheet("改名", { message: "下次存的时候用这个名字。", defaultValue: now, okLabel: "改" }),
};

/** 导出一份副本：触屏 = 分享，电脑 = 下载（src/app/share-or-download.ts）。交回要说的一句；人取消了 = null。 */
async function deliver(bytes: Uint8Array, fileName: string): Promise<string | null> {
  let said: string | null = null;
  await deliverFile(fileOf(bytes, fileName), fileName, (t) => { said = t; });
  return said;
}

/** 只有总接线知道的六样（第五样 = 装着的那一份的工作台的文件，上岸表第 133 件；第六样 = 给一份文档装上、拿掉元婴写入的门，上岸表第 134 件）。 */
export type DocumentPageParts<D extends LifecycleDocument> = Pick<LifecycleDeps<D>, "build" | "seed" | "fits" | "show" | "hide" | "workbench" | "lockDocument">;

export function mountDocumentPage<D extends LifecycleDocument>(parts: DocumentPageParts<D>): DocumentLifecycle {
  initSheets();
  const lifecycle = openDocumentLifecycle({
    ...parts,
    codec: streamZipCodec,
    manifest: { conventions: { up: "+Z", length: "m", angle: "deg", color: "sRGB" }, writtenBy: `CatsUp ${APP_VERSION}` },
    file: { canPickSave: localFile.canPickSave, pickSave: localFile.pickSave, writeTo: localFile.writeTo, mtime: localFile.mtime, isStale: localFile.isStale, pickOpen: localFile.pickOpen },
    ask, deliver,
    defaultName: () => defaultDocName(),
    stamp: () => downloadStamp(),
    suffix: DOC_EXT,
  });
  // 关页：改过没存 = 浏览器的挽留框
  window.addEventListener("beforeunload", (e) => { if (lifecycle.state().dirty) { e.preventDefault(); e.returnValue = ""; } });
  // 拖进来：只认第一个 .catsup；别的东西不拦
  const hasFiles = (e: DragEvent): boolean => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  window.addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener("drop", (e) => {
    if (!e.dataTransfer || !hasFiles(e)) return;
    e.preventDefault();   // 不认的文件也不让浏览器把页面换成它
    const grab = localFile.grabDrop(e.dataTransfer);
    if (grab) void localFile.fromGrab(grab).then((p) => lifecycle.openPicked(p));
  });
  // 装成 PWA 之后双击 .catsup
  localFile.consumeLaunchFiles((h) => { void localFile.readHandle(h).then((p) => lifecycle.openPicked(p)); });
  return lifecycle;
}
