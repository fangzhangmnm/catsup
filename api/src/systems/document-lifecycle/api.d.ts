import type { ApiOutsideModule, ApiOutsideSurface } from "../api/outside-document.ts";
import type { Args } from "../api/parameter-schema.ts";
import type { CommandMapOf, CommandNamesOf } from "../api/registry.ts";
import type { DocumentLifecycle } from "./document-lifecycle.ts";
type Run = (l: DocumentLifecycle, args: Args) => Promise<unknown>;
declare const ENTRIES: readonly [ApiOutsideInfo<string> & {
    readonly name: "doc.new";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.open";
    readonly params: {
        readonly library: {
            readonly schema: {
                readonly kind: "string";
            };
            readonly optional: true;
            readonly doc: "The identifier of an item in the attached gallery. Not given: ask the person to pick a file.";
        };
    };
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.save";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.export_copy";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.rename";
    readonly params: {
        readonly new_name: {
            readonly schema: {
                readonly kind: "string";
            };
            readonly optional: true;
            readonly doc: "The new name, without the suffix. Not given: ask the person.";
        };
    };
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.into_gallery";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.lock";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.unlock";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.unlock_with_version";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.save_version";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.revert";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.encrypt";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.decrypt";
    readonly params: {};
    readonly run: Run;
}, ApiOutsideInfo<string> & {
    readonly name: "doc.state";
    readonly params: {};
    readonly run: Run;
}];
declare module "../api/outside-document.ts" {
    interface ApiOutsideCommandMap extends CommandMapOf<typeof ENTRIES> {
    }
}
/** doc 这一家的条目名（字面量类型；总接线的静态检查 OutsideModulesMatchCommandMap 用）。 */
type DocEntryName = CommandNamesOf<typeof ENTRIES>;
/** doc 模块对外的样子（命令清单、升号时的对照读它）。 */
export declare const DOC_SURFACE: ApiOutsideSurface<DocEntryName>;
/** 接到一个文档的生命周期上的 doc 模块。 */
export declare function docModule(lifecycle: DocumentLifecycle): ApiOutsideModule<DocEntryName>;
export {};
