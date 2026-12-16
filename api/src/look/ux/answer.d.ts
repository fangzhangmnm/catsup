import type { LookFacts, SelectionSet } from "./facts.ts";
import type { UxFacePart, UxLinePart, UxSolidPart, UxState, UxWhich, UxWord } from "./words.ts";
/** 图元：交来的几何是哪一种（screen_line = 屏幕坐标的折线）。 */
export type UxPrimitive = "line" | "point" | "face" | "solid" | "screen_line";
export interface UxQuery {
    readonly word: UxWord;
    readonly primitive: UxPrimitive;
    readonly part?: UxLinePart | UxSolidPart | UxFacePart;
    readonly which?: UxWhich;
    readonly state?: UxState;
}
/** 画风答的几格。 */
export interface UxAnswer {
    /** 颜色（sRGB）、涂多浓（不写 = 1）。 */
    readonly color: number;
    readonly alpha?: number;
    /** 线的粗细、点的大小（CSS 像素）。不写 = 这一样多大不归这一格：实心的零件是 UX 给的世界长度；指着一份摆放的边 = 跟线稿粗细走（视图里那一格，不是画风的值）。 */
    readonly size_px?: number;
    /** 形状。线：solid 实线 / dashed 虚线（dash_px = 画几个 CSS 像素、空几个）；点：disc 平的圆点 / ball 小球；面：fill 涂 / outline 不涂、画它那一圈边（这时别的几格说的是那一圈边）；零件：cone / box / half_sphere / plane。 */
    readonly shape: "solid" | "dashed" | "disc" | "ball" | "fill" | "outline" | "cone" | "box" | "half_sphere" | "plane";
    readonly dash_px?: readonly [number, number];
    /** 被挡住时：hide 不画 / same 照画 / faint 被挡住的那一段淡淡地画（涂多浓 = occluded_alpha，颜色和粗细跟没挡住的一样）。 */
    readonly occluded: "hide" | "same" | "faint";
    readonly occluded_alpha?: number;
    /** 叠放次序（大的压在上面）；不写 = 引擎的缺省（盖在面上的：垫在网格、坐标轴和线底下）。 */
    readonly layer?: number;
    /** 过不过后处理：content 跟内容（描边、量化、抖动都过）/ after_post 排在后处理之后（还在像素格上）。 */
    readonly stage: "content" | "after_post";
    /** 画面的像素 / 画布原分辨率。 */
    readonly resolution: "render" | "native";
    /** 点往相机拉多少（现在的引擎画点要的数；深度的做法在点上也收干净之后拿掉）。 */
    readonly nudge?: number;
    /** 指着一份摆放的边才有意思：true = 这一样画着的那份摆放上，画风的线不画，由这一样顶替（user 12-14：那一层两样都要画时画编辑线）。不写 = 两样都画，这一样盖在上面。 */
    readonly replaces_look_lines?: boolean;
    /** 盖在面上的才有意思：画上的洞（透明的地方）盖不盖。true = 洞里也涂（选中的是整张面，user 12-16）；不写 = 只盖画出来的地方。 */
    readonly covers_holes?: boolean;
}
/** 本机的偏好：本机的选中色（整组换掉画风推荐的那一套；scrub、warn = 将删、检查让开到的颜色，不给 = 用画风的警示色）。 */
export interface DeviceSelection extends Omit<SelectionSet, "warn" | "keep"> {
    readonly scrub?: number;
    readonly warn?: number;
}
export interface UxPreferences {
    readonly selection: DeviceSelection | null;
}
/** 视图的编辑辅助里函数要知道的：reveals_occluded = 哪些词的线被挡住的那一段也画（X 光；哪几族归它管在 src/user-space/interaction/edit-aids.ts 的表里）。淡成什么样在这里答。 */
export interface UxSwitches {
    readonly reveals_occluded: readonly UxWord[];
}
/** 这个画风的函数（一份事实、一份偏好、一组开关一个）。key = 换了其中一样就变的缓存键。 */
export interface UxLook {
    answer(q: UxQuery): UxAnswer;
    readonly key: string;
}
/** 这个画风的函数。 */
export declare function uxLookOf(facts: LookFacts, prefs: UxPreferences, switches?: UxSwitches): UxLook;
