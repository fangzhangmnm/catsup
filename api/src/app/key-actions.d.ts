import type { Call } from "../document-model/undo/index.ts";
import type { AssetReader, Guid } from "../document-model/asset-workpiece/index.ts";
import type { openSnapCache } from "../systems/snap/cache.ts";
import type { openToolBase } from "../interface/tools/base.ts";
import type { openWorkbench } from "../interface/workbench/index.ts";
import type { OrbitCamera, Viewport } from "../view/camera.ts";
import type { Resolved } from "../controller/keymap.ts";
/** 文档上用到的三个口（document 只由 boot 装配，这里不 import 它）。 */
export interface KeyActionDoc {
    readonly reader: AssetReader;
    runGesture(calls: readonly Call[], opts: {
        readonly label: string;
    }): unknown;
    lastComments(): readonly {
        readonly code: string;
    }[];
}
export interface KeyActionDeps {
    readonly doc: KeyActionDoc;
    readonly scene: Guid;
    readonly base: ReturnType<typeof openToolBase>;
    readonly wb: ReturnType<typeof openWorkbench>;
    readonly snap: ReturnType<typeof openSnapCache>;
    readonly registered: ReadonlySet<string>;
    readonly cam: () => OrbitCamera;
    readonly camAct: (f: (c: OrbitCamera) => void) => void;
    readonly vp: Viewport;
    /** 光标最后在哪（画布本地 CSS 像素 + client 坐标）；还没进过画布 = null。 */
    readonly pointer: () => {
        x: number;
        y: number;
        clientX: number;
        clientY: number;
    } | null;
    /** 提示行说一句。 */
    readonly say: (text: string) => void;
    /** 写了文档之后（撤销钮刷新）。 */
    readonly wrote: () => void;
    /** 手势里改了选项，照光标最后的位置补一帧。 */
    readonly refresh: () => void;
}
export declare function openKeyActions(d: KeyActionDeps): {
    run(r: Resolved): boolean; /** 缩放到选区 / 全部（右上角放大镜点一下也叫它；2026-11-30）。 */
    zoom(toSelection: boolean): boolean;
};
