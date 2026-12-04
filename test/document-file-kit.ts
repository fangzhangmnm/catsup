// test/document-file-kit.ts —— 测试里「把一份文档存成包、再从包开回来」的两个帮手（上岸表第 116 件）。不叫 .test.ts。
// created 2026-11-30 by Claude Fable 5.2。文档的口不再认识文件库；存和开经 app 壳的 src/app/document-file.ts。
import { DocumentFile, documentBuild, inspectPackage, type Problem } from "../src/app/document-file.ts";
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

/** 钉一份、交出整个包的文件。顺手查一条（上岸表第 165 件）：程序自己写出去的每个 property 都在 src/app/kernel-versions.ts 的名单上
 *  （= 每个 property 在小表里都有一行号）。漏登记的 property 存出去没有号。known = 这一份测试自己放进去的、名单外的 property 名。 */
export async function savedFiles(d: Document, known: readonly string[] = []): Promise<Map<string, Uint8Array>> {
  const files = new Map(await fileOf(d).freeze().files());
  const missing: string[] = [];
  for (const [path, bytes] of files) {
    if (!/^workpiece\/[^/]+\/[^/]+\/[^/]+\.json$/.test(path)) continue;
    const j = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    const rows = (j._needs as { properties: Record<string, string> }).properties;
    for (const k of Object.keys(j)) if (k !== "_etag" && k !== "_timestamp" && k !== "_needs" && !(k in rows) && !known.includes(k)) missing.push(`${path}: ${k}`);
  }
  if (missing.length) throw new Error(`properties written without a version (register them in src/app/kernel-versions.ts): ${[...new Set(missing.map((m) => m.split(": ")[1]))].join(", ")}\n${missing.slice(0, 5).join("\n")}`);
  return files;
}
