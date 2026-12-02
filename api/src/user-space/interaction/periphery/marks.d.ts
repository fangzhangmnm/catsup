import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { openSnapCache } from "../../../systems/snap/cache.ts";
import type { AuxItem } from "../../../look/aux.ts";
import type { OrbitCamera, Viewport } from "../../../view/camera.ts";
import { type ToolBase, type ToolDoc } from "../../tools/base.ts";
/** 交互用到的颜色类型（有哪几种归交互；每一种什么颜色归画风的色板，画风的色板里没有这个名字 = 这个文件编译不过）。手柄的那几种在 src/view/handle-aux.ts。 */
export type MarkColor = "axisX" | "axisY" | "axisZ" | "snapGuide" | "snapEndpoint" | "snapEdge" | "snapFace" | "snapInfer" | "areaSelect";
export interface InteractionMarks {
    /** 这一刻画面上的标记，辅助几何的清单。每画一帧叫一次（手柄的大小跟相机走）。 */
    items(): AuxItem[];
    /** 开一本账：take() = 从上一次取到现在标记变没变（相机动了不算在里面，画的人自己听相机）。 */
    cursor(): {
        take(): boolean;
        close(): void;
    };
}
export declare function openInteractionMarks(deps: {
    readonly base: ToolBase;
    readonly doc: ToolDoc;
    readonly scene: Guid;
    readonly layerPath: () => readonly string[];
    readonly snap: ReturnType<typeof openSnapCache>;
    readonly camera: () => OrbitCamera;
    readonly vp: Viewport;
}): InteractionMarks;
