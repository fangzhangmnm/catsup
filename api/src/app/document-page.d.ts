import { type DocumentLifecycle, type LifecycleDeps, type LifecycleDocument } from "./document-lifecycle.ts";
/** 只有总接线知道的五样（第五样 = 装着的那一份的工作台的文件，上岸表第 133 件）。 */
export type DocumentPageParts<D extends LifecycleDocument> = Pick<LifecycleDeps<D>, "build" | "seed" | "fits" | "show" | "hide" | "workbench" | "directories">;
export declare function mountDocumentPage<D extends LifecycleDocument>(parts: DocumentPageParts<D>): DocumentLifecycle;
