import type { Guid } from "../../document-model/asset-workpiece/index.ts";
import type { ImageImport } from "../../image-import/index.ts";
import { type ExchangeNote, type FormatId, type Parsed } from "../../model-exchange/index.ts";
import type { ApiCall } from "../../systems/api/index.ts";
import type { LastStepEdit } from "../tools/tool.ts";
/** app 壳读好、解好码交进来的一份。 */
export interface ModelImport {
    readonly parsed: Parsed & {
        readonly format: FormatId;
        readonly name: string;
    };
    /** 场景里的第几张图 → 开着的一次图片导入；解不出来的不在里面。 */
    readonly images: ReadonlyMap<number, ImageImport>;
    /** 没带法向的网格生来带着的修改器（产品定的那一份）。 */
    smoothByAngle(asset: Guid): readonly ApiCall[];
    /** 落定了：没带的东西说给人听。 */
    landed(notes: readonly ExchangeNote[]): void;
}
export interface ModelImportStep extends LastStepEdit {
    /** 照现在的值第一次建。 */
    first(): readonly ApiCall[];
    /** 最近一次建的时候没带的。 */
    readonly notes: readonly ExchangeNote[];
    /** 现在多大（米）：宽、深、高。 */
    readonly size: readonly [number, number, number];
}
export declare function modelImportStep(d: {
    readonly model: ModelImport;
    readonly owner: Guid;
    mint(): Guid;
}): ModelImportStep;
