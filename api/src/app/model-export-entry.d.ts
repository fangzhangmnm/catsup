import { type FormatId } from "../model-exchange/index.ts";
import { type ExportedDocument } from "../systems/model-exchange/index.ts";
/** open = 开着的那一份（文档、编辑器场景的 GUID、文件名）；没开着 = null。 */
export declare function openModelExport(open: () => {
    readonly doc: ExportedDocument;
    readonly scene: string;
    readonly name: string;
} | null): {
    run(format: FormatId): void;
};
