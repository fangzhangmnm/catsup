import type { AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
import type { ImageState } from "../ready-images.ts";
import type { InteractionList } from "./list.ts";
import type { LastStepEdit } from "../../tools/tool.ts";
import { type ColorNaming } from "./layer-split.ts";
export interface PaintLayersDeps {
    readonly reader: AssetReader;
    /** 现在在的这一层摆的定义；编辑器场景读不出来 = null。 */
    layerAsset(): Guid | null;
    /** paint target（工作台的视图）。 */
    target(): string;
    setTarget(semantic: string): void;
    /** 点着的图层的 GUID（工作台的视图；null = 最上面）。 */
    pointedGuid(): string | null;
    setPointed(guid: string): void;
    /** 收着哪几张画、哪几个图层组（工作台的视图；image 的、组的 GUID）。 */
    collapsed(): readonly string[];
    setCollapsed(guids: readonly string[]): void;
    /** 画笔这一刻能不能画（画笔的前提）：能 = null；不能 = 为什么 + 可以有的一颗 consent 钮（没有画布 =「创建画布…」）。 */
    canvas(): {
        readonly why: string;
        readonly consent: {
            readonly label: string;
            readonly icon?: string;
        } | null;
    } | null;
    /** 点了那颗 consent 钮：照画笔的前提做（开创建画布的弹窗）。 */
    runCreateCanvas(): void;
    /** 开一扇弹窗：先填参数，确定了才算一步。afterDone = 确定并且真的落定了一步之后叫一次。 */
    openDialog(edit: LastStepEdit, afterDone?: () => void): void;
    /** 给颜色起名（按颜色拆分）；不给 = 名字写 #rrggbb。 */
    readonly colorNaming?: ColorNaming;
    /** 一张画解开了没有；还收着 = 叫它解开，有了结果交互内核重排（../ready-images.ts）。 */
    imageState(image: Guid): ImageState;
    /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。 */
    step(calls: readonly ApiCall[], label: string, o?: {
        readonly done?: string;
    }): boolean;
    say(text: string): void;
    refuse(text: string): void;
}
/** 页头的「向下合并」；Ctrl+E 也走它（窗开没开都行）。 */
export declare const PAINT_LAYERS_MERGE_DOWN = "paint_layers.merge_down";
export declare function openPaintLayersList(d: PaintLayersDeps): InteractionList;
