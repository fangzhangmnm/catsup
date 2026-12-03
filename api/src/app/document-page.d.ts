import { type DocumentLifecycle, type LifecycleDeps, type LifecycleDocument } from "./document-lifecycle.ts";
/** 只有总接线知道的六样（第五样 = 装着的那一份的工作台的文件，上岸表第 133 件；第六样 = 给一份文档装上、拿掉元婴写入的门，上岸表第 134 件）。 */
export type DocumentPageParts<D extends LifecycleDocument> = Pick<LifecycleDeps<D>, "build" | "seed" | "fits" | "show" | "hide" | "workbench" | "lockDocument">;
export declare function mountDocumentPage<D extends LifecycleDocument>(parts: DocumentPageParts<D>): DocumentLifecycle;
