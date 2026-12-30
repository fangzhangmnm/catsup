import type { AssetReader, Guid } from "../../document-model/asset-workpiece/index.ts";
import { derivedAttributesOf } from "../../derived-data/of-document.ts";
import type { Occurrences } from "../../derived-data/occurrences/index.ts";
import { type ExchangeNote, type ExchangeScene, type FormatTools } from "../../model-exchange/index.ts";
export interface FromDocumentOptions {
    /** 藏着的部件、藏着的面也带上。 */
    readonly hidden: boolean;
    /** 一样东西叫什么（没起名的给什么由叫的人定）。 */
    nameOf(asset: Guid): string;
    readonly codec: FormatTools["codec"];
}
/** 从文档上只用这几样。 */
export type ExportedDocument = Parameters<typeof derivedAttributesOf>[0] & {
    readonly reader: AssetReader;
    occurrences(root: Guid): Occurrences;
};
/** root 往下能看到的，变成枢纽的场景。notes = 没带的（线、散的点；读不出来的图）；hidden = 因为藏着没带的部件和面有几个。几何读不懂 = 抛，不交一份缺东西的。 */
export declare function sceneFromDocument(doc: ExportedDocument, root: Guid, o: FromDocumentOptions): Promise<{
    readonly scene: ExchangeScene;
    readonly notes: readonly ExchangeNote[];
    readonly hidden: number;
}>;
