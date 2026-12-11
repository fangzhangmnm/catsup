// src/systems/document-lifecycle/api.ts —— doc 这个模块：文档的生命周期在 API 里的那几条（在文档外面的那一类，src/systems/api/outside-document.ts）。
// created 2026-12-09 by Claude Fable 5.2（上岸表第 168 件）。user 2026-12-09：前缀 doc.「可以」；doc.unlock 现在对脚本和 MCP 开放，权限系统设计时回头看。
// 每一条原样叫文档的生命周期现成的那一个口、交回它交回的；要人点头的地方照旧经装它的那一方递进来的问人的口，这里不替人答。
// 上一件没做完、一步开着 = 文档的生命周期交回 null（没轮到做）。
// 带参数的两条（2026-12-09）：doc.open 的 library = 图库里的一份的身份；doc.rename 的 name = 新名字。硬盘上的文件照路径打开要等 Node.js 里的那一组文件的口（上岸表第 169 件）。
// 不在这里的：崩溃影子的拍和恢复（附加层，钟归装它的那一方）；读不了的数据（大纲窗那一页，经 carriedRows / carriedToggle）、图库页（界面）。
import { version } from "../../backward-compatibility/index.ts";
import type { ApiOutsideInfo, ApiOutsideModule, ApiOutsideSurface } from "../api/outside-document.ts";
import type { Args } from "../api/shape.ts";
import type { DocumentLifecycle } from "./document-lifecycle.ts";

// 1.1.0（2026-12-09）：doc.open 多一个可以省的参数 library，doc.rename 多一个可以省的参数 name。
// 1.2.0（2026-12-09，接线的一摊）：多五条 doc.revert、doc.encrypt、doc.decrypt、doc.save_version、doc.unlock_with_version；doc.unlock 也解图库里的作品。
const DOC_VERSION = version(2, 0, 0);   // 2.0.0（2026-12-11，改名施工；user 12-11 批）：命令名一律 snake_case、参数照用语规范改名；去向在 src/backward-compatibility/api-name-changes.ts
type Run = (l: DocumentLifecycle, args: Args) => Promise<unknown>;
const ENTRIES: readonly (ApiOutsideInfo & { readonly run: Run })[] = [
  { name: "doc.new", params: {}, doc: "Leave the open document (asks first if it has unsaved changes) and start a new one. Returns null.", run: async (l) => { await l.newDocument(); return null; } },
  { name: "doc.open", params: { library: { shape: { kind: "string" }, optional: true, doc: "The identifier of an item in the attached gallery. Not given: ask the person to pick a file." } },
    doc: "Open a document: the gallery item named by library, or (not given) a file the person picks. Returns the open outcome (opened / refused / cancelled), or null when it did not get its turn.",
    run: (l, a) => (typeof a.library === "string" ? l.openFromLibrary(a.library) : l.open()) },
  { name: "doc.save", params: {}, doc: "Save = write the open document back to its home. Returns the save outcome (blank / written / downloaded / locked / declined / cancelled ...), or null when it did not get its turn.", run: (l) => l.save() },
  { name: "doc.export_copy", params: {}, doc: "Hand a copy of the open document to the person (download or share). Does not clear the unsaved mark. Returns null.", run: async (l) => { await l.exportCopy(); return null; } },
  { name: "doc.rename", params: { new_name: { shape: { kind: "string" }, optional: true, doc: "The new name, without the suffix. Not given: ask the person." } },
    doc: "Rename the open document: to name, or (not given) to what the person types. A file on disk cannot be renamed here. Returns null.",
    run: async (l, a) => { await l.rename(typeof a.new_name === "string" ? a.new_name : undefined); return null; } },
  { name: "doc.into_gallery", params: {}, doc: "Save the open document into the attached gallery as a new item. Returns the save outcome, or null when it did not get its turn.", run: (l) => l.intoGallery() },
  { name: "doc.lock", params: {}, doc: "Lock the open file again: unsaved changes are saved first, and it locks only if that worked. Returns the lock state (none / locked / unlocked).", run: async (l) => { await l.lockUp(); return l.state().lock; } },
  { name: "doc.unlock", params: {}, doc: "Unlock the open file (or gallery item) so that saving writes to it. Returns the lock state (none / locked / unlocked).", run: async (l) => { await l.unlock(); return l.state().lock; } },
  { name: "doc.unlock_with_version", params: {}, doc: "For a locked gallery item: save a version of it first, and unlock only if that worked. Returns the lock state.", run: async (l) => { await l.unlockWithVersion(); return l.state().lock; } },
  { name: "doc.save_version", params: {}, doc: "For a gallery item: save a copy of it as a version next to it (born locked). Returns null.", run: async (l) => { await l.saveVersion(); return null; } },
  { name: "doc.revert", params: {}, doc: "Go back to what the file says: read the file on disk (or the stored gallery item) again; the changes in memory are lost. Asks the person first. Returns null.", run: async (l) => { await l.revert(); return null; } },
  { name: "doc.encrypt", params: {}, doc: "Encrypt the open document (asks for the password). A gallery item is encrypted by the gallery; a file is written encrypted from the next save. Returns the crypt state (off / sealed / plain).", run: async (l) => { await l.encrypt(); return l.state().crypt; } },
  { name: "doc.decrypt", params: {}, doc: "Remove the encryption of the open document (asks the person first). Returns the crypt state (off / sealed / plain).", run: async (l) => { await l.decrypt(); return l.state().crypt; } },
  { name: "doc.state", params: {}, doc: "Read the state of the open document: name, home, dirty, blank, lock ...", run: async (l) => l.state() },
];

/** doc 模块对外的样子（命令清单、升号时的对照读它）。 */
export const DOC_SURFACE: ApiOutsideSurface = Object.freeze({ prefix: "doc", version: DOC_VERSION, entries: Object.freeze(ENTRIES.map(({ name, doc, params }) => Object.freeze({ name, doc, params }))) });
/** 接到一个文档的生命周期上的 doc 模块。 */
export function docModule(lifecycle: DocumentLifecycle): ApiOutsideModule {
  return Object.freeze({ prefix: "doc", version: DOC_VERSION, entries: Object.freeze(ENTRIES.map((e) => Object.freeze({ name: e.name, doc: e.doc, params: e.params, run: (args: Args) => e.run(lifecycle, args) }))) });
}
