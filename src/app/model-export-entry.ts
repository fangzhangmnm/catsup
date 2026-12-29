// src/app/model-export-entry.ts —— ☰ 文件页「导出…」里的四种模型格式：开着的这一份 → 枢纽的场景 → 一个文件 → 交给用户。模型进出工单第 2 刀。
// created 2026-12-29 by Claude Code。
// 整份文件里看得到的都导出。藏着的缺省不带，带了几个没带说出来，那条通知上有一颗钮连它们一起再导一次。不改文档、不换家、不算保存。
import { uiText } from "../controller/ui-language.ts";
import { readEditorScene } from "../../lib/editor-scene/index.ts";
import { type FormatId, writeModel } from "../model-exchange/index.ts";
import { type ExportedDocument, sceneFromDocument } from "../systems/model-exchange/index.ts";
import { assetLabel } from "../user-space/interaction/asset-name.ts";
import { downloadName } from "../config.ts";
import { bareName } from "./doc-names.ts";
import { APP_VERSION } from "../version.ts";
import { notesSaid, problemSaid } from "./model-exchange-words.ts";
import { deliverFile } from "./share-or-download.ts";
import { withBusy } from "./ui/sheets.ts";
import { showNotice } from "./ui/notice.ts";
import { streamZipCodec } from "./zip-codec.ts";

/** open = 开着的那一份（文档、编辑器场景的 GUID、文件名）；没开着 = null。 */
export function openModelExport(open: () => { readonly doc: ExportedDocument; readonly scene: string; readonly name: string } | null): { run(format: FormatId): void } {
  async function run(format: FormatId, hidden: boolean): Promise<void> {
    const o = open(), NOTICE = "model-export";
    if (!o) return;
    try {
      const root = readEditorScene(o.doc.reader, o.scene)!.root, name = bareName(o.name);
      const made = await withBusy(uiText("正在导出…", "Exporting…"), async () => {
        const got = await sceneFromDocument(o.doc, root, { hidden, codec: streamZipCodec, nameOf: (a) => (a === root ? name : assetLabel(o.doc.reader, a)) });
        return got.scene.nodes.length ? { got, file: await writeModel(format, got.scene, downloadName(name), { codec: streamZipCodec, writtenBy: `CatsUp ${APP_VERSION}` }) } : { got, file: null };
      });
      const left = made.got.hidden ? uiText(`藏着的 ${made.got.hidden} 样没带`, `${made.got.hidden} hidden items left out`) : "", again = left ? { actions: [{ label: uiText("连藏着的一起导出", "Export with hidden"), onClick: () => { void run(format, true); } }] } : {};
      const say = (first: string, more: string, level: "info" | "warning"): void => { showNotice({ id: NOTICE, level, text: [first, more, left].filter((x) => x).join(uiText("。", ". ")), ...again }); };
      if (!made.file) { say(uiText("没有能导出的面", "No faces to export"), "", "warning"); return; }
      const { file, mimeType, notes } = made.file, more = notesSaid([...made.got.notes, ...notes]);
      await deliverFile(new File([file.bytes as Uint8Array<ArrayBuffer>], file.name, { type: mimeType }), file.name, (text) => say(text, more, more ? "warning" : "info"));
    } catch (e) {
      console.error("model export failed", e);
      showNotice({ id: NOTICE, level: "error", text: `${uiText("没导出成", "Export failed")}：${problemSaid(e)}` });
    }
  }
  return { run: (format) => { void run(format, false); } };
}
