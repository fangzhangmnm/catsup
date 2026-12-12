// controller/feel.ts —— 手感表：控制器里所有**连续量**（多少像素、多少毫秒、多少度）集中在这一张表，按设备分列；路由（什么手势 / 什么键 = 什么意思）是另一张表（stance.ts / 以后的键表）。
// created 2026-10-28 by Claude Fable 5.1（0.16 镜像 + UX 整理纪元；UX 心智模型 §2.5 / §2.7；账本 UX16）。
// user 10-28「进（设备 → 控制器） 关键是单双三击以及一些更复杂的逻辑需要一个集中整理的地方，然后鼠标和笔需要分开来调」「对，手感的连续量和路由的连续量分开来」。
// 纪律：每个量按自己的量纲独立定义（调参纪律，user 2026-09-08）；量纲写在名字或注释里；**值一个不改**（这一版 = 从各模块搬进来，零行为变更，出处见各段注释）。
// 这个文件零 import（除 type）——无头骑士守卫（test/stance.test.ts）管着。
import type { EpsSet } from "../systems/pointer-frame/index.ts";

// ---------- 度量基准（solver.ts，2026-09-06 user「吸附的语义还是屏幕大小…height+aspect 这个老 gl convention」）----------
/** 桌面帧的度量单位 = fovY 的 1/800 ≡ 800 px 高视口里的 px；所有桌面 ε 按它标定，实际按 vp.h / 800 等比缩放；VR 帧的单位 = 度。 */
export const REF_VP_H = 800;

// ---------- 吸附 / 拾取容差（桌面，单位 = fovY 的 1/800；原 solver.ts）----------
/** 求解器候选 ε：点 / 边 / 线（无限直线 & 轴线）/ 合成（角点）。line 5 → 3.5 =「点松线紧」试验（user 2026-09-07「可以试试」；B6）。 */
export const EPS = { point: 10, edge: 7, line: 3.5, combo: 12 } as const;
/** 取点基准容差 / 实体拾取容差。 */
export const SNAP_PX = 8, HIT_PX = 6;
/** 自由建模里点的拾取半径（同一套度量）：点比边好抓，常量不按大小比例（FM165 user「还是常量比较好」「大小成比例手感不好」）。 */
export const MESH_VERT_HIT_PX = 14;
/** 拾取几级都拾到了怎么分（src/systems/pick 的 PickShares：点对边、边对面、点对面三个比例，没有量纲）；一把工具优先哪一级 = 取哪一套（工具类型的 pickPriority）。
 *  2026-12-11，Claude Opus 5.5；user：「点线面的选择优先级应该对工具aware，比如extrude, insert优先面（现在小面点不到），bevel优先边」「我说的是优先级，不是全占」
 *  「比例你用常识思考一下，鼠标和笔，以及以后的vr，也许可以有多套，但是我觉得用不着」。一套，不分设备：设备的差别在容差的像素里，比例只在容差之内分。
 *  数是照常识定的，没在 user 的设备上调过：
 *    · point（默认，选、变换）：点对边 0.25 = 边两头各四分之一归点（之前单独的 MESH_POINT_SHARE）；边对面 0.25、点对面 0.5 = 小面的外圈归边、角上归点，中间归面。
 *    · face（挤出、插入）：点对边照旧 0.25；边对面 0.1、点对面 0.15 = 小面上边、点只留贴着的一圈，大半归面。大面上照旧是 6 px、14 px 的容差先到，挤边、挤点手感不变。
 *    · edge（倒角）：点对边 0.1 = 点只留两头各十分之一（按准了端点还能倒点）；边对面 0.5 = 小面的外半圈归边；点对面 0.25。 */
