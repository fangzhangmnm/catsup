import { type DocumentLifecycle, type LifecycleDeps, type LifecycleDocument } from "../systems/document-lifecycle/document-lifecycle.ts";
/** 只有总接线知道的几样（workbench = 装着的那一份的工作台的值，workbenchTenant = 工作台的客户：上岸表第 133、165 件）。 */
export type DocumentPageParts<D extends LifecycleDocument> = Pick<LifecycleDeps<D>, "build" | "blobs" | "seed" | "runStep" | "fits" | "show" | "hide" | "workbench" | "workbenchTenant" | "directories" | "library" | "thumbnail" | "seal">;
export declare function mountDocumentPage<D extends LifecycleDocument>(parts: DocumentPageParts<D>): DocumentLifecycle;
