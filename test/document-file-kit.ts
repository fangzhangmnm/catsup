// test/document-file-kit.ts —— 测试里「把一份文档存成包、再从包开回来」的两个帮手（上岸表第 116 件）。不叫 .test.ts。
// created 2026-11-30 by Claude Fable 5.2。文档的口不再认识文件库；存和开经 app 壳的 src/systems/document-lifecycle/document-file.ts。
import { DocumentFile, documentBuild, inspectPackage, type Problem } from "../src/systems/document-lifecycle/document-file.ts";
import { STANDARD_TYPES, type Document, type DocumentOptions } from "../src/document-model/document/index.ts";
import type { FileSource } from "../src/catsup-file/index.ts";

const FILES = new WeakMap<Document, DocumentFile<Document>>();
/** 这份文档的「文件那一边」（一份文档一个；约定是空的，谁写的 = "test"）。 */
export function fileOf(d: Document): DocumentFile<Document> {
  let f = FILES.get(d);
  if (!f) FILES.set(d, (f = new DocumentFile(d, { conventions: {}, writtenBy: "test" })));
  return f;
}
/** 进门检查；open 交回文档（它的文件那一边照旧经 fileOf 拿得到）。types 没给 = STANDARD_TYPES。 */
export async function inspectDocument(source: FileSource, opts: Omit<DocumentOptions, "types"> & { readonly types?: DocumentOptions["types"] }): Promise<{ readonly blocking: readonly Problem[]; readonly droppable: readonly Problem[]; open(drop?: readonly string[]): Document }> {
  const door = await inspectPackage(source, { build: documentBuild({ types: STANDARD_TYPES, ...opts }) });
  return { blocking: door.blocking, droppable: door.droppable, open: (drop) => { const f = door.open(drop); FILES.set(f.document, f); return f.document; } };
}

/** 钉一份、交出整个包的文件。known 不用了（上岸表第 171 件：没有定义的 property 是公共的，没有号，不算漏登记）。 */
export async function savedFiles(d: Document, _known: readonly string[] = []): Promise<Map<string, Uint8Array>> {
  return new Map(await fileOf(d).freeze().files());
}
