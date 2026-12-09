import type { DocumentLifecycle, LibraryDeps } from "../systems/document-lifecycle/document-lifecycle.ts";
export interface LibraryHost {
    /** 递给文档的生命周期的口。 */
    readonly deps: LibraryDeps;
    /** 文档的生命周期装好之后叫一次：开机挂库、闸门、回前台和回线的事件。 */
    start(lifecycle: DocumentLifecycle): void;
}
export declare function mountLibrary(): LibraryHost;
