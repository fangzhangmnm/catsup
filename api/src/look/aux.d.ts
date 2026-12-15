import type { Look, OverlayCtx, OverlayItem, OverlayLines, OverlayMarker, Vec3 } from "../minccino/index.ts";
/** 标准色板：每个颜色角色一个值（0xRRGGBB，sRGB）。画风覆盖其中几项（STYLE_AUX.palette）。 */
declare const STANDARD_PALETTE: {
    readonly ink: 2236962;
    readonly neutral: 8947848;
    readonly disabled: 8947848;
    readonly edge: 2763306;
    readonly selected: 2845872;
    readonly preselect: 7317724;
    readonly remove: 13382451;
    readonly pick: 14251782;
    readonly scrub: 13382451;
    readonly warn: 14251782;
    readonly axisX: 13382451;
    readonly axisY: 3050327;
    readonly axisZ: 2845872;
    /** 法向，和别的不沿坐标架任何一根轴的方向（N / T 锁出来的线、把手的法向箭头）：品红。和三根轴是一套：把手、参考轴、锁轴线都读这四个名字，
     *  画风可以覆盖（STYLE_AUX 的 palette），不写就是这里的默认（user 2026-12-02「全家统一一下三轴和法向的配色。画风可以覆盖。不写就默认」）。以前叫 axisDir。 */
    readonly axisN: 14034079;
    readonly construct: 9133302;
    readonly chargedExt: 13947125;
    readonly mirror: 9133302;
    readonly guide: 6710886;
    readonly softEdge: 6710886;
    readonly vert: 2236962;
    readonly editEdge: 2763306;
    readonly gizmo: 14251782;
    readonly gizmoOneHot: 15120384;
    readonly gizmoHot: 14251782;
    readonly gizmoUniform: 15120384;
    readonly gizmoCenter: 2236962;
    readonly gizmoView: 12434877;
    readonly angle: 14251782;
    readonly handle: 3050327;
    readonly handleHot: 14251782;
    readonly ok: 3050327;
    readonly bad: 13382451;
    readonly snapEndpoint: 3050327;
    readonly snapMid: 42405;
    readonly snapEdge: 14251782;
    readonly snapFace: 2845872;
    readonly snapInfer: 9133302;
    readonly snapIntersect: 2236962;
    readonly snapStep: 14251782;
    readonly snapGuide: 6710886;
    readonly snapGrid: 10265519;
    readonly layerBox: 6710886;
    readonly areaSelect: 6710886;
    readonly labelInk: 8947848;
    readonly paper: 15921386;
};
export type AuxColor = keyof typeof STANDARD_PALETTE;
/** 每行 = 小栗鼠认的 GL 量；stage / resolution 缺省（= 跟内容一起、主分辨率）就不写——写了就是白名单上的一行（守卫测试逐行打印）。 */
type LineLook = Pick<OverlayLines, "widthPx" | "depth" | "alpha" | "layer" | "depthWrite" | "shared" | "stage" | "resolution">;
declare const LINE_LOOKS: {
    readonly snapHint: LineLook;
    readonly teleportArc: LineLook;
    readonly capsule: {
        readonly widthPx: 2.5;
        readonly depth: "through";
        readonly depthWrite: true;
        readonly layer: 9;
    };
    readonly protractor: LineLook;
    readonly guide: LineLook;
    readonly tape: LineLook;
    readonly knife: LineLook;
    readonly charged: LineLook;
    /** 断口小垂线 / 轴刻度：线宽跟线稿粗细走（鼓包，不是另一种线）。 */
    readonly tick: {
        readonly widthPx: "edge";
        readonly depth: "visible";
    };
    readonly poolAxes: LineLook;
    readonly emptyAxes: LineLook;
    readonly originAxes: LineLook;
    readonly lock: LineLook;
    /** 选中的部件的外框（上岸表第 103 件，user 11-29「改成不涂选中色而是画外框吧」）。 */
    readonly selectionBox: LineLook;
    /** 打开的组件（正在编辑的那一层）的外框：和选中的部件一样的八个角、一样粗，颜色是灰（2026-12-07，user「框还是和选择的框一个样式，只是颜色不一样」）。 */
    readonly layerBox: LineLook;
    /** 预选（2026-11-30，user 11-30「拾取高亮也要清晰」）：边 / 面的边线 / 部件的外框，比选中的粗一点，压在边线上面。 */
    readonly preselect: {
        readonly widthPx: 2.5;
        readonly depth: "visible";
        readonly layer: 3;
    };
    /** 拾取高亮（UX 表第 6 件，user 11-30「拾取高亮也要清晰」）：比预选再粗一点、压在预选上面。 */
    readonly pick: {
        readonly widthPx: 3.5;
        readonly depth: "visible";
        readonly layer: 3.2;
    };
    readonly remove: {
        readonly widthPx: 3.5;
        readonly depth: "visible";
        readonly layer: 3.2;
    };
    readonly planeGizmo: LineLook;
    readonly xformGizmo: LineLook;
    /** 变换手柄的旋转环：比箭杆细（user 11-30「transform的弧线还是恢复360度的，然后细一点」）；拾取不看线宽。 */
    readonly xformRing: LineLook;
    /** 把手中心的记号（复制的圆圈加号）：压在把手所有小件的上面——正对着第一卦限的对角线看时，等比块正好落在中心上，记号不能被它盖住（2026-12-03）。 */
    readonly xformCenterMark: LineLook;
    /** 线块里没有的高亮边（被刮擦 / 检查标的软边）：后端边线自己的材质（shared），定死最后画（layer 2）。 */
    readonly markedEdge: {
        readonly widthPx: 1.6;
        readonly depth: "visible";
        readonly layer: 2;
        readonly shared: "edge";
    };
    /** 世界里的字（折线；排版在 translateAux 里）。 */
    readonly text: {
        readonly widthPx: 1;
        readonly depth: "visible";
        readonly layer: 3;
    };
};
declare const POINT_LOOKS: {
    readonly selVert: {
        readonly sizePx: 9;
        readonly shape: "round";
        readonly pull: 0.994;
        readonly depth: "visible";
        readonly layer: 4;
        readonly stage: 1;
    };
    readonly vert: {
        readonly sizePx: 5;
        readonly shape: "round";
        readonly pull: 0.996;
        readonly depth: "visible";
        readonly layer: 3;
        readonly stage: 1;
    };
    readonly seam: {
        readonly sizePx: 7;
        readonly shape: "round";
        readonly pull: 0.995;
        readonly depth: "visible";
        readonly layer: 3.5;
        readonly stage: 1;
    };
    /** 预选的点（2026-11-30）：比选中的点大一圈。 */
    readonly preselect: {
        readonly sizePx: 12;
        readonly shape: "round";
        readonly pull: 0.993;
        readonly depth: "visible";
        readonly layer: 4.5;
        readonly stage: 1;
    };
    /** 拾取高亮的点（UX 表第 6 件）：比预选的点再大一圈。 */
    readonly pick: {
        readonly sizePx: 14;
        readonly shape: "round";
        readonly pull: 0.992;
        readonly depth: "visible";
        readonly layer: 4.7;
        readonly stage: 1;
    };
    readonly remove: {
        readonly sizePx: 14;
        readonly shape: "round";
        readonly pull: 0.992;
        readonly depth: "visible";
        readonly layer: 4.7;
        readonly stage: 1;
    };
};
declare const MARKER_LOOKS: {
    readonly snap: {
        readonly geom: "sphere";
        readonly depth: "visible";
        readonly sizePx: 5;
    };
    readonly landing: {
        readonly geom: "ring";
        readonly depth: "through";
        readonly depthWrite: true;
        readonly alpha: 0.85;
        readonly doubleSide: true;
        readonly layer: 9;
    };
    readonly handle: {
        readonly geom: "box";
        readonly depth: "through";
        readonly layer: 10;
    };
    readonly xgCube: {
        readonly geom: "box";
        readonly depth: "through";
        readonly layer: 12;
    };
    readonly xgCenter: {
        readonly geom: "sphereHalf";
        readonly depth: "through";
        readonly layer: 12;
    };
    readonly xgCone: {
        readonly geom: "cone";
        readonly depth: "through";
        readonly layer: 12;
    };
    readonly xgPlane: {
        readonly geom: "plane";
        readonly depth: "through";
        readonly alpha: 0.85;
        readonly doubleSide: true;
        readonly layer: 12;
    };
};
declare const TRI_LOOKS: {
    readonly gizmoQuad: {
        readonly alpha: 0.12;
        readonly doubleSide: true;
        readonly depth: "through";
        readonly layer: 10;
    };
    /** 把手上扁平的箭头头部（倒角往外分的箭头：平躺在垂直于边的截面里；2026-12-03）：实心、不被挡。 */
    readonly xgFlatHead: {
        readonly doubleSide: true;
        readonly depth: "through";
        readonly layer: 12;
    };
    /** 预选的面（2026-11-30）：淡淡涂一层，边线另画。 */
    readonly preselect: {
        readonly alpha: 0.25;
        readonly doubleSide: true;
        readonly depth: "visible";
        readonly layer: 2.5;
    };
    /** 拾取高亮的面（UX 表第 6 件）：涂得比预选浓一点。 */
    readonly pick: {
        readonly alpha: 0.32;
        readonly doubleSide: true;
        readonly depth: "visible";
        readonly layer: 2.6;
    };
    readonly remove: {
        readonly alpha: 0.32;
        readonly doubleSide: true;
        readonly depth: "visible";
        readonly layer: 2.6;
    };
    /** 字的底板。 */
    readonly textPlate: {
        readonly doubleSide: true;
        readonly depth: "visible";
        readonly layer: 2.9;
    };
};
declare const SCREEN_LOOKS: {
    /** 框选 / 套索那一圈（UX 表第 37 件；以前页面上的 SVG：1 px、虚线 4 3）。排在后处理之后、画布原分辨率：像素化的画风里也是一条细线。 */
    readonly areaSelect: {
        readonly widthPx: 1;
        readonly dashPx: readonly [4, 3];
        readonly layer: 20;
        readonly stage: 1;
        readonly resolution: "native";
    };
};
declare const TEXT_LOOKS: {
    /** 空场景 X 轴上一格处的「1 m」（以前的位图字样式 scale：11 px、#7a776f、底色 = 背景、留白 3 / 1）。 */
    readonly unitLabel: {
        readonly emPx: 11;
        readonly minMainPx: 8;
        readonly padX: 3;
        readonly padY: 1;
        readonly ink: "labelInk";
        readonly plate: "paper";
    };
};
export type LineRole = keyof typeof LINE_LOOKS;
export type PointRole = keyof typeof POINT_LOOKS;
export type MarkerRole = keyof typeof MARKER_LOOKS;
export type TriRole = keyof typeof TRI_LOOKS;
export type TextRole = keyof typeof TEXT_LOOKS;
export type ScreenRole = keyof typeof SCREEN_LOOKS;
/** 一组线段（世界坐标，a b 成对）：colors = 每段一个颜色角色；没给 = 整组 color。 */
export interface AuxLines {
    readonly kind: "lines";
    readonly role: LineRole;
    readonly id: string;
    readonly key: string;
    readonly positions: readonly number[];
    readonly colors?: readonly AuxColor[];
    readonly color?: AuxColor;
}
/** 一组点：colors = 每点一个颜色角色；没给 = 整组 color。 */
export interface AuxPoints {
    readonly kind: "points";
    readonly role: PointRole;
    readonly id: string;
    readonly key: string;
    readonly positions: readonly number[];
    readonly colors?: readonly AuxColor[];
    readonly color?: AuxColor;
}
export interface AuxMarker {
    readonly kind: "marker";
    readonly role: MarkerRole;
    readonly id: string;
    readonly at: OverlayMarker["at"]; /** 不给 = 多大由画风表那一行的 sizePx 定。 */
    readonly scale?: OverlayMarker["scale"];
    readonly color: AuxColor;
    readonly orient?: OverlayMarker["orient"];
}
export interface AuxTris {
    readonly kind: "tris";
    readonly role: TriRole;
    readonly id: string;
    readonly key: string;
    readonly positions: readonly number[];
    readonly color: AuxColor;
}
/** 世界里的一行字：挂在 at、面朝相机、固定屏幕大小；anchor = 字在点的哪一侧，gapPx = 和点之间留几 CSS px。 */
export interface AuxText {
    readonly kind: "text";
    readonly role: TextRole;
    readonly id: string;
    readonly text: string;
    readonly at: Vec3;
    readonly anchor: "below" | "above" | "left" | "right" | "center";
    readonly gapPx?: number;
}
/** 屏幕坐标的一条折线（UX 表第 37 件）：点 = 画布本地 CSS 像素（左上角是原点，y 朝下）；closed = 末点连回首点。不在世界里，不跟相机动；没有屏幕的视图（XR）里不画。 */
export interface AuxScreenPath {
    readonly kind: "screenPath";
    readonly role: ScreenRole;
    readonly id: string;
    readonly points: readonly {
        readonly x: number;
        readonly y: number;
    }[];
    readonly closed: boolean;
    readonly color: AuxColor;
}
export type AuxItem = AuxLines | AuxPoints | AuxMarker | AuxTris | AuxText | AuxScreenPath;
/** 这个画风里一个颜色角色的值（底板色没被覆盖时跟画风环境的背景色走）。选中 / 将删 / 检查不在这：引擎每帧算好放在 ctx.status（视口设置 > 画风 > 全局默认），translateAux 直接用。 */
export declare function auxColor(look: Look, c: AuxColor): number;
/** 编辑器的语义项 → 小栗鼠的辅助几何项（照 ctx.look 这个画风推覆盖；字按 ctx 的量尺排）。键带上画风的缓存键：换画风 = 颜色可能变了，后端重建。 */
export declare function translateAux(items: readonly AuxItem[], ctx: OverlayCtx): OverlayItem[];
export {};