export const PICK_SHARES = {
  point: { pointEdge: 0.25, edgeFace: 0.25, pointFace: 0.5 },
  face: { pointEdge: 0.25, edgeFace: 0.1, pointFace: 0.15 },
  edge: { pointEdge: 0.1, edgeFace: 0.5, pointFace: 0.25 },
} as const satisfies Record<"point" | "edge" | "face", { pointEdge: number; edgeFace: number; pointFace: number }>;
/** 刷选（Blender 的 Select Circle）那个圆的半径，CSS px（照 800 px 高的视口，用的时候乘 unitPx）。照 Blender 的默认 25（2026-12-11，Claude Opus 5.5；没在 user 的设备上调过）。 */
export const CIRCLE_SELECT_PX = 25;
/** 第二点平面「近擦」容差：光标离含锚点膜的剪影这么近 = 仍算在那张膜上（滑出底边不翻面）。 */
export const PLANE_NEAR_PX = 24;
/** 1-D 轨迹与指针射线夹角小于这么多度 = 公垂点病态，该轨迹不参赛（2026-09-08 user「小屋子的侧面上画线的时候 z 轴对齐不见了」）。单位：度。 */
export const RAY_PARALLEL_DEG = 10;
/** 桌面帧的点按 / 拖动门槛（frameEps 里的 tap / drag；drag 按 vp.h / 800 缩放，tap 不缩）。 */
export const FRAME_TAP = 4, FRAME_DRAG = 16;

/** 硬表面对齐吸附的手感（上面这几样打成一包，形状 = src/systems/snap/align/solve.ts 的 SnapFeel）：调用吸附的一方递给吸附，吸附不 import 这张表（上岸表第 101 件，2026-11-29 Claude Opus 5.5）。 */
export const SNAP_FEEL = { eps: EPS, snapPx: SNAP_PX, hitPx: HIT_PX, planeNearPx: PLANE_NEAR_PX, tapPx: FRAME_TAP, dragPx: FRAME_DRAG, refVpH: REF_VP_H, rayParallelDeg: RAY_PARALLEL_DEG } as const;

// ---------- VR 帧容差（度；原 xr-pointer-frame.ts，独立的角度常量，不从视场推——user 2026-09-08 调参纪律）----------
export const EPS_VR_DEG: EpsSet = { point: 1.0, edge: 0.7, line: 0.5, combo: 1.2, hit: 1.0, snap: 0.8, planeNear: 2.0, tap: 0.4, drag: 1.2 };

// ---------- 点按族：一次按下是点还是拖、连着点了几下（原 tap-train.ts TAP_RULES）----------
/** 一种指针的点按规矩。距离一律本帧度量（桌面 fovY 的 1/800 ≈ 800 px 高视口里的 px）。 */
export interface TapRule {
  /** 连击窗口：上一下抬起 → 这一下按下 ≤ 这么久 (ms)。 */
  windowMs: number;
  /** 「快速的一点」：按下到抬起 ≤ 这么久 (ms)；只有快速的一点才让下一下偏向点。 */
  quickMs: number;
  /** 单独一下的点按容差：按下到抬起走了这么远以内 = 点。 */
  slop: number;
  /** 偏向点的那一下的容差（快速点之后、窗口里、落在上一下附近）。 */
  followSlop: number;
  /** 连击「同一处」：这一下按下的地方离上一下按下的地方这么近以内。 */
  reach: number;
}
/**
 * 按指针种类（鼠标 / 笔 / 手指——设备三个词，心智模型 §2.5）。鼠标 = 原样（4 / 6）。
 * 笔（2026-10-28 放宽；user「平板笔的双击三击太严了。判定改松一点。鼠标手感没问题」）：笔要抬起再落下，比鼠标慢、落点也散——窗口 350 → 500 ms、快速一点 250 → 350 ms、
 * 单独一下 4 → 6、跟进那一下 12 → 20（iPad mini 竖屏 ≈ 28 css px ≈ 4.7 mm）、同一处 12 → 24。手指版还没调（先是「手指画」开关下的现状）。
 */
export const TAP_RULES: Readonly<Record<string, TapRule>> = {   // 键 = 指针种类 mouse / pen / touch（string：调用方拿 pointerType 直接查）
  mouse: { windowMs: 350, quickMs: 250, slop: 4, followSlop: 4, reach: 6 },
  pen: { windowMs: 500, quickMs: 350, slop: 6, followSlop: 20, reach: 24 },
  touch: { windowMs: 350, quickMs: 250, slop: 4, followSlop: 16, reach: 16 },
};
/**
 * 桌面帧：本帧 1 个度量单位（fovY 的 1/800）折成多少 CSS px = 视口高度 ÷ 800。光标坐标、distTo 都是 CSS px，
 * 所以新程序里按屏幕距离判断的常量（拾取、吸附、点按容差、倒角的边……）一律乘它再比（2026-11-30 user「新程序做，收到这条规则上」）。
 * VR 帧的单位是度、常量另一套（EPS_VR_DEG），不走这个换算；新程序接 VR 时由那一帧自己给。
 */
