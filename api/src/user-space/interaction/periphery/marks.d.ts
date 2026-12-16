import type { Guid } from "../../../document-model/asset-workpiece/index.ts";
import type { openSnapCache } from "../../../systems/snap/cache.ts";
import type { UxItem } from "../../../look/ux/words.ts";
import type { OrbitCamera, Viewport } from "../../../view/camera.ts";
import { type ToolBase, type ToolDoc } from "../../tools/base.ts";
export interface InteractionMarks {
    /** 这一刻画面上的标记，辅助几何的清单。每画一帧叫一次（手柄的大小跟相机走）。 */
    items(): UxItem[];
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
