/** 词：语义，闭集。加一个词 = 这里加一个名字 + 画风的函数里答它，渲染引擎不用改。 */
export type UxWord = "selected" | "active" | "hover" | "scrub" | "warn" | "edit_edge" | "edit_point" | "soft_edge" | "outside" | "preselect" | "pick" | "remove" | "gizmo" | "snap" | "lock_axis" | "selection_box" | "layer_box" | "area_select";
/** 限定：把手和锁轴线 = 哪根轴（single = 只有一种拖法的把手，不分轴；uniform = 等比；view = 视线环；center = 中心）；吸附 = 哪一种。 */
export type UxWhich = "x" | "y" | "z" | "single" | "uniform" | "view" | "center" | "endpoint" | "on_edge" | "on_face" | "inferred";
/** 档：编辑辅助在像素化的画面里怎么画（接口工单第 9 刀；user 2026-12-16「就是分像素化和不像素化，然后像素化里面分量化和不量化」）。人选的或者编辑辅助的表说的；auto = 画风的函数照这块屏定。 */
/** 一起换档的一组词：gizmo 把手、吸附点、锁轴线；element 点线面。哪个词归哪一组 = src/user-space/interaction/edit-aids.ts。 */
export type UxTierGroup = "gizmo" | "element";
export type UxTier = "unpixelated" | "pixelated" | "pixelated_quantized";
/** 状态：hot = 指着或者拖着的那一个。 */
export type UxState = "idle" | "hot";
/** 一样东西的限定和状态（一组线里可以每段各一份）。 */
export interface UxTone {
    readonly which?: UxWhich;
    readonly state?: UxState;
}
/** 把手上的零件。UX 说是哪个零件，长什么形状（圆锥还是方块）画风答（user 12-15：「算画风吧，因为窄分辨率的时候可能得换」）。
 *  线的零件：shaft = 箭杆和可以拖的环；ring = 旋转环；center_mark = 中心的记号。实心的零件：arrow_head / scale_handle / center / plane_handle。面的零件：flat_arrow_head = 平躺的箭头头部。 */
export type UxLinePart = "shaft" | "ring" | "center_mark";
export type UxSolidPart = "arrow_head" | "scale_handle" | "center" | "plane_handle";
export type UxFacePart = "flat_arrow_head";
export interface UxVec {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
/** 世界里的一组线段（a b 成对）。tones = 每段一份限定和状态；没给 = 整组 tone。 */
export interface UxLines {
    readonly geometry: "lines";
    readonly word: UxWord;
    readonly part?: UxLinePart;
    readonly id: string;
    readonly key: string;
    readonly positions: readonly number[];
    readonly tone?: UxTone;
    readonly tones?: readonly UxTone[];
}
/** 世界里的一组点。 */
export interface UxPoints {
    readonly geometry: "points";
    readonly word: UxWord;
    readonly id: string;
    readonly key: string;
    readonly positions: readonly number[];
    readonly tone?: UxTone;
}
/** 世界里的一组三角形（一张面，或者把手上一块平的零件）。 */
export interface UxFaces {
    readonly geometry: "faces";
    readonly word: UxWord;
    readonly part?: UxFacePart;
    readonly id: string;
    readonly key: string;
    readonly positions: readonly number[];
    readonly tone?: UxTone;
}
/** 把手上一个实心的零件：在哪、多大（世界长度）、朝哪。 */
export interface UxSolid {
    readonly geometry: "solid";
    readonly word: UxWord;
    readonly part: UxSolidPart;
    readonly id: string;
    readonly at: UxVec;
    readonly size: number | UxVec;
    readonly orient?: {
        readonly kind: "upTo";
        readonly dir: UxVec;
    } | {
        readonly kind: "basis";
        readonly x: UxVec;
        readonly y: UxVec;
        readonly z: UxVec;
    };
    readonly tone?: UxTone;
}
/** 屏幕坐标的一条折线：点 = 画布本地 CSS 像素（左上角是原点，y 朝下）；closed = 末点连回首点。没有屏幕的视图（XR）里不画。 */
export interface UxScreenPath {
    readonly geometry: "screen_path";
    readonly word: UxWord;
    readonly id: string;
    readonly points: readonly {
        readonly x: number;
        readonly y: number;
    }[];
    readonly closed: boolean;
    readonly tone?: UxTone;
}
/** 内容里的一份摆放：哪一份几何（pool = 那份几何的 GUID）的哪一个摆放（id = 摆放表的那一行）。只算这个摆放自己的几何，不算它的孩子。 */
export interface UxPlacement {
    readonly pool: string;
    readonly id: number;
}
/** 一份摆放上的图元，不带坐标。element = 哪一种图元：edges 边 / smooth_edges 软边（evaluated 之后不是棱的边）/ points 点 / faces 面 / look_lines 画风自己这一刻画在它上面的那些线；
 *  rows = 那张表的哪几行（不给 = 这个摆放上的全部）。 */
export interface UxOfPlacement {
    readonly geometry: "placement";
    readonly word: UxWord;
    readonly id: string;
    readonly placement: UxPlacement;
    readonly element: "edges" | "smooth_edges" | "points" | "faces" | "look_lines";
    readonly rows?: readonly number[];
    readonly tone?: UxTone;
}
/** UX 交的一项。 */
export type UxItem = UxLines | UxPoints | UxFaces | UxSolid | UxScreenPath | UxOfPlacement;