export const unitPx = (vp: { readonly h: number }): number => vp.h / REF_VP_H;
/** 一种指针的点按规矩折成本帧 CSS px（时间不动；不认识的指针按鼠标）。 */
export function tapRulePx(device: string, vp: { readonly h: number }): TapRule {
  const r = TAP_RULES[device] ?? TAP_RULES.mouse, k = unitPx(vp);
  return { ...r, slop: r.slop * k, followSlop: r.followSlop * k, reach: r.reach * k };
}
/** 不认识的指针（VR 手柄等）：本帧自己的 tap 容差、不偏向；同一处 = 1.5 × tap。 */
export const FRAME_TAP_RULE = { windowMs: 350, quickMs: 250, reachK: 1.5 } as const;

// ---------- 指针路由里的时间 / 距离（原 app/gestures.ts）----------
/** 笔 / 手指长按 = 右键菜单（ms）。 */
export const LONG_PRESS_MS = 500;
/** 左柱小三角格的长按（弹出整组）：比通用长按短（user 10-28 夜「小三角需要长按的时间有点长」；以前 main.ts 里写死 450）。 */
export const RAIL_FLYOUT_PRESS_MS = 260;
/** 多指轻点（撤销 / 重做）：从最早触点落下算，超过这么久不算轻点（ms）；每根手指离各自起点超过这么远不算（CSS px）。 */
export const GESTURE_TAP_MAX_MS = 250, GESTURE_TAP_MAX_MOVE = 16;
/** 掌触门：笔尖活动后这么久内的多指轻点当手掌闪灭吞掉（ms）。 */
export const PALM_PEN_GUARD_MS = 600;
/** 掌触门（单指拖）：笔在屏上、或者笔最后一次活动（落、移、抬）到这一刻不到这么久，落下的手指当手掌（ms）。和轻点的 PALM_PEN_GUARD_MS 分开：
 *  三维里常常拖好之后马上用手指转视角，所以门要短（user 2026-12-11「首先是恢复那个防触的时间，但是改短一点，比如说三百或者一百五……先默认开了，把时间改短点试试看」；
 *  输入模块施工单第 9 刀第 3 项）。 */
export const PALM_DRAG_GUARD_MS = 150;
/** 幽灵指针：这么久没动静的触点在下一次按下前清掉（ms；iOS 偶尔丢 pointerup）。 */
export const STALE_TOUCH_MS = 8000;
/** 单指轻点（ms）。 */
export const SINGLE_TAP_MS = 250;
/** 手指双击（进出组件层级；user 10-28 夜「手指双击能不能也能进出hierarchy」）：两下之间最长多久、离得最远多远（CSS px）。 */
export const FINGER_DOUBLE_TAP_MS = 380, FINGER_DOUBLE_TAP_PX = 32;
/** 大动作解锁：笔按住拖的中途凑成的双指先当手掌，质心 / 指距累计动过这么多才解锁成相机（CSS px；user 2026-10-24「要不要大动作解锁」）。 */
export const UNLOCK_PX = 28;
// ---------- 滚轮（2026-12-02，Claude Opus 5.5；手势里滚轮改几刀 / 段数：照 Blender 环切、倒角）----------
/** 滚轮没给手势时缩放：滚一下视野乘（除）多少（原来写死在 src/user-space/input-devices/dom.ts 里，值没改）。 */
export const WHEEL_ZOOM_STEP = 1.1;
/** 滚轮一格折多少 CSS px（Windows 上的 Chrome / Edge 一格报 100；按行报的（Firefox，一格 3 行）照 WHEEL_LINE_PX 折）。一下报到这么多的一半以上 = 鼠标的格子，按格数算。 */
export const WHEEL_NOTCH_PX = 100, WHEEL_LINE_PX = 100 / 3;
/** 一下报得比半格少的（触控板、平滑滚动）：攒够这么多 CSS px 算一格；方向反过来时攒的清零。 */
export const WHEEL_SMOOTH_NOTCH_PX = 50;

