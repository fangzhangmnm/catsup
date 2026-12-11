import type { Call } from "../../document-model/undo/index.ts";
import type { LastStepEdit } from "./tool.ts";
/** 自动焊接的出厂距离 = mesh.merge 的 distance 的默认（0.0001 米，同按距离合并）。 */
export declare const AUTO_WELD_DISTANCE = 0.0001;
/** 这一串命令说的话里焊掉了几个点；说了 weldSkipped = null（没焊）。 */
export declare function weldedCount(said: readonly {
    readonly code: string;
}[]): number | null;
/** 带自动焊接的马后炮。title = 那一步的名字；callsOf(焊接距离 | null) = 照这个参数重做那一步要交的调用（落定时交的那一份 = callsOf(null)）。 */
export declare function autoWeldLastStepEdit(title: string, callsOf: (weld: number | null) => readonly Call[]): LastStepEdit;
