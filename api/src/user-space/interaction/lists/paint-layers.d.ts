import type { AssetReader, Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { ApiCall } from "../../../systems/api/index.ts";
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
    /** 点着的图层的位置（工作台的视图；从最底下往上第几个，null = 最上面）。 */
    pointedAt(): number | null;
    setPointedAt(at: number | null): void;
    /** 跑一串调用 = 一步；交回跑没跑（被拒 = false）。 */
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
    /** 跑一串调用：prev 还是历史最上面的那一步 = 换掉它、历史里不多一步（拖滑条时一格一格进来的值）；不是（或者 null）= 新的一步。
     *  交回落定的那一步的号；什么都没变、换回了做之前的样子（那一步撤掉）、被拒 = null。 */
    stepAgain(prev: number | null, calls: readonly ApiCall[], label: string, done: string): number | null;
    /** 开一扇弹窗：先填参数，确定了才算一步。afterDone = 确定并且真的落定了一步之后叫一次。 */
    openDialog(edit: LastStepEdit, afterDone?: () => void): void;
    /** 给颜色起名（按颜色拆开）；不给 = 名字写 #rrggbb。 */
    readonly colorNaming?: ColorNaming;
    /** 这一页叫解开的一张画解开好了（或者解不开）：要重排。 */
    unfolded(): void;
    step(calls: readonly ApiCall[], label: string, o?: {
        readonly done?: string;
    }): boolean;
    say(text: string): void;
    refuse(text: string): void;
}
export declare function openPaintLayersList(d: PaintLayersDeps): InteractionList;
