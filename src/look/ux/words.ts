// src/look/ux/words.ts —— 画风和 UX 之间的接口：词表的类型，和 UX 交的一项的样子。
// created 2026-12-16 by Claude Fable 5.2（画风和 UX 之间的接口工单第 3 刀；定义 = golden《画风的定义》第六节）。
// user 12-15：「我想画风和UX（比如各种gizmos，叠加层，选择）之间收一个中心化的窄接口」「这个思路好……而是一个函数」。
//
// UX（交互外围、把手、高亮、外框）只 import 这一个文件，而且只拿类型：
//   · UX 说「这是什么」= 一个词（UxWord），可以带一个限定（哪根轴、哪种吸附）和状态（指着没有），加上几何从哪来。
//   · 不带颜色值、像素数、深度怎么比、叠放次序；不替画风合并词（现在同色的两样也交两个词）。
//   · 图元是线、点还是面由交来的几何定，不写在词里（「预选」一个词，线、点、面各自怎么画是画风的函数答的）。
// 每个词长什么样只在画风的函数里（./answer.ts）；这个文件里没有任何值。守卫 = test/look-ux-guard.test.ts。
// 几何从哪来两种：自带坐标的（lines / points / faces / solid / screen_path），和指着一份摆放的（placement：不带坐标，画的人照那份摆放现在的几何取；接口工单第 4 刀加）。
// 指着一份摆放的现在有：全部边、全部软边、全部点、某几行的边、点、面，全部的面，画风自己画的线。

/** 词：语义，闭集。加一个词 = 这里加一个名字 + 画风的函数里答它，渲染引擎不用改。 */
export type UxWord =
  // 选区
  | "selected" | "active" | "hover" | "scrub" | "warn"
  // 编辑叠加层（正在编辑的那一层）
  | "edit_edge" | "edit_point" | "soft_edge"
  // 打开着一个组件时，它外面的东西（变淡）
  | "outside"
  // 预选和拾取
  | "preselect" | "pick" | "remove"
  // 把手、吸附和引导
  | "gizmo" | "snap" | "lock_axis"
  // 外框、框选
  | "selection_box" | "layer_box" | "area_select";

/** 限定：把手和锁轴线 = 哪根轴（single = 只有一种拖法的把手，不分轴；uniform = 等比；view = 视线环；center = 中心）；吸附 = 哪一种。 */
export type UxWhich = "x" | "y" | "z" | "single" | "uniform" | "view" | "center" | "endpoint" | "on_edge" | "on_face" | "inferred";
/** 档：编辑辅助在像素化的画面里怎么画（接口工单第 9 刀；user 2026-12-16「就是分像素化和不像素化，然后像素化里面分量化和不量化」）。人选的或者编辑辅助的表说的；auto = 画风的函数照这块屏定。 */
/** 一起换档的一组词：gizmo 把手、吸附点、锁轴线；element 点线面。哪个词归哪一组 = src/user-space/interaction/edit-aids.ts。 */
export type UxTierGroup = "gizmo" | "element";
export type UxTier = "unpixelated" | "pixelated" | "pixelated_quantized";
/** 状态：hot = 指着或者拖着的那一个。 */
export type UxState = "idle" | "hot";
/** 一样东西的限定和状态（一组线里可以每段各一份）。 */
export interface UxTone { readonly which?: UxWhich; readonly state?: UxState }

/** 把手上的零件。UX 说是哪个零件，长什么形状（圆锥还是方块）画风答（user 12-15：「算画风吧，因为窄分辨率的时候可能得换」）。
 *  线的零件：shaft = 箭杆和可以拖的环；ring = 旋转环；center_mark = 中心的记号。实心的零件：arrow_head / scale_handle / center / plane_handle。面的零件：flat_arrow_head = 平躺的箭头头部。 */
export type UxLinePart = "shaft" | "ring" | "center_mark";
export type UxSolidPart = "arrow_head" | "scale_handle" | "center" | "plane_handle";
export type UxFacePart = "flat_arrow_head";

export interface UxVec { readonly x: number; readonly y: number; readonly z: number }

/** 世界里的一组线段（a b 成对）。tones = 每段一份限定和状态；没给 = 整组 tone。 */
export interface UxLines { readonly geometry: "lines"; readonly word: UxWord; readonly part?: UxLinePart; readonly id: string; readonly key: string; readonly positions: readonly number[]; readonly tone?: UxTone; readonly tones?: readonly UxTone[] }
/** 世界里的一组点。 */
export interface UxPoints { readonly geometry: "points"; readonly word: UxWord; readonly id: string; readonly key: string; readonly positions: readonly number[]; readonly tone?: UxTone }
/** 世界里的一组三角形（一张面，或者把手上一块平的零件）。 */
export interface UxFaces { readonly geometry: "faces"; readonly word: UxWord; readonly part?: UxFacePart; readonly id: string; readonly key: string; readonly positions: readonly number[]; readonly tone?: UxTone }
/** 把手上一个实心的零件：在哪、多大（世界长度）、朝哪。 */
export interface UxSolid { readonly geometry: "solid"; readonly word: UxWord; readonly part: UxSolidPart; readonly id: string; readonly at: UxVec; readonly size: number | UxVec; readonly orient?: { readonly kind: "upTo"; readonly dir: UxVec } | { readonly kind: "basis"; readonly x: UxVec; readonly y: UxVec; readonly z: UxVec }; readonly tone?: UxTone }
/** 屏幕坐标的一条折线：点 = 画布本地 CSS 像素（左上角是原点，y 朝下）；closed = 末点连回首点。没有屏幕的视图（XR）里不画。 */
export interface UxScreenPath { readonly geometry: "screen_path"; readonly word: UxWord; readonly id: string; readonly points: readonly { readonly x: number; readonly y: number }[]; readonly closed: boolean; readonly tone?: UxTone }
/** 内容里的一份摆放：哪一份几何（pool = 那份几何的 GUID）的哪一个摆放（id = 摆放表的那一行）。只算这个摆放自己的几何，不算它的孩子。 */
export interface UxPlacement { readonly pool: string; readonly id: number }
/** 一份摆放上的图元，不带坐标。element = 哪一种图元：edges 边 / smooth_edges 软边（evaluated 之后不是棱的边）/ points 点 / faces 面 / look_lines 画风自己这一刻画在它上面的那些线；
 *  rows = 那张表的哪几行（不给 = 这个摆放上的全部）。 */
export interface UxOfPlacement { readonly geometry: "placement"; readonly word: UxWord; readonly id: string; readonly placement: UxPlacement; readonly element: "edges" | "smooth_edges" | "points" | "faces" | "look_lines"; readonly rows?: readonly number[]; readonly tone?: UxTone }
/** UX 交的一项。 */
export type UxItem = UxLines | UxPoints | UxFaces | UxSolid | UxScreenPath | UxOfPlacement;
