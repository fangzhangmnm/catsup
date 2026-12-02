import { type DocumentLifecycle, type LifecycleDeps, type LifecycleDocument } from "./document-lifecycle.ts";
/** 只有总接线知道的四样。 */
export type DocumentPageParts<D extends LifecycleDocument> = Pick<LifecycleDeps<D>, "build" | "seed" | "fits" | "show" | "hide">;
export declare function mountDocumentPage<D extends LifecycleDocument>(parts: DocumentPageParts<D>): DocumentLifecycle;
