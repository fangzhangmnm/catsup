// src/app/image-import-entry.ts —— 导入图片的三个入口：选文件、粘贴、拖进来（导入工单第一期第 3 刀）。
// created 2026-12-18 by Claude Opus 5.5。
//
// 三个入口在这里汇成一处：拿到一张图的字节 → 导入模块开成一次导入（openImageImport，解码 = ./image-decode.ts）→ 交给交互内核注册的那一个（ImageImportPort.onImport）。
// 交互内核开弹窗、之后归马后炮；原图什么时候放归那边（src/user-space/interaction/image-import-step.ts 文件头）。
//   · 选文件：☰ 文件页「导入图片…」（总接线叫 pick）。一个藏着的 <input type=file>。
//   · 粘贴：主视口上按粘贴（键表的 edit.paste）、☰ 文件页「粘贴图片」（iPad 没有键盘）。都读浏览器的剪贴板（navigator.clipboard.read）：
//     主视口上的 Ctrl+V 键盘路由不给浏览器，粘贴事件不会来，所以不等事件、自己去读（参考窗那一种「放给浏览器、等事件」只在它自己指着时）。
//   · 拖进来：整页的拖入（./document-page.ts）先认 .catsup；不是、又有图片文件 = 交到这里（第一张）。
// 交互内核还没注册（开机中、换文档的那一下）= 这一张放掉、说一句。一次只开一张。

import { openImageImport, ImageImportError, type ImageImport } from "../image-import/index.ts";
import type { ImageImportPort } from "../user-space/interaction/kernel.ts";
import { decodeImageInBrowser } from "./image-decode.ts";

/** 给人看的话（导入模块只交代号）。 */
const CODE_SAID: Readonly<Record<ImageImportError["code"], string>> = {
  decodeFailed: "这个浏览器打不开这张图",
  notABitmap: "这张图解出来的样子不对",
  recipeNotRight: "参数不对",
  closed: "这一次导入已经结束了",
};

export interface ImageImportEntries {
  /** 交给交互内核的口（每个内核开的时候注册、关的时候注销）。 */
  readonly port: ImageImportPort;
  /** ☰「导入图片…」：选一个文件。 */
  pick(): void;
  /** 拖进来的、别处拿到的文件：认得出是图片的第一张导入。交回认没认（没有图片 = false，什么都不做）。 */
  fromFiles(files: readonly File[]): boolean;
}

/** say = 提示用户一句（做不了的事）。 */
export function openImageImportEntries(d: { readonly say: (text: string) => void }): ImageImportEntries {
  let receiver: ((imp: ImageImport) => void) | null = null;
  const input = document.createElement("input");
  input.type = "file"; input.accept = "image/*"; input.hidden = true;
  document.body.append(input);

  /** 一张图的字节 → 一次导入 → 交给交互内核。 */
  async function bring(bytes: Uint8Array, name: string, mimeType: string | undefined): Promise<void> {
    let imp: ImageImport;
    try { imp = await openImageImport({ bytes, name, ...(mimeType ? { mimeType } : {}) }, decodeImageInBrowser); }
    catch (e) {
      d.say(`导入图片：${e instanceof ImageImportError ? CODE_SAID[e.code] : "没打开"}（${name}）`);
      if (!(e instanceof ImageImportError)) console.warn("image import failed:", e);
      return;
    }
    if (!receiver) { imp.close(); d.say("导入图片：现在接不了，等文档打开了再来"); return; }
    receiver(imp);
  }
  const fromFile = async (f: File): Promise<void> => bring(new Uint8Array(await f.arrayBuffer()), f.name, f.type || undefined);
  const isImage = (f: File): boolean => f.type.startsWith("image/");

  input.addEventListener("change", () => {
    const f = input.files?.[0];
    input.value = "";
    if (f) void fromFile(f);
  });

  async function paste(): Promise<void> {
    const cb = navigator.clipboard as Clipboard | undefined;
    if (!cb?.read) { d.say("粘贴图片：这个浏览器读不了剪贴板里的图，用「导入图片…」或者拖进来"); return; }
    let items: ClipboardItems;
    try { items = await cb.read(); }
    catch { d.say("粘贴图片：浏览器没让读剪贴板"); return; }
    for (const it of items) {
      const type = it.types.find((t) => t.startsWith("image/"));
      if (!type) continue;
      const blob = await it.getType(type);
      await bring(new Uint8Array(await blob.arrayBuffer()), `粘贴的图.${type.slice(6).replace(/\+.*$/, "")}`, type);
      return;
    }
    d.say("粘贴图片：剪贴板里没有图");
  }

  return {
    port: { paste: () => { void paste(); }, onImport(fn) { receiver = fn; } },
    pick() { input.click(); },
    fromFiles(files) {
      const f = files.find(isImage);
      if (!f) return false;
      void fromFile(f);
      return true;
    },
  };
}