// ---------- 抬笔结算（A21；原 editor.ts）：抬笔前那一下抖动不算数 ----------
/** 抬笔结算三个物理量，各自量纲独立：松手前这么久内的停留帧才算（ms）/ 最后一帧停够这么久就按最后一帧（ms）/ 停留至少这么久才算停留（ms）/ 停留的位移上限（CSS px @800 高）。 */
export const RELEASE_WINDOW_MS = 150, FINAL_HOLD_MS = 100, MIN_DWELL_MS = 40, HOLD_PX = 4;
/** 抬笔小滑上限（CSS px @800 高）：停留帧与最后一帧相距超过它 = 不是抖动是挪动，按最后一帧。 */
export const DWELL_SLIP_PX = 24;

// ---------- 重按（笔的设计稿 ai-docs/20261113-freeform-pen-grammar.md 第二节第 5、6 条；判法在 controller/hard-press.ts）----------
/**
 * 重按 = 短时间里压力猛地变重。压力 0..1（PointerEvent.pressure），时间 ms（事件时间）。各量独立：
 * riseMs = 要在多久以内涨够 / riseMin + riseRel × 底 = 要比底高出多少（无量纲，跟着底走）/ startFrac = 点取在涨到这一成之前那一刻 /
 * downMs = 落笔那一段多长（这一段只看够不够重）/ downHeavy = 落笔那一段到这么重 = 重按 / rearmFrac = 压力退回底到峰的这一成以下才认下一次。
 * 初值照 Apple Pencil 的常识定（轻轻贴着滑 ≈ 0.1–0.25，用力按 ≈ 0.5 以上），**没在 user 的设备上量过**（2026-11-13 Claude Opus 5.5）；真机不合手改这里。
 * downHeavy 比 0.5 大：不报压感的笔恒报 0.5，不能让它每次落笔都算重按。
 */
export const HARD_PRESS = { riseMs: 100, riseMin: 0.12, riseRel: 0.5, startFrac: 0.25, downMs: 100, downHeavy: 0.6, rearmFrac: 0.5 } as const;
/**
 * 抬笔宽限（ms；笔的设计稿第三节）：用重按的工具里，报压感的笔抬起先等这么久，其间又落下 = 当没断过（有的屏会突然断触一下），过了才算抬笔。
 * user 嫌 0.2 秒太长（防的是硬件抖动，要跟手）；统筹提 0.05 秒（断触只有一两次采样那么短，人故意抬再落最快也要一百多毫秒），user 没回，先按它做；设置里能改（app 记在设备上）。
 */
export const LIFT_GRACE_MS = 50;

// ---------- 充能（硬表面：悬停停留的点 / 边进充能集；原 editor.ts trackCharge 默认）----------
export const CHARGE_DWELL_MS = 300;

// ---------- 把手（CSS px / 度；原 plane-gizmo.ts / transform-gizmo.ts / view-gizmo.ts）----------
/** 平面把手（镜像面）：方块半边长 / 把手捕获半径（CSS px）/ 转动一档（度）/ 法线离帧的某根轴这么近就吸正（度）。 */
export const GIZMO_PX = 64, HANDLE_PX = 16, ROT_STEP_DEG = 15, AXIS_SNAP_DEG = 4;
/**
 * 变换把手（CSS px；2026-10-26 user「然后比例也不对，看的好难受」+ 坦克截图：照 Blender 合在一起的样子——环小、箭头在环外、轴上缩放块在环里，环和箭头不相交）：
 * 等比缩放块离轴心右上各多少 / 箭头尖离原点 / 箭头从原点外多少开始 / 单轴缩放块离原点 / 缩放块半边长 / 旋转环半径 / 平面块中心离轴心（沿两根轴各）/ 平面块半边长。
 */
