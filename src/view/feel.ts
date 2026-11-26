// src/view/feel.ts —— 新的线的手感表：指针那一层所有连续量（多少像素、多少度）集中在这一处，住指针的度量（pointer-frame.ts）旁边。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第三十六刀；落点照统筹 11-26：「所有手感的连续量集中一处」新的线也守这一条，
//   工具的底座那一刀接着往里加点按、长按、充能这些）。
// 和老的 src/controller/feel.ts 同名同值（单位说明照抄），老程序清掉时那一份删。老文件一个字不动；不加守卫比两份。
// 只放常数，不 import 别的。

// ---------- 度量基准 ----------
/** 桌面帧的度量单位 = fovY 的 1/800 ≡ 800 px 高视口里的 px；所有桌面 ε 按它标定，实际按 vp.h / 800 等比缩放；VR 帧的单位 = 度。 */
export const REF_VP_H = 800;

// ---------- 吸附 / 拾取容差（桌面，单位 = fovY 的 1/800）----------
/** 求解器候选 ε：点 / 边 / 线（无限直线 & 轴线）/ 合成（角点）。line 5 → 3.5 =「点松线紧」试验（user 2026-09-07「可以试试」；B6）。 */
export const EPS = { point: 10, edge: 7, line: 3.5, combo: 12 } as const;
/** 取点基准容差 / 实体拾取容差。 */
export const SNAP_PX = 8, HIT_PX = 6;
/** 自由建模里点的拾取半径（同一套度量）：点比边好抓，常量不按大小比例（FM165 user「还是常量比较好」「大小成比例手感不好」）。 */
export const MESH_VERT_HIT_PX = 14;
/** 第二点平面「近擦」容差：光标离含锚点膜的剪影这么近 = 仍算在那张膜上（滑出底边不翻面）。 */
export const PLANE_NEAR_PX = 24;
/** 1-D 轨迹与指针射线夹角小于这么多度 = 公垂点病态，该轨迹不参赛（2026-09-08 user「小屋子的侧面上画线的时候 z 轴对齐不见了」）。单位：度。 */
export const RAY_PARALLEL_DEG = 10;
/** 桌面帧的点按 / 拖动门槛（frameEps 里的 tap / drag；drag 按 vp.h / 800 缩放，tap 不缩）。 */
export const FRAME_TAP = 4, FRAME_DRAG = 16;
