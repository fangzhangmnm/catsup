import type { ApiOutsideModule, ApiOutsideSurface } from "../api/outside-document.ts";
import type { DocumentLifecycle } from "./document-lifecycle.ts";
/** doc 模块对外的样子（命令清单、升号时的对照读它）。 */
export declare const DOC_SURFACE: ApiOutsideSurface;
/** 接到一个文档的生命周期上的 doc 模块。 */
export declare function docModule(lifecycle: DocumentLifecycle): ApiOutsideModule;
