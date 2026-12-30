// src/app/model-import-entry.ts —— 导入模型的两个入口：☰「导入模型…」和拖进来。读文件、解贴图，交给交互内核注册的那一个（ModelImportPort.onImport）。模型进出工单第 4 刀。
// created 2026-12-29 by Claude Code。形状照 ./image-import-entry.ts。跟着模型的贴图、.mtl 要一起选、一起拖，或者打成一个 zip。
import { uiText } from "../controller/ui-language.ts";
import { type ImageImport, openImageImport } from "../image-import/index.ts";
import { type ExchangeFile, isModelFile, readModel } from "../model-exchange/index.ts";
import type { ModelImport } from "../user-space/interaction/model-import-step.ts";
import type { ModelImportPort } from "../user-space/interaction/kernel.ts";
import { APP_VERSION } from "../version.ts";
import { decodeImageInBrowser } from "./image-decode.ts";
import { notesSaid, problemSaid } from "./model-exchange-words.ts";
import { newObjectSeed } from "./new-object-template.ts";
import { type NoticeHandle, showNotice } from "./ui/notice.ts";
import { withBusy } from "./ui/sheets.ts";
import { streamZipCodec } from "./zip-codec.ts";

export interface ModelImportEntries {
  readonly port: ModelImportPort;
  /** ☰「导入模型…」：选文件（能选几个）。 */
  pick(): void;
  /** 拖进来的：里面有认得的模型 = 导入、交回 true；没有 = false，什么都不做。 */
  fromFiles(files: readonly File[]): boolean;
}

export function openModelImportEntries(): ModelImportEntries {
  let receiver: ((model: ModelImport) => void) | null = null;
  let said: NoticeHandle | null = null;   // 上一次导入说的话：新的一次开始就收掉
  const NOTICE = "model-import", input = document.createElement("input");
  input.type = "file"; input.multiple = true; input.hidden = true;   // 不写 accept：iPad 不认得的扩展名写上去，那些文件反而选不了
  document.body.append(input);

  async function open(files: readonly ExchangeFile[]): Promise<ModelImport> {
    const parsed = await readModel(files, { codec: streamZipCodec, writtenBy: `CatsUp ${APP_VERSION}` }), images = new Map<number, ImageImport>(), unread: string[] = [];
    for (const [i, x] of parsed.scene.images.entries()) {
      try { images.set(i, await openImageImport({ bytes: x.bytes, name: x.name, ...(x.mimeType ? { mimeType: x.mimeType } : {}) }, decodeImageInBrowser)); }
      catch (e) { unread.push(x.name); console.warn("model import: could not decode a texture", x.name, e); }
    }
    return {
      parsed, images, smoothByAngle: (asset) => newObjectSeed("mesh", asset),
      landed(notes) {
        const text = notesSaid(unread.length ? [...notes, { code: "unsupportedImages", count: unread.length, names: unread }] : notes);
        if (text) said = showNotice({ id: NOTICE, level: "warning", timeoutMs: 10_000, text: `${parsed.name}：${text}` });
      },
    };
  }
  async function bring(files: readonly File[]): Promise<void> {
    said?.close();
    try {
      const model = await withBusy(uiText("正在读模型…", "Reading the model…"), async () => open(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })))));
      if (receiver) receiver(model); else for (const x of model.images.values()) x.close();
    } catch (e) {
      console.warn("model import failed", e);
      said = showNotice({ id: NOTICE, level: "error", text: `${uiText("没导入成", "Import failed")}（${files.map((f) => f.name).join("、")}）：${problemSaid(e)}` });
    }
  }
  input.addEventListener("change", () => { const files = [...(input.files ?? [])]; input.value = ""; if (files.length) void bring(files); });
  return {
    port: { onImport(fn) { receiver = fn; } },
    pick() { input.click(); },
    fromFiles(files) { if (!files.some((f) => isModelFile(f.name))) return false; void bring(files); return true; },
  };
}