/** 变换的等比块（CSS px）：黄色小方块，沿三根轴正方向的对角线、离原点这么远 = 落在三个旋转环围出的那一角里，跟着手柄转；拖它 = 等比缩放。
 *  经过（都是 2026-11-30）：屏上中心右上方 34 px（user「位置也怪」）→ 这一角的黄方块 → 最外面一圈黄环（80 px）→ 回到这一角的黄方块（user「换成小块」；
 *  统筹的理由：在三根正轴中间，一看就是三根轴一起缩；只有视线正好顺着这条对角线时会和中心叠在一起）。
 *  视线环（屏幕空间的旋转环）和三个旋转环一样大，用 XG_RING_PX，不另立数。
 *  旋转环：同日先改成只画第一象限 15°–75°，后又改回整圈、线画细（user 11-30「transform的弧线还是恢复360度的，然后细一点，但是拾取范围不要太窄」）；
 *  细多少归画风表 xformRing 那一行，拾取照旧按 HIT_PX，不跟线宽走。 */
/*  2026-12-11（user「轴环只做180度，就是用视口的那个环截断一下」「然后保持原有大小」「然后缩放放在箭头外面」「然后黄色的缩放放在球外面」）：
 *  三个旋转环只画朝镜头的半圈（视线环那个面截掉后半圈；正对镜头时整圈）；轴上缩放块搬到箭头尖外面（110，箭头尖 100）；
 *  等比块搬到视线环外面（74，在屏幕上量：朝镜头的那一角的方向），不再落在三个环围出的那一角里。 */
export const XG_UNIFORM_PX = 74;
export const XG_UNIFORM_OFFSET_PX = 34, XG_ARROW_PX = 100, XG_ARROW_START_PX = 64, XG_SCALE_PX = 110, XG_CUBE_PX = 3.5, XG_RING_PX = 56, XG_PLANE_PX = 20, XG_PLANE_HALF_PX = 5.5;   // 平面片半边 4.5 → 5.5（user 2026-12-11「平面可以稍微大一点点」）
/** 只有轴、没有环的手柄（挪那一家；变换只给挪的时候，比如选区只有一个点）：箭头不用绕开环，往里收（user 2026-12-11「只有轴的时候可以画的小一点啊」）。箭杆从这里起 / 箭头尖在这里（CSS px）。 */
export const XG_COMPACT_ARROW_START_PX = 22, XG_COMPACT_ARROW_PX = 66;
/** 导航把手上的拖柄：按下后挪过这么多才算拖（CSS px；笔点下去手抖几 px 不误缩放）。 */
export const VIEW_GIZMO_DRAG_SLOP_PX = 6;
/** 按住修饰键多久不按别的键 = 状态行露出「这一层按住它是什么」（接线清单第 5 条；比长按短：是看一眼，不是动作）。毫秒。 */
export const MOD_PEEK_MS = 450;

// 没搬进来、留在各自模块里的连续量（它们是别的深模块自己的表，这里只是索引）：
//   触屏摇杆 player/touch-stick.ts STICK（CSS px / 比例）+ TOUCH_LOOK_RAD_PER_PX；步行转头 app/locomotion.ts LOOK_SENS（rad / px）；
//   顶点小点 / 线宽 render3.ts（设备像素）；吸附候选的层级权重 solver.ts TIER_EPS / TIER_DIST（无量纲，偏路由）。

// ---------- 轴键的约束（锁的一轮第一步，2026-11-13 Claude Opus 5.5；controller/axis-constraint.ts；设计稿 ai-docs/20261113-axis-constraint-module-design.md）----------
/** 两个方向算「平行」（夹角或补角不超过它）/ 一个方向算「在面里」（和法向的夹角离 90° 不超过它）的门槛。单位：度。设计稿 2.1「先取 1 度」。 */
export const AXIS_PARALLEL_DEG = 1;

// ---------- 锁面拖动（白模 W-13，2026-11-11 Claude Opus 5.5；controller/lock-drag.ts）----------
/** 光标射线和锁着的面的夹角余弦不大于它 = 视线贴着面：不用交点、退回投影（≈ 2.9°；和硬表面 editor.ts lockToPlane 的 0.05 同一个数）。无量纲。 */
export const LOCK_GRAZE_COS = 0.05;
/** 锁面拖动一下最远走多少：几个画面高（在抓住的点那个深度、垂直于按下那条射线量）。 */
export const LOCK_DRAG_MAX_SCREENS = 10;
