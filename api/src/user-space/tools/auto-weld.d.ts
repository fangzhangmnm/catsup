import type { ApiCall } from "../../systems/api/index.ts";
import type { LastStepEdit } from "./tool.ts";
/** 自动焊接的出厂距离 = mesh.merge 的 distance 的默认（0.0001 米，同按距离合并）。 */
export declare const AUTO_WELD_DISTANCE = 0.0001;
/** 这一串命令说的话里焊掉了几个点；说了 weldSkipped = null（没焊）。 */
export declare function weldedCount(said: readonly {
    readonly code: string;
}[]): number | null;
/** 这一步里画跟着 face 过去时图层怎么配的那一格（绘制工单第 30 刀，2026-12-13；user 12-13：马后炮里一格「照名字合 / 全部新建图层」）。两边都画过才给。 */
export type PaintLayersHow = "by_name" | "all_new";
export declare const PAINT_LAYERS_VALUES: readonly [{
    readonly id: "by_name";
    readonly label: "照名字合";
}, {
    readonly id: "all_new";
    readonly label: "全部新建图层";
}];
/** 这一串命令说的话里画跟过去了多少（paint.faces_arrived 说的 paintCarried）：一句给人看的话；没有 = null。 */
export declare function paintCarriedNote(said: readonly {
    readonly code: string;
}[]): string | null;
/** 带自动焊接的马后炮。title = 那一步的名字；callsOf(焊接距离 | null, 图层怎么配) = 照这个参数重做那一步要交的调用（落定时交的那一份 = callsOf(null, layers)）。
 *  layers 给了 = 这一步里有画并进现成的 image：多一格「图层」，起头的值 = 给的那一个。 */
export declare function autoWeldLastStepEdit(title: string, callsOf: (weld: number | null, layers: PaintLayersHow) => readonly ApiCall[], layers?: PaintLayersHow): LastStepEdit;
