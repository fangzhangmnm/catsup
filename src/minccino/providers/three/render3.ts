// minccino/backend/three/render3.ts —— three.js 后端（Tron 第一刀步 5 从 src/editor/render3.ts 整个搬进笼子；旧位置只剩转出口）。
// 边界纪律：three 只在 src/minccino/backend/three/ 出现（build.sh 0.7 + 守卫 ①）；相机数学在 src/view/camera.ts、拾取在 src/systems/pick（都不碰 three）。
// 6c（v0.17.9）起**零内容层 import**（守卫 ③′ 棘轮清零）：相机 / 视口 / 坐标架 / 材质 / XR 姿态全是引擎契约里的同形类型；选中高亮经叠加层契约（OverlayFaces + "edge" 线）；
// 场景包围球和内容键由流提供者给；计时走 PerfSink。编辑器的 ViewState 住 editor/view-state.ts，后端只看 FrameInput。
// created by Claude Fable 5 2026-09-01（playground 耗材版）；**Workbench 雏形重写 2026-09-06 by Claude Fable 5.1**
//   （user：「perspective camera」「所有的面同一层灰色，好看一点」「线之间的 z fighting 和有时候有些线看不见…现在需要好好处理」
//    「可以开始做 workbench(blender renderer) 雏形」）。
// **retained-mode 重写 2026-09-07 by Claude Fable 5.1**（VR 首轮反馈；user：「你优化过 drawcall 吗……别还是当 direct mode 画的……」
//   「背景比如轴，地板网格也可以 batch」「尽量打包东西尽量少」）——此前每帧 dispose 整组 + 每张膜一个 Mesh/材质/earcut（direct mode），
//   XR 90 Hz 下就是 CPU 与 GC 的主要开销。现在：
//   - **draw call 清单（常态 3 个）**：① 网格+三轴 = 一份 LineSegments2（顶点色）；② 全部膜 = 一份 BufferGeometry（位置/法向/顶点色）
//     + 一个 ShaderMaterial（光照在 shader 里算，光向是 uniform，头一转不重建）；③ 全部边 = 一份 LineSegments2（顶点色分类别）。
//     吸附提示线 / 吸附小球 / teleport 弧线与落点环 = 持久节点，只在出现时 visible，各 +1。
//   - **缓存键**：膜几何键 = 内核身份 + revision + 选区/悬停；边几何键 = 内核身份 + revision + 选区/刮擦/悬停。键不变 = 零重建、零分配；
//     预演影子副本每次更新都是新 Kernel 对象（editor.ts clone），身份变 = 自然失效。
//   - 每帧只做：相机同步、光向 uniform、键比对、指示物位姿。不 new 几何/材质（除了键变时的那一次）。
//
// Workbench 雏形 = Blender 实体模式的观感：
//   - 面：统一灰、不透明、**按法向的平光**（key light 钉在相机系：|n·L| 映射亮度，双面对称、零灯光配置；颜色在 sRGB 空间直接乘亮度，
//     shader 不再过 colorspace 编码——与旧版 shade() 逐像素同值）；选中/悬停换蓝灰色。
//   - 边（0.9.2 翻案，user 2026-10-21「线稿能不能不要用实体的几何，而是用带像素宽度的线，不然vr很难看，pc也很卡通，伤性能」）：
//     **默认 = 原生 GL 线（THREE.LineSegments，1 设备像素，2 顶点/段，最省）**；选中 / 刮擦 / 悬停的边仍走粗线（要看得见）；
//     视图菜单「粗线稿」= 全部边走粗线（旧默认，setLineStyle("thick")）。线露不露 = line-visibility.ts。
//     旧注：1px LineBasicMaterial 在 iPad DPR2 下细成半 CSS 像素 = 「有些线看不见」的真身之一——所以粗线留作选项，不删。
//     粗线 = three addons LineSegments2（屏幕像素宽，DPR 无关），和 1 像素线同一个判断（line-visibility.ts）。
//   - 相机：两制（cam.projection）——正交 OrthographicCamera / 透视 PerspectiveCamera，near/far 随眼距布置（小零件贴近也不裁）。
//   - 顶点点不再常显（SU 观感）；吸附指示按屏幕像素定尺寸（透视按深度换算；XR 按角尺寸，比桌面小一半——user「vr 里面点球太大了」），
//     **走深度测试**（墙后的吸附点不再透视穿墙——user「workbench 的遮挡逻辑还是应该做好」）；充能源点不再显示（user「充能的点能不能不显示」，
//     机制照旧，对齐命中时提示线仍会出现）。
//   - XR 画质：three 默认 fixed foveation = 1.0（周边降分辨率）——白底细线是最吃这个的场景，本文件默认关到 0；framebuffer 缩放 1.0；
//     两者可由 setXRQuality 覆盖（main.ts 读 URL ?xrfov= ?xrscale= 给真机 A/B）。粗线的 resolution/linewidth 在 XR 每帧按每眼 viewport 换算
//     （此前沿用桌面 canvas 尺寸——XR 里线宽/纵横比都是错的）。
// edited 2026-11-26 by Claude Opus 5.5（Catsup小弟，大刀第四十五刀「引擎手里的那一份进名单」）：每份几何 / 位置表收到时顺手拍摘要（contract/scene-source.ts 的 geometryDigest / placementsDigest，只留摘要不留数组）；HeldSource 三样：takeSource / refetchSource / held。

import * as THREE from "three";
import { LineSegments2 } from "../../../vendor/three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "../../../vendor/three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "../../../vendor/three/addons/lines/LineMaterial.js";
import { PROFILE_LINE_VERTEX } from "./profile-line-shader.ts";
import { contourLineMaterial, LINE_EDGES_GPU, plainLineMaterial } from "./contour-line-material.ts";
import { AXES_ORDER, FacePlanes, GRID_ORDER, LINE_ORDER, VIS_FRAG, lineVisibilityFragment, lineVisibilityThickVertex, useAxisVisibility, useGridVisibility, useLineVisibility } from "./line-visibility.ts";
import { OverlayLinesDrawer, linToSrgb, setLineGeometry } from "./overlay-lines.ts";
import { Residency, type ResidentId, residentsOf, pixelSky as isPixelSky } from "./residency.ts";
import { OverlayMarksDrawer, pointMaterial } from "./overlay-marks.ts";
import type { OverlayCtx, OverlayItem, OverlayLines } from "../../overlay/index.ts";
import type { RenderProvider, MarkAccent, XRFacade, XRHand, XRRigPose, XRRay, LineStyle, ProviderCaps, FrameInput, Mark, FaceSlot, LineSlot, PointSlot, PointLook, SoftEdgeLook } from "../../index.ts";
import { DEFAULT_VIEW_BUDGET, GRID_FINEST_PX, ladderWindow, WORLD_FRAME3, planFrame, checkBudget, type BudgetReport, type CameraSource, type Frame3, type Measurement, type PassDecl, type Vec3, type View, type ViewportSize, type Xform12 } from "../../index.ts";   // 视图 + frame graph（步 4）；相机来源 / 视口 / 坐标架（6c）
import { bevelColumns, type BevelColumns } from "./bevel-edges.ts";
import { geometryDigest, placementsDigest, LINE_FLAG, type Held, type HeldJson, type SceneSource, type SceneCursor, type PoolId, type PoolGeometry, type TextureId } from "../../contract/scene-source.ts";   // 内容那一道：开账、取账、逐份拿（大刀第三十三刀）
import { PALETTE } from "../../palette.ts";
import { hexToLinear } from "../../overlay/index.ts";
import { NOOP_PERF, type PerfSink } from "../../perf.ts";
import { isStyled, recipePasses, compileLook, ENGINE_PLAIN_LOOK, type MarkColors, type Recipe, type ScreenRecipe } from "../../recipe/index.ts";
import type { Look } from "../../contract/look.ts";
import { PixelScreen, FILL_SHELL_PX } from "./screen-pixel.ts";
import { AoBaker } from "./ao-bake.ts";
import { PaperMaterials } from "./paper-shader.ts";
import { TronMaterials } from "./tron-shader.ts";
import { Bloom } from "./bloom.ts";
import { EnvSky, PixelSky } from "./env-sky.ts";
import { PbrMaterials } from "./pbr-shader.ts";
import { FACE_BASE_GLSL, FACE_UV_VERT_DECL, FACE_UV_VERT_MAIN, HOLE_FRAG_MAIN, faceUvBoxes, type FaceBaseUniforms } from "./face-base.ts";

/** X 光下被挡住的边画多淡（不透明度，0–1）。 */
const HIDDEN_OPACITY = 0.35;
const EDGE_PX = 1.6;        // 边线宽（CSS px；旧 thick 风格 + 选中 / 刮擦 / 悬停边的基准；0.12.3 起由 lineWeight 覆盖）
/**
 * 线稿粗细（0.12.3；user 2026-10-24「ipad上面细线稿是不舒服。但是粗线稿又太粗了，有1.5这种选项吗」「sketchup里面粗细线是有区分的啊, dangling edge和轮廓是粗线」）：
 * 单位 = **设备像素**。1 = 原生 GL 线（最细、最快，没有轮廓区分）；> 1 = 屏幕空间粗线（LineSegments2，不是 3D 实体），
 * 并按 SU 轮廓线规则加粗：零面边（悬空）/ 单面边（边界）/ 两张面朝向相反的边（剪影）= 轮廓，比内边粗 profileAdd；判定在顶点着色器里按实例做，相机转动不重建几何。
 */
const profileAddFor = (w: number): number => Math.min(w, 5 - w);   // 轮廓 ≈ 两倍粗，总宽不超过 5 设备像素
const STATIC_PX = 1.2;      // 网格 + 三轴（同一份粗线，只能一个宽度；轴靠颜色区分）
/** 三色轴的长度：±50 m（PC/VR 同一份；user 2026-09-07「vr 和 pc 的网格都是 1m，不应跟 branch」）。网格本身不再有写死的大小（A12，v0.17.45）。 */
const GRID_STEP = 1, GRID_N = 50;
/** 网格一次画几级（着色器定长数组）/ 最细那级在视线目标处至少多宽（CSS 像素；默认视角下 = 1 m 那级，和换进位表之前一样）。 */
const GRID_LEVELS = 12;   // 最细那层 = GRID_FINEST_PX（minccino/grid-ladder.ts：编辑器的 Z 轴刻度也按它挑，两边对齐）
/** 像素化风格的网格：一组线在这个像素处的屏幕间距不到几个小图像素就不画这一档（粗十倍的那档接着画；再密 = 压成一条带）。点线隔一格才一个点，看着密一倍，门槛高一些。 */
const PIXEL_GRID_MIN_PX = 5, PIXEL_GRID_MIN_PX_STIPPLE = 8;
/** XR 里「屏幕像素」的定义：指示物角尺寸 = px / XR_PX_PER_DEG 度。桌面 800 px / 50° = 16 px/°；VR 取 32 = 同 px 数只有桌面一半大。 */
const XR_PX_PER_DEG = 32;

/** XR 粗线 px → 设备像素倍率：每眼 viewport 高 / 900（桌面里这个角色是 DPR）。 */
const XR_LINE_REF_H = 900;
const XR_DEFAULT = { foveation: 0, framebufferScale: 1.0 };

/** 一个 kernel（池）的一份 GPU 几何（本地坐标；同 definition 的所有实例共用，各自一个矩阵）。变体键 = 池版本 | definition | 材质表长 | 淡出 | 线稿风格。 */
/** 贴图网格画哪一侧（DT8 两个表面）：double = 两侧同一张贴图；front / back = 只画 +n / −n 那侧。 */
/**
 * 一个池网格（pool-mesh.ts）在显卡上的样子（DT96，2026-10-26）：每组面一对几何（正常 / 淡出），共用位置、法线缓冲，只是 aColor 绑的颜色缓冲不同；
 * 线同理。每份几何都把「另一套颜色」也挂在一个着色器不用的名字下——three 画一份几何时把它挂着的缓冲全传上去，
 * 这样没被画的那套颜色的局部上传也不会一直攒着。缓冲直接包池网格的大数组（不拷），改过哪段只传哪段（addUpdateRange）。
 */
/** 贴图面却没有图（不该有：提供者只给有图的材质开贴图块）：灰占位的缓存键。 */
/** 一份几何（PoolId）在显卡上的样子（大刀第三十三刀）：面 / 线各一份几何；顶点数组传上显卡之后放掉（只剩显卡上那份）；
    包围球在上传那一下算好；face / edge 两个对照留着（比顶点小得多：每个三角形 / 每段线 4 字节），高亮指到这一份时才按它建反过来的表。 */
interface GpuPool {
  faces: { geo: any; count: number } | null;
  lines: { geo: any; count: number; instanced: boolean } | null;
  face: Int32Array; edge: Int32Array;
  /** 反过来的表（行号 → 三角形 / 线段）：有人指到这一份时才建，几何重拿时作废。 */
  faceRev: Rev | null; edgeRev: Rev | null;
  /** 点（上岸表第 102 件）：显卡上的那一份（位置）+ 每格是点表的哪一行；反过来的表（行号 → 第几格）有人指着若干行时才建，几何重拿时作废。 */
  points: { geo: any; count: number } | null; point: Int32Array; pointRev: Rev | null;
  /** 这份几何自己坐标里的包围球；没顶点 = null。 */
  sphere: { c: Vec3; r: number } | null;
  /** 摆放的矩阵（每个 12 个双精度）+ 每个摆放一组槽节点。 */
  mats: Float64Array; nodes: SlotNodes[];
  /** 每个摆放是上游哪一行（位置表的 ids，第五十三刀）：标记 / 赢的那一层认这个，不认第几个。 */
  ids: Float64Array;
  /** 显卡上这份占的字节（上传那一下数好；数组放掉之后数不了）。 */
  bytes: number;
  /** 收到的那一份的摘要（大刀第四十五刀：几何在交给显卡之前算、位置表收到时算；只留摘要，不留数组）。 */
  heldGeo: HeldJson; heldPlace: HeldJson;
  /** 这份几何的面用的贴图（名字是 color 的那一行；没有 = null），和每画它的一个槽的面之前叫的那一下（把这张贴图换进面材质的 uniform）。 */
  map: TextureId | null; bind: (renderer: unknown, scene: unknown, camera: unknown, geometry: unknown, material: any) => void;
}
/** 行号 → 段（CSR）：第 r 行的段 = at[off[r]] … at[off[r + 1] - 1]。 */
interface Rev { off: Int32Array; at: Int32Array }
/** 标记换成的段（渲染器自己的，不出这个文件）：顶点 / 实例偏移 + 个数 + 材质槽。 */
interface Seg { readonly start: number; readonly count: number; readonly material: FaceSlot | LineSlot }
/** 一个槽（实例 / group 出现的一个位置）的 three 节点：一个 Group 带矩阵，下面纯色面 / 贴图面 / 原生线 / 粗线，几何全是共享引用。 */
interface SlotNodes { thickOwn?: ThickOwn | null; root: any; plain: any; /** 这个槽的面现在用的源几何 / 材质 / 块 id（标记按它分段，刀 b）。 */ plainSrc: any; plainMat: any; pixel: any; thick: any; /** 线现在的底材质 / 块 id（线的标记按它换材质，刀 c）。 */ thickMat: any; pixelMat: any; /** 原生线的隐线（X 光）底材质：没选中的边回到它（2026-12-10，X 光接拾取那一轮查出：没记的时候，选过再取消 = 隐线的材质还是按段分的那一串、几何换回了原样，什么都不画）。 */ xpixelMat: any; /** 原生线的源几何（选中边按段分材质用）/ 粗线被标记那几条的拷贝 + 它的隐线版（X 光）。 */ pixelSrc: any; thickMark: any; thickMarkHidden: any; /** 这个槽的线这一帧画不画、粗线还是像素线（隐线标记按它开节点）。 */ linesVisible: boolean; thickLines: boolean; xpixel: any; xthick: any; gen: number; /** 上次应用的标记签名；标记的几何 = 共享源几何的属性 + 自己的索引分段（块 id → 几何）。 */ markKey: string; marked: Map<string, MarkedGeo>;
  /** 点（上岸表第 102 件）：每种点的槽一个 Points，挂在这个摆放的 root 下（跟着摆放的矩阵）；有标记时才建。 */ pts: Map<PointSlot, PtNode> }
/** 一个摆放上一种点的槽：Points + 若干行时自己的索引（属性共享这份几何的）+ 上次应用的签名。 */
interface PtNode { obj: any; own: MarkedGeo | null; key: string }
// SlotNodes.thickOwn：见 ThickOwn（syncThickMarks 用；没标记 = null，底线用共享块）
interface MarkedGeo { geo: any; src: any; index: any }
/** 被标记的槽的粗线底线：共享块的位置 / 颜色 / 两侧面，只有「旗」那一列自己拷（被标记的写 -1 = 着色器收成零宽 = 不画）。 */
interface ThickOwn { geo: any; flag: any; src: any }

// ViewState（编辑器这一帧的视图状态）6c 起住 src/editor/view-state.ts；后端只吃 FrameInput。

/**
 * 地面网格 = 一张 shader 平面（Blender 式；user 2026-10-24「根治，修……z-fight 加一个 z-offset」）：像素定宽（梯度抗锯齿）、正片叠底只变暗底下的东西。露不露问面的平面那张图（line-visibility.ts），贴在 z=0 的面算挡（2026-12-15；以前往镜头拉 2 档、盖在面上）。
 * v0.17.45（账本 T154 / 总账 A12「要淘汰的是写死的网格尺寸」；user 10-29「grid的范围计算也不对」「可能用视锥好好想一下数学」「学一下shader实验室里面grid的画法」）：
 * 范围不算——一张同心圈平面（半径一圈比一圈翻倍，圆心在相机脚下 / 正交时在视线目标下，外圈 = 相机能看到的最远处 × 2）覆盖视锥能看到的全部地面；
 * 画不画由每个像素自己决定（实验室同款）：地面坐标 c 在这个像素上的梯度 = 每像素多少米，一组平行线在屏幕上的间距 = 格距 ÷ |∇c|（像素），
 * 太密的那一级不画、粗一级的接着画；横竖两组各算各的（斜看时往远处去的那组线比横着的那组活得久）。
 * 有哪几级 = 编辑器按单位制给的进位表（公制 ×10、英制 1/16 in … 1 in · 1 ft · 10 ft、D&D 1 ft · 5 ft · 50 ft），每帧从「视线目标处 ≥ GRID_FINEST_PX 像素」那一级起取 GRID_LEVELS 级（uLv；2026-10-30 Opus 5.5，user「自动缩放grid也要注意不同的进位」）。
 * 同心圈而不是一整块大四边形：插值出来的地面坐标误差 ≈ 三角形大小 × 1e-7，圆心附近（拉近细看的地方）三角形小、格线不抖。
 */
const GRID_VERT = /* glsl */`
  uniform vec2 uCenter; uniform float uReach;
  varying vec2 vUv; varying vec3 vView; varying highp vec4 vTrue;
  void main() { vec2 p = position.xy * uReach + uCenter; vUv = p; vec4 v = modelViewMatrix * vec4(p, 0.0, 1.0); vView = v.xyz; gl_Position = projectionMatrix * v; vTrue = gl_Position; }`;
/** 同心圈平面（单位半径；GRID_VERT 按 uReach 放大）：圈半径 2^(k−RINGS+1)，最里一圈扇形到圆心。 */
function ringPlane(rings = 24, sectors = 32): any {
  const pos: number[] = [0, 0, 0], idx: number[] = [];
  for (let k = 0; k < rings; k++) { const r = Math.pow(2, k - rings + 1); for (let i = 0; i < sectors; i++) { const a = (i / sectors) * 2 * Math.PI; pos.push(r * Math.cos(a), r * Math.sin(a), 0); } }
  const at = (k: number, i: number): number => 1 + k * sectors + (i % sectors);
  for (let i = 0; i < sectors; i++) idx.push(0, at(0, i), at(0, i + 1));
  for (let k = 1; k < rings; k++) for (let i = 0; i < sectors; i++) idx.push(at(k - 1, i), at(k, i), at(k, i + 1), at(k - 1, i), at(k, i + 1), at(k - 1, i + 1));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}
/**
 * 共面时谁在前（polygonOffset units；一档 = 深度缓冲的最小一格）——一处定，别处只引用。从后到前：
 *   别的层的面（+3，不然和正在编辑的那一层完全重合的面会闪）  <  正在编辑的那一层的面（0 = 真的深度）。
 * 面的深度是真的，不按坡度往后推；线、网格、三色轴不在这张表里：它们拿同一个点去比（line-visibility.ts，2026-12-15）——一样深时线露、网格和轴不露。
 * 谁迎合谁：面是主，坐标轴、网格、线迎合面；不为了它们看得见去动面的深度（user 2026-12-15）。
 */
/** 小图那条路：面的平面一个小图像素画几格（小图本来就小；贴得很近的两层之间判得细一点）。画到画布的 = 1。 */
const LINE_PLANES_PER_PIXEL = 2;
const DEPTH = { face: 0, faceOther: 3 } as const;
const GRID_FRAG = /* glsl */`
  ${VIS_FRAG}
  uniform float uLv[${GRID_LEVELS}], uPx;
  uniform vec3 uMajor;
  varying vec2 vUv;
  // 一组平行线（坐标 c、梯度 dc = 每像素多少米、格距 s）的覆盖 0..1：到最近线的屏幕距离（像素）对线宽 uPx 做 ±1 像素过渡；屏幕间距 3 → 9 像素之间淡入（太密淡掉）
  float lines(float c, vec2 dc, float s) {
    float px = s / (length(dc) + 1e-12), dist = abs(c - s * floor(c / s + 0.5)) / (length(dc) + 1e-12);   // 到最近线的距离：c − s·round(c/s)，不写 fract(c/s ± 0.5)——层距大到 1e9 m 时 c/s + 0.5 在单精度里舍成 0.5、整屏都「在线上」（2026-10-30 换进位表后满屏条纹）
    return (1.0 - smoothstep(uPx * 0.5 - 1.0, uPx * 0.5 + 1.0, dist)) * smoothstep(3.0, 9.0, px);
  }
  void main() {
    vec2 du = vec2(dFdx(vUv.x), dFdy(vUv.x)), dv = vec2(dFdx(vUv.y), dFdy(vUv.y));   // 先算导数，再判露不露（判断里有 discard）
    lineVisibility();
    float a = 0.0;
    for (int k = 0; k < ${GRID_LEVELS}; k++) a = max(a, max(lines(vUv.x, du, uLv[k]), lines(vUv.y, dv, uLv[k])));
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(vec3(1.0), uMajor, a), 1.0);   // MultiplyBlending：result = dst × col（一张平面、不叠）
  }`;
/** 像素化风格的网格：二值（不混合；user「半透明对移动设备不友好」「只要opacity不叠加」）——这个小图像素在不在一根线上：
 *  到最近线的带号距离落在「沿线主方向走一格时 c 变多少」的半开区间里 = 一列（或一行）恰好亮一个像素 = 光栅器的 1 像素细线；uStipple = 沿线主方向隔一格画一格（1-bit 的点线）。
 *  梯度是解析的（user 10-29「可能用视锥好好想一下数学」）：地面上沿网格轴走 1 米 → 投影矩阵 → 透视除法求导 = 这个像素处的 2×2 雅可比 J，求逆 = 两组坐标在屏幕上的梯度。
 *  不用 dFdx：有限差分有噪声，一组线的间距正好卡在门槛上时同一根线上的像素有的过有的不过 = 虚线 + 散点（v0.17.45 第一版样张）；解析的是光滑函数，门槛是一条干净的曲线，线穿过它就干净地断。 */
const GRID_PIX_FRAG = lineVisibilityFragment(/* glsl */`
  uniform float uLv[${GRID_LEVELS}], uMinPx, uStipple;
  uniform vec3 uColor, uAxX, uAxY;   // 网格两根轴（视图空间）
  uniform mat4 uProj; uniform vec2 uRes;   // 这一遍的投影矩阵（含小图的视口偏移）/ 小图像素
  varying vec2 vUv; varying vec3 vView;
  vec2 jcol(vec3 a, vec4 clip, vec2 ndc) { vec4 d = uProj * vec4(a, 0.0); return (d.xy - ndc * d.w) / clip.w * uRes * 0.5; }   // 沿 a 走 1 米 → 小图上走几像素
  // 0 = 不在线上；1 = 在、线横着走（按 x 隔）；2 = 在、线竖着走（按 y 隔）。g = 这组坐标在屏幕上的梯度（每像素多少米）
  float onLine(float c, vec2 g, float s) {
    if (s < uMinPx * length(g)) return 0.0;
    float m = max(abs(g.x), abs(g.y)), d = c - s * floor(c / s + 0.5);   // 同 GRID_FRAG：不用 fract(c/s + 0.5)（粗层单精度舍掉 c）
    if (d <= -0.5 * m || d > 0.5 * m) return 0.0;
    return abs(g.y) > abs(g.x) ? 1.0 : 2.0;
  }
  void main() {
    vec4 clip = uProj * vec4(vView, 1.0); vec2 ndc = clip.xy / clip.w;
    vec2 jx = jcol(uAxX, clip, ndc), jy = jcol(uAxY, clip, ndc);
    float det = jx.x * jy.y - jy.x * jx.y;
    if (abs(det) < 1e-12) discard;   // 视线贴着地面
    vec2 gu = vec2(jy.y, -jy.x) / det, gv = vec2(-jx.y, jx.x) / det;   // J 的逆的两行 = ∇u、∇v
    float hit = 0.0;
    for (int k = 0; k < ${GRID_LEVELS}; k++) { float a = max(onLine(vUv.x, gu, uLv[k]), onLine(vUv.y, gv, uLv[k])); if (a > 0.5 && hit < 0.5) hit = a; }
    if (hit < 0.5) discard;
    if (uStipple > 0.5 && mod(floor(hit < 1.5 ? gl_FragCoord.x : gl_FragCoord.y), 2.0) > 0.5) discard;
    gl_FragColor = vec4(uColor, 1.0);   // 原样写进小图（sRGB 原值）
  }`);
/** 线的 flag（几何交的按位打包，LINE_FLAG）→ 两条画线的 shader 读的那一种：面数，平滑的线再加 10（profile-line-shader.ts、contour-line-material.ts）。只在这里换。 */
const gpuLineFlag = (f: number): number => (f & LINE_FLAG.FACES) + (f & LINE_FLAG.SMOOTH ? 10 : 0);
/** 倒角那几列（bevel-edges.ts 算的）→ 显卡上的属性名。 */
const BEVEL_GL: readonly (readonly [keyof BevelColumns, string, boolean])[] = [["n0", "aEdgeN0", true], ["n1", "aEdgeN1", true], ["n2", "aEdgeN2", true], ["height", "aEdgeH", false], ["thick", "aEdgeT", false]];   // 第三格 = 归一化（有符号字节的法向）
// 贴图（绘制工单第 4 刀，2026-12-09）：aUv = 这个顶点在贴图上的像素坐标（x、y）+ 这张面有没有位置（z：1 / 0）。几何上没有这个属性 = 显卡给的缺省值 0 = 没有贴图。
//   底色和画怎么叠、选中怎么画 = face-base.ts（三条面 shader 共用，绘制工单第 34 刀）。
const FACE_VERT = /* glsl */`
  attribute vec3 aColor;
  attribute vec3 aColorB;
  ${FACE_UV_VERT_DECL}
  varying vec3 vColor;
  varying vec3 vColorB;
  varying vec3 vNormal;
  void main() {
    ${FACE_UV_VERT_MAIN}
    vColor = aColor; vColorB = aColorB;
    vNormal = normalMatrix * normal;   // 视空间（每槽自己的矩阵、非均匀缩放 / 镜像都对）；uLight 也按视空间喂
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const FACE_FRAG = /* glsl */`
  uniform vec3 uLight;
  uniform bool uUnlit;
  uniform vec3 uMark;
  varying vec3 vColor;
  varying vec3 vColorB;
  varying vec3 vNormal;
  ${FACE_BASE_GLSL}
  void main() {
    // 两个表面（DT8）：三角绕 +n 逆时针 → 正面朝着看 = 看到 +n 那侧（aColor），背面 = −n 那侧（aColorB）；负值 = 那侧归贴图网格画，这里不画
    vec3 c = gl_FrontFacing ? vColor : vColorB;
    if (c.r < 0.0) discard;
    ${HOLE_FRAG_MAIN}   // 画上的洞（face-base.ts；绘制工单第 61 刀）
    c = faceBase(c);   // 有画的地方 = 画的颜色（不乘底色）
    #ifdef SEL
    c = faceMarked(c, uMark);   // 标记（选中 / 悬停）：画风的 marks.faces（fill = 换成状态色、tint = 往状态色拉一半）
    #endif
    #ifdef DIM
    c = mix(c, uMark, 0.5);   // 淡出（上下文之外）：往淡出色拉一半（刀 c；以前没上色的面是纯淡出色，现在一律拉一半）
    #endif
    float k = uUnlit ? 1.0 : 0.66 + 0.34 * abs(dot(normalize(vNormal), uLight));   // 不打光（风格：像素描边 = 纯色）
    gl_FragColor = vec4(c * k, 1.0);   // 颜色已是 sRGB，直接出（与旧 shade() 同值）
  }`;
const TEX_VERT = /* glsl */`
  attribute vec2 aUv;
  attribute vec3 aColor;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec3 vNormal;
  void main() { vUv = aUv; vColor = aColor; vNormal = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const TEX_FRAG = /* glsl */`
  uniform vec3 uLight;
  uniform bool uUnlit;
  uniform vec3 uMark;
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec3 vNormal;
  // 复古那条路（颜色空间约定第二节第 3 条）：贴图不自动解码，取样拿到的就是存着的 sRGB 的数（过滤 / 缩小图也在这些数上做）；明暗 = 直接乘一个系数，和纯色面同一段。
  // 历史：W-14（v0.19.17）时贴图是会自动解码的格式、这里先编码回 sRGB——放大逐级对，缩小着看（线性里平均）偏白；2026-11-11 换成不解码的格式，这一步去掉。
  void main() {
    float k = uUnlit ? 1.0 : 0.66 + 0.34 * abs(dot(normalize(vNormal), uLight));
    vec3 t = texture2D(uMap, vUv).rgb;
    vec3 c = t * vColor;
    #ifdef SEL
    c = t * uMark;   // 标记：贴图 × 状态色（和以前的贴图高亮同一个式子）
    #endif
    #ifdef DIM
    c = t * uMark;   // 淡出：贴图 × 淡出色（= 以前烤进顶点色的那个值）
    #endif
    gl_FragColor = vec4(c * k, 1.0);
  }`;

/** three 的层（不用 1 / 2：three 的 XR 用它们分左右眼）。2026-10-29 Opus 5.5 切刀第 2 步：没有「叠加层那一遍」了——
 *  辅助几何缺省住第 10 层、和模型（第 0 层）同一遍画（风格那条路里一起进小图）；第 8 层 = 排在后处理之后（同一张小图、同一块深度）；
 *  第 5 层 = 原分辨率（混合分辨率这项功能，缺省没人用）。第 0 层只放模型：遮蔽烘焙的相机只看它（辅助几何烘进影子 = 错）。不走风格那条路时相机全都看 = 一遍画完。 */
const NATIVE_LAYER = 5;
const LATE_LAYER = 8;
const AUX_LAYER = 10;
/** 原分辨率的网格（shader 网格 + 粗线三色轴）：不走风格那条路时画；风格那条路用第 7 层的 1 像素线版进小图。 */
const GRID_LAYER = 9;
/** 风格的地面 / 背景那一遍全屏（剪纸）住第 6 层：遮蔽烘焙的相机只看第 0 层，地面不挡自己。 */
const GROUND_LAYER = 6;
/** 网格 + 三色轴的原生 1 像素线版（像素化的风格把它们画进小图用；T101 user「像素网格也用线元？不要断断续续」）：平时不画，小图那遍才打开这一层。 */
const PIXEL_GRID_LAYER = 7;
/** 改完模型停手多久才重烘遮蔽（毫秒）：拖着改的时候不烘，影子停手后跟上（披露在预设说明里）。 */
const AO_QUIET_MS = 250;
/** 0xRRGGBB → sRGB 浮点三元（膜 shader 用；不过 three 的色彩管理）。 */
const srgb = (hex: number): [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

export class Renderer3 implements RenderProvider {
  readonly name = "three";
  private renderer: any;
  private scene: any;
  private camOrtho: any;
  private camPersp: any;
  private dpr = 1;
  private flatRes = { w: 1, h: 1 };
  private resolution: any;               // 所有 LineMaterial 共享的 resolution uniform（Vector2，原地改）
  private lineMats: any[] = [];          // 共享粗线材质（linewidth 随 lineScale 原地改）
  private lineMatPx: number[] = [];
  // ---- 持久节点（retained）----
  private faceMat: any;
  // ---- 池级几何（#22 池级局部性，2026-10-21）：每个槽一组节点 + 每个 kernel 一份共享几何；选中 / 悬停走覆盖层 ----
  private pixelMat: any;                            // 原生线材质（顶点色，共享）
  private edgeDimMat: any; private pixelDimMat: any;   // 淡出的边（刀 c）：整组一色
  private editThickMat: any; private editPixelMat: any;   // 编辑线（2026-12-14）：正在编辑的那一层的边，整组一色、颜色由画风交（FrameInput.editLineLook），不借画风的线
  private slotNodes = new Map<string, SlotNodes>();
  /** 内容：上游（SceneSource）、开着的那本账、每份几何的显卡副本（大刀第三十三刀）。 */
  private source: SceneSource | null = null;
  /** 贴图（绘制工单第 4 刀）：问过上游的每一张；null = 上游这一刻没有（等它记进账再拿）。只留有几何用着的。 */
  /** 手上的贴图。own = 引擎自己上传的那一张（引擎建、引擎删）；不是 own = 上游在共用的显卡画面上交来的（TextureOnGraphics：只取样，不删）。 */
  private textures = new Map<TextureId, { tex: any; w: number; h: number; own: boolean } | null>();
  /** 显卡画面交出去过没有（sharedGraphics）。交出去过 = 别人会在这块画面上画，引擎每次自己碰显卡之前把 three 记着的状态作废。 */
  private graphicsShared = false;
  private readonly noMap = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType); t.needsUpdate = true; return t; })();
  private readonly mapU: { value: any } = { value: this.noMap };
  private readonly mapSizeU = { value: new THREE.Vector2(0, 0) };
  /** 面的底色那一段的 uniform（face-base.ts）：三条面 shader 共用同一组对象；两个开关每帧照画风设。 */
  private readonly faceBaseU: FaceBaseUniforms = { uMap: this.mapU, uMapSize: this.mapSizeU, uShowTexture: { value: true }, uMarkTint: { value: false } };
  private readonly facePlanes = new FacePlanes(this.faceBaseU);   // 面的平面：线露不露照它判（line-visibility.ts）
  private cursor: SceneCursor | null = null;
  private readonly gpus = new Map<PoolId, GpuPool>();
  /** 显卡画面丢了 / 换了源 = 下一帧全部重拿。 */
  private refetchAll = true;
  /** 手里的几何算没算倒角那几列（照画风有没有倒角；变了 = 全部重拿一次，bevel-edges.ts）。 */
  private bevelBuilt = false;
  /** 线现在是粗线（实例）还是像素线；线稿设定换了 = 线全部重拿。 */
  private linesThick = false;
  /** 内容变了几回（槽节点换了 / 几何换了）：穿衣服的键、遮蔽烘焙的键都用它。 */
  private contentGen = 0;
  private sphereCache: { c: Vec3; r: number } | null = null; private sphereGen = -1;
  /** 这一帧的视图对象（画到哪 + 分辨率 + 预算 + 画质档；Minccino 契约 View）和 frame graph 的规划（哪些 pass 跑）。探针 / 血槽位读。 */
  lastView: View | null = null;
  /** 血槽位（步 7）：上一帧实测（毫秒 / 显存估算 / draw call / 三角）和预算核对（超了哪几项 + 一句披露；披露的 UI 归 Opus / 上线后）。 */
  lastMeasurement: Measurement | null = null;
  lastBudget: BudgetReport | null = null;
  lastPlan: { order: readonly string[]; pruned: readonly string[] } | null = null;
  private dressKey = "";
  private emptyGeo: any; private emptyLineGeo: any;
  private faceMatOther: any;
  private faceMatFront: any; private faceMatOtherFront: any;   // 单面身体（mesh）的两份：只画正面（剔背面 = user 10-27「enforce backface culling」）
  private edgeMat: any;
  private markEdgeMat: any;   // 标记线、叠加层借的那份粗线（和 edgeMat 同一套着色器）：不跟画风的线色（2026-12-15，画风的线色只染模型的线）
  private lineStyle: LineStyle = "pixel";
  /** X 光（DT17）：开着 = 池的边透过面画淡的、选中的边不被挡。 */
  /** 被挡住的边（FrameInput.hiddenEdges；2026-12-15 之前是 edgeHidden 标记）：深度模式 hidden（深度大于才画）+ 半透明，画在模型那一层。 */
  private hiddenPixelMat: any; private hiddenThickMat: any;
  private lineWeight = 1;                              // 设备像素；1 = 原生线
  private readonly profileAdd = { value: 1 };          // 轮廓线加粗（设备像素）；edgeMat 的 shader uniform
  /** 画风的线画哪些边（两份线着色器的 uEdges；绘制工单第 53 刀）：画风的线那几份材质共用这一个对象，每帧照 material.lineEdges 填；编辑线、标记、软边淡线各有自己的 0。 */
  private readonly lineEdges = { value: 0 };
  /** 画风（画风工单第 2 刀）：收进来的七条轴的值、翻成的旋钮、画不出来的几样；lookGen = 换了一份不一样的画风就加一（辅助几何的缓存键、穿衣服的键跟它）。 */
  private look: Look = ENGINE_PLAIN_LOOK;
  private recipe: Recipe = compileLook(ENGINE_PLAIN_LOOK).recipe;
  private gaps: readonly string[] = [];
  private lookGen = 0;
  /** 引擎自己的那一份（XR / 截图照它画）。 */
  private readonly plainRecipe: Recipe = compileLook(ENGINE_PLAIN_LOOK).recipe;
  /** 这一帧真正生效的旋钮（XR / 截图 = 引擎自己的那一份）。 */
  private frameRecipe: Recipe = this.plainRecipe;
  private readonly unlitU = { value: false };          // 面 shader 的「不打光」（材质挂点 shade = none）
  private pixelScreen: PixelScreen | null = null;      // 风格那条路的小图 + 描边 + 放大（第一次用到才建）
  private aoBaker: AoBaker | null = null;              // 世界空间遮蔽（剪纸的多重阴影；第一次用到才建）
  private paper: PaperMaterials | null = null;         // 平涂的面材质 + 地面那一遍
  private tron: TronMaterials | null = null;           // CRT Tron 的面 / 线材质（第一次用到才建）
  private lastTarget: Vec3 = { x: 0, y: 0, z: 0 };     // 视野中心（正交下 Tron 地格的淡出按它）
  private bloom: Bloom | null = null;                  // 辉光（后处理）
  private pixelSky: PixelSky | null = null;           // 像素天（配方 pixel = true）：只当背景，平涂那份地面背景照它画
  private envSky: EnvSky | null = null;                // 环境图（程序海天 + 球谐；铸铜）
  private pbr: PbrMaterials | null = null;             // 有光照的表面（铸铜）
  private aoSeen = ""; private aoBaked = ""; private aoChangedAt = 0; private aoTimer: ReturnType<typeof setTimeout> | null = null;
  /** 每画完一帧：预算核对 + 实测（app 层的血槽位披露接它）。 */
  onMeasured: ((b: BudgetReport | null, m: Measurement) => void) | null = null;
  /** 后端自己想再画一帧（遮蔽停手后重烘好了）：app 层接 editor.draw。 */
  onRedrawWanted: (() => void) | null = null;
  private overlayLines!: OverlayLinesDrawer;
  private overlayMarks!: OverlayMarksDrawer;
  /** 计时口（消费方递进来的计数器；不给 = 不计）。 */
  private readonly perf: PerfSink;
   // 变换 gizmo（2026-10-26）
  private gridMesh: any = null; private gridMat: any = null; private axesObj: any = null;
  /** 像素化风格的网格（GRID_PIX_FRAG 那张同心圈平面）/ 三色轴的原生 1 像素线版（PIXEL_GRID_LAYER；画进小图，光栅器自己的 Bresenham = 不糊不断）。 */
  private gridPix: any = null; private axesPix: any = null;
  private gridKey = "";
  private scratchV = new THREE.Vector3();
  /** 这一帧那一盏灯的方向（视空间、单位长）。 */
  private keyLightV = new THREE.Vector3(0, 0, 1);
  private scratchV2 = new THREE.Vector3();
  private scratchM = new THREE.Matrix4();
  private tmpColor = new THREE.Color();
  // ---- XR（0.4 VR 纪元）----
  // rig = 三层模型的中间层：rig 局部 = WebXR 追踪空间（Y 上）；rig.quaternion = Rz(heading)·Rx(90°) 把它挂进 Z 上世界（渲染层的
  // Y-up 只活在 rig 子树里，世界坐标永远 Z 上——CatsUp 坐标约定）。camPersp 是 rig 的子节点：flat 由 syncCamera 写绝对姿态（rig 单位阵），
  // XR 会话中 three 的 WebXRManager 把 HMD 姿态写进 camPersp（rig 局部）。控制器/手腕面板也挂 rig 下。
  private rig: any;
  private controllers: any[] = [];
  private grips: any[] = [];
  private hands: ("none" | "left" | "right")[] = ["none", "none"];
  private pointerVis: { line: any; cursor: any }[] = [];
  private wrist: { mesh: any; tex: any; inv: any } | null = null;
  readonly xr: XRFacade;

  constructor(canvas: HTMLCanvasElement, perf: PerfSink = NOOP_PERF) {
    canvas.addEventListener?.("webglcontextrestored", () => { this.refetchAll = true; });   // 显卡画面丢了又回来：顶点数组早放了，全部重拿（第三十三刀）
    this.perf = perf;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(PALETTE.background);
    this.camOrtho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20000);
    this.camPersp = new THREE.PerspectiveCamera(50, 1, 1, 20000);
    for (const c of [this.camOrtho, this.camPersp]) for (const l of [NATIVE_LAYER, GROUND_LAYER, LATE_LAYER, GRID_LAYER, AUX_LAYER]) c.layers.enable(l);
    this.resolution = new THREE.Vector2(1, 1);
    this.rebuildGrid(WORLD_FRAME3);

    // 膜：一份几何 + 一个 shader（光向 uniform）
    this.faceMat = new THREE.ShaderMaterial({
      vertexShader: FACE_VERT, fragmentShader: FACE_FRAG,
      uniforms: { uLight: { value: new THREE.Vector3(0, 0, 1) }, uUnlit: this.unlitU, ...this.faceBaseU },
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetUnits: DEPTH.face,
    });
    // 别的池的面：同一 shader、polygonOffset 再往后推一格 → 共面重叠时活动池 / loose 几何赢（#25 user「overlap的时候优先显示loose geometry」）
    this.faceMatOther = new THREE.ShaderMaterial({
      vertexShader: FACE_VERT, fragmentShader: FACE_FRAG,
      uniforms: { uLight: this.faceMat.uniforms.uLight, uUnlit: this.unlitU, ...this.faceBaseU },
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetUnits: DEPTH.faceOther,
    });
    // 单面身体（mesh）：同两份 shader，只画正面
    this.faceMatFront = new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: FACE_FRAG, uniforms: { uLight: this.faceMat.uniforms.uLight, uUnlit: this.unlitU, ...this.faceBaseU }, side: THREE.FrontSide, polygonOffset: true, polygonOffsetUnits: DEPTH.face });
    this.faceMatOtherFront = new THREE.ShaderMaterial({ vertexShader: FACE_VERT, fragmentShader: FACE_FRAG, uniforms: { uLight: this.faceMat.uniforms.uLight, uUnlit: this.unlitU, ...this.faceBaseU }, side: THREE.FrontSide, polygonOffset: true, polygonOffsetUnits: DEPTH.faceOther });
    this.pixelMat = contourLineMaterial({ vertexColors: true, edges: this.lineEdges });   // 画池里 1 像素线的材质都用它：软边只在外轮廓时画（I12）
    this.emptyGeo = new THREE.BufferGeometry();
    this.emptyLineGeo = new LineSegmentsGeometry();
    // 边：一份粗线（顶点色）+ SU 轮廓线（per-instance 两侧面法向 + 面数 → 着色器里判剪影 / 边界 / 悬空，加粗 profileAdd）
    this.edgeMat = this.lineMat(EDGE_PX, { vertexColors: true });
    // SU 轮廓线：自己的顶点着色器源（profile-line-shader.ts；以前是 onBeforeCompile 在 three 编译时改源——步 5 拔掉的漏点 ①）
    this.profileLine(this.edgeMat);
    this.edgeMat.uniforms.profileAdd = this.profileAdd; this.edgeMat.uniforms.uEdges = this.lineEdges;
    this.markEdgeMat = this.lineMat(EDGE_PX, { vertexColors: true });
    this.profileLine(this.markEdgeMat); this.markEdgeMat.uniforms.profileAdd = this.profileAdd; this.markEdgeMat.uniforms.uEdges = this.lineEdges;
    // 淡出的边（刀 c）：同一套轮廓线 shader、整组一色（PALETTE.edgeDim），不要顶点色；线宽每帧跟 edgeMat（syncLineScale）
    this.edgeDimMat = this.lineMat(EDGE_PX, { vertexColors: false });
    this.profileLine(this.edgeDimMat); this.edgeDimMat.uniforms.profileAdd = this.profileAdd; this.edgeDimMat.uniforms.uEdges = this.lineEdges; this.edgeDimMat.color.setHex(PALETTE.edgeDim);
    this.editThickMat = this.lineMat(EDGE_PX);   // 编辑线：同一套轮廓线 shader、不要顶点色；线宽每帧跟 edgeMat
    this.profileLine(this.editThickMat); this.editThickMat.uniforms.profileAdd = this.profileAdd; this.editThickMat.color.setHex(PALETTE.edge);
    this.editPixelMat = contourLineMaterial({ color: PALETTE.edge });
    this.pixelDimMat = contourLineMaterial({ color: PALETTE.edgeDim, edges: this.lineEdges });
    // X 光（DT17，2026-10-26）：池的边再画一遍（共用几何、不另占内存）+ 覆盖层不做深度测试；半透明渲染那半留 Tron 纪元
    this.hiddenPixelMat = contourLineMaterial({ edges: this.lineEdges, vertexColors: true, transparent: true, opacity: HIDDEN_OPACITY, depthWrite: false, depthFunc: THREE.GreaterDepth });
    this.hiddenThickMat = this.lineMat(EDGE_PX, { vertexColors: true });
    Object.assign(this.hiddenThickMat, { transparent: true, opacity: HIDDEN_OPACITY, depthWrite: false, depthFunc: THREE.GreaterDepth });
    this.profileLine(this.hiddenThickMat, true); this.hiddenThickMat.uniforms.profileAdd = { value: 0 }; this.hiddenThickMat.uniforms.uEdges = this.lineEdges;   // 画池里粗线的材质都得认「软边只在外轮廓时画」那面旗（I12）；隐线不加粗
    // 选中 / 刮擦 / 悬停的边 = 叠加层 "edge" 样式（6c）：用边线本身的材质、同一个深度偏移 = 深度相等，LessEqual 下谁后画谁赢；
    // 不定先后就由 three 的排序随缘——粗线稿时黑边常常后画、把红线整条盖掉（user 2026-10-25「bug：橡皮擦的红线不见了。也许是zorder」）。
    // 样式表定死它最后画（renderOrder 2）；它没有轮廓属性 = 按悬空边加粗画，本来就比底下的黑边宽，盖得住。探针 probe-erase-red。X 光开着换成不做深度测试那份。
    // 辅助几何（步 6a / 6b；刀 a 起材质按 item 的画法参数按需建；切刀第 2 步起按 stage / resolution 挂三层，缺省跟内容）
    const auxHost = { add: (o: any): void => { this.scene.add(o); }, remove: (o: any): void => { this.scene.remove(o); } };
    const auxLayers = { main: AUX_LAYER, late: LATE_LAYER, native: NATIVE_LAYER } as const;
    this.overlayLines = new OverlayLinesDrawer(auxHost, (px, o) => this.lineMat(px, o), { edge: () => this.markEdgeMat }, auxLayers);
    this.overlayMarks = new OverlayMarksDrawer(auxHost, auxLayers);
    // 画风专属东西登记进常驻表（对象第一次用到时才建；钩子按当时有没有建好去碰）
    this.residency.register("paperGround", { hide: () => this.paper?.hide(), bytes: () => 0 });
    this.residency.register("pbrGround", { hide: () => this.pbr?.hide(), bytes: () => 0 });
    this.residency.register("pixelScreen", { release: () => this.pixelScreen?.release(), bytes: () => this.pixelScreen?.bytes() ?? 0 });
    this.residency.register("bloom", { release: () => this.bloom?.release(), bytes: () => this.bloom?.bytes() ?? 0 });
    this.residency.register("pixelSky", { release: () => { this.pixelSky?.release(); this.paper?.setSky(null); }, bytes: () => this.pixelSky?.bytes() ?? 0 });
    this.residency.register("envMap", { release: () => this.envSky?.release(), bytes: () => this.envSky?.bytes() ?? 0 });
    this.residency.register("aoAtlas", { release: () => { this.aoBaker?.release(); this.aoBaked = ""; }, bytes: () => this.aoBaker?.bytes() ?? 0 });

    const xr = this.renderer.xr;
    xr.enabled = true;
    xr.setReferenceSpaceType("local-floor");
    xr.setFoveation(XR_DEFAULT.foveation);
    xr.setFramebufferScaleFactor(XR_DEFAULT.framebufferScale);
    this.rig = new THREE.Group();
    this.rig.add(this.camPersp);
    this.scene.add(this.rig);
    for (let i = 0; i < 2; i++) {
      const c = xr.getController(i);
      c.addEventListener("connected", (ev: any) => { this.hands[i] = ev.data?.handedness ?? "none"; });
      c.addEventListener("disconnected", () => { this.hands[i] = "none"; });
      // 射线 + 光标球（控制器局部：−Z 前）；不用 GLTF 控制器模型（不引依赖）。光标球 = 指针本体，永远可见（不走深度），按距离定角尺寸
      const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
      const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x2b6cb0, transparent: true, opacity: 0.8 }));
      line.visible = false;
      const cursor = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0x2b6cb0, depthTest: false }));
      cursor.renderOrder = 11; cursor.visible = false;
      c.add(line); c.add(cursor);
      this.pointerVis.push({ line, cursor });
      this.controllers.push(c);
      this.rig.add(c);
      const g = xr.getControllerGrip(i);
      this.grips.push(g);
      this.rig.add(g);
    }
    this.xr = {
      isPresenting: () => !!xr.isPresenting,
      setSession: (session) => xr.setSession(session),
      session: () => xr.getSession() ?? null,
      frame: () => xr.getFrame() ?? null,
      refSpace: () => xr.getReferenceSpace() ?? null,
      on: (type, cb) => xr.addEventListener(type, cb),
    };
  }

  caps(): ProviderCaps {
    const gl = this.renderer.getContext();
    return { webgl2: typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext, floatRenderTargets: !!this.renderer.extensions?.has?.("EXT_color_buffer_float"), maxTextureSize: this.renderer.capabilities?.maxTextureSize ?? 0, xr: !!this.renderer.xr };
  }
  dispose(): void { this.renderer.setAnimationLoop(null); this.dropTextures(); this.renderer.dispose(); }
  /** 共用显卡画面（绘制工单第 14 刀）：交出 three 画画用的那一个 WebGL2 上下文。不是 WebGL2 = null。 */
  sharedGraphics(): unknown {
    const gl = this.renderer.getContext();
    if (typeof WebGL2RenderingContext === "undefined" || !(gl instanceof WebGL2RenderingContext)) return null;
    this.graphicsShared = true;
    return gl;
  }
  /** 引擎要碰显卡了：画面交出去过 = 别人可能动过显卡的状态，three 记着的那一份不作数，作废（three 把状态设回它的缺省、之后照常设）。 */
  // 作废之后把画到哪一张（render target）接回去：three 的 resetState 连「现在画到哪」一起清回画布。
  //   2026-12-14 Claude Opus 5.5：截缩略图先 setRenderTarget(离屏那张) 再 render()，render() 开头这一下把它清掉 → 画进了画布、读回的离屏图全是 0
  //   → 画过画的文档（共用显卡画面）缩略图纯黑。
  private ownGraphics(): void {
    if (!this.graphicsShared) return;
    const target = this.renderer.getRenderTarget();
    this.renderer.resetState();
    if (target) this.renderer.setRenderTarget(target);
  }
  /** XR 画质（会话开始前设才生效；dev A/B 用）。foveation 0=全分辨率…1=周边最低；framebufferScale 相对设备推荐值。 */
  setXRQuality(q: { foveation?: number; framebufferScale?: number }): void {
    if (q.foveation !== undefined) this.renderer.xr.setFoveation(Math.max(0, Math.min(1, q.foveation)));
    if (q.framebufferScale !== undefined) this.renderer.xr.setFramebufferScaleFactor(Math.max(0.5, Math.min(2, q.framebufferScale)));
  }

  /** rig 姿态（player 每帧同步；heading 绕 Z、origin 世界坐标）。 */
  setRig(pose: XRRigPose): void {
    this.rig.position.set(pose.origin.x, pose.origin.y, pose.origin.z);
    this.rig.rotation.set(Math.PI / 2, 0, pose.heading, "ZYX");   // = Rz(heading)·Rx(90°)
    this.rig.updateMatrixWorld(true);
  }
  private ctrlIndex(hand: XRHand): number { return this.hands.indexOf(hand); }
  /** 控制器射线视觉：长度（到命中点）与颜色；null = 隐藏。光标球半径 ≈ 0.23° 角（1 m 处 4 mm）。 */
  setPointerVisual(hand: XRHand, v: { length: number; color: number } | null): void {
    const i = this.ctrlIndex(hand);
    if (i < 0) return;
    const pv = this.pointerVis[i];
    if (!v) { pv.line.visible = false; pv.cursor.visible = false; return; }
    const len = Math.max(0.05, v.length);
    pv.line.visible = true; pv.cursor.visible = true;
    pv.line.scale.set(1, 1, len);
    pv.cursor.position.set(0, 0, -len);
    pv.cursor.scale.setScalar(Math.max(0.002, len * 0.004));
    pv.line.material.color.setHex(v.color);
    pv.cursor.material.color.setHex(v.color);
  }
  /**
   * 手腕面板：挂在 hand 手的 grip 上（grip 空间：原点掌心、−Z 沿手柄向前、+Y 手背向上）。面板贴在手背上方偏向手腕，
   * 法向 +Y（手背朝天时正对眼睛）；纹理 = 传入的 canvas（UI 显示用途的 canvas 2D）。
   */
  attachWristPanel(canvas: HTMLCanvasElement, widthM: number, heightM: number, hand: XRHand): void {
    this.detachWristPanel();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthTest: false }));
    mesh.renderOrder = 12;
    mesh.position.set(0, 0.04, 0.09);
    mesh.rotation.set(-Math.PI / 2 + 0.35, 0, 0);   // 法向 +Y，略朝手腕（用户）倾 20°
    const i = this.ctrlIndex(hand);
    const parent = i >= 0 ? this.grips[i] : this.grips[hand === "left" ? 0 : 1];
    parent.add(mesh);
    this.wrist = { mesh, tex, inv: new THREE.Matrix4() };
  }
  detachWristPanel(): void {
    if (!this.wrist) return;
    this.wrist.mesh.parent?.remove(this.wrist.mesh);
    this.wrist.mesh.geometry.dispose(); this.wrist.mesh.material.dispose(); this.wrist.tex.dispose();
    this.wrist = null;
  }
  updateWristTexture(): void { if (this.wrist) this.wrist.tex.needsUpdate = true; }
  /** 世界射线 ∩ 面板平面 → 面板 uv（u 右 0..1、v 下 0..1，与 canvas 像素同向）及距离；不在面板内 → null。 */
  wristHit(ray: XRRay): { u: number; v: number; dist: number } | null {
    if (!this.wrist) return null;
    const m = this.wrist.mesh;
    m.updateWorldMatrix(true, false);
    this.wrist.inv.copy(m.matrixWorld).invert();
    const o = this.scratchV.set(ray.origin.x, ray.origin.y, ray.origin.z).applyMatrix4(this.wrist.inv);
    const d = this.scratchV2.set(ray.dir.x, ray.dir.y, ray.dir.z).transformDirection(this.wrist.inv);
    if (Math.abs(d.z) < 1e-6) return null;
    const t = -o.z / d.z;
    if (t <= 0) return null;
    const x = o.x + d.x * t, y = o.y + d.y * t;
    const hw = m.geometry.parameters.width / 2, hh = m.geometry.parameters.height / 2;
    if (x < -hw || x > hw || y < -hh || y > hh) return null;
    // 距离按世界尺度（局部无缩放）
    const dist = t * Math.hypot(ray.dir.x, ray.dir.y, ray.dir.z);
    return { u: (x + hw) / (2 * hw), v: 1 - (y + hh) / (2 * hh), dist };
  }
  // ---- 字幕位 toast（挂 camPersp 子节点 = 头锁定：XR 中 three 把 HMD 姿态写进 camPersp）----
  private subtitle: { mesh: any; tex: any } | null = null;
  attachSubtitle(canvas: HTMLCanvasElement, widthM: number, heightM: number): void {
    this.detachSubtitle();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
    mesh.renderOrder = 20;
    mesh.position.set(0, -0.30, -1.2);   // 相机系：前 1.2 m、下 0.30 m ≈ 视野下沿 14°
    this.camPersp.add(mesh);
    this.subtitle = { mesh, tex };
  }
  detachSubtitle(): void {
    if (!this.subtitle) return;
    this.subtitle.mesh.parent?.remove(this.subtitle.mesh);
    this.subtitle.mesh.geometry.dispose(); this.subtitle.mesh.material.dispose(); this.subtitle.tex.dispose();
    this.subtitle = null;
  }
  /** XR 会话中 HMD 的世界位置（marker 尺寸用；返回共享 scratch，勿保存）。 */
  private xrEye(): Vec3 | null {
    if (!this.renderer.xr.isPresenting) return null;
    const c = this.renderer.xr.getCamera();
    return this.scratchV.setFromMatrixPosition(c.matrixWorld);
  }

  /** 连续渲染循环（步行模式 / XR 会话）；null = 停（回到按需 draw）。three 的 setAnimationLoop 才能收 XR 帧。 */
  setLoop(cb: ((timeMs: number, frame?: unknown) => void) | null): void {
    this.renderer.setAnimationLoop(cb);
  }

  resize(vp: ViewportSize, dpr: number): void {
    if (this.renderer.xr.isPresenting) return;   // XR 会话中尺寸归 XR layer
    this.ownGraphics();
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(vp.w, vp.h, false);
    this.flatRes = { w: this.renderer.domElement.width, h: this.renderer.domElement.height };   // 画布真的有几个像素：缩放不是整数倍时 three 往下取整，照 vp × dpr 算会差不到一个像素（第 86 刀）
  }

  /** 粗线 resolution / linewidth：桌面 = canvas 设备像素 + DPR；XR = 每眼 viewport（每帧，WebXRManager 在回调前写好）。 */
  private syncLineScale(presenting: boolean): void {
    let scale = this.dpr, w = this.flatRes.w, h = this.flatRes.h;
    if (presenting) {
      const v = this.renderer.xr.getCamera().cameras?.[0]?.viewport;
      if (v && v.w > 0) { w = v.z; h = v.w; scale = v.w / XR_LINE_REF_H; }
    }
    this.resolution.set(w, h);
    for (let i = 0; i < this.lineMats.length; i++) this.lineMats[i].linewidth = this.lineMatPx[i] * scale;
    // 边线：lineWeight 是设备像素（桌面 scale = dpr 已经折进 resolution；XR 按 viewport 高折算）
    const k = presenting ? scale : 1;
    this.edgeMat.linewidth = Math.max(this.lineWeight, 1) * k; this.markEdgeMat.linewidth = this.edgeMat.linewidth; this.edgeDimMat.linewidth = this.edgeMat.linewidth; this.editThickMat.linewidth = this.edgeMat.linewidth;
    this.profileAdd.value = profileAddFor(Math.max(this.lineWeight, 1)) * k;
    if (this.overlayLines) this.overlayLines.edgeWidth(Math.max(this.lineWeight, 1) * k);   // 断口小垂线跟边线一样粗（鼓包，不是另一种线）
    if (this.axesObj) this.axesObj.material.linewidth = Math.min(STATIC_PX * scale, this.lineWeight > 1 ? this.lineWeight * k : 0.6 * k);   // 原生细线（1 px）覆盖的采样点和粗线插件不同，轴同宽会从缝里透红 → 细线模式下轴画 0.6 px   // 轴不比边粗：压在轴上的边要整条盖住轴（2× 屏上轴 2.4 px > 边 1.5 px → 边成了「红边夹黑芯」，2026-10-25）
  }

  /** 世界单位/CSS 像素（在点 p 的深度处）——指示物按屏幕尺寸定大小用。XR：按到 HMD 的距离与 XR_PX_PER_DEG 折算。 */
  /** 调试 / 探针：画着的辅助几何的 id 和键（键里有什么归提交方）。 */
  auxKeys(): { id: string; key: string }[] { return [...this.overlayLines.keys(), ...this.overlayMarks.keys()]; }
  private worldPerPx(cam: CameraSource, vp: ViewportSize, p: Vec3): number {
    const eye = this.xrEye();
    if (eye) return (Math.max(0.2, Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z)) * (Math.PI / 180)) / XR_PX_PER_DEG;
    if (cam.projection === "persp") {
      const e = cam.eye(), f = cam.forward();
      const z = Math.max((p.x - e.x) * f.x + (p.y - e.y) * f.y + (p.z - e.z) * f.z, cam.nearClamp());
      return (2 * z * Math.tan(cam.fovY / 2)) / vp.h;
    }
    return (2 * cam.halfH) / vp.h;
  }

  /**
   * 远处能看到多远（世界长度，从视野中心 target 量）：透视 = 远平面，正交 = 深度窗口半宽。无限长的线（参考线 / 充能延长线）画到这么远；
   * 和远平面一起按**场景包围球**定（2026-10-26，user「不应该写死特征长度。我们的普朗克长度到哈勃半径也跨了蛮多数量级了」：
   * 以前远平面 = 眼距×40 + 100 m、正交窗口下限 500 m、参考线 ±200 m——100 m / 500 m / 200 m 在毫米零件和公里场景两头都不对）。
   */
  private viewReach = 1;
  /** 屏幕上的一点 → 过视野中心、正对相机的那张平面上的点（视野中心在画布正中；那张平面上一像素多长处处一样）。XR 里没有屏幕。 */
  private atScreen(cam: CameraSource, vp: ViewportSize, o: OverlayCtx, x: number, y: number): Vec3 | null {
    if (this.xrEye()) return null;
    const k = this.worldPerPx(cam, vp, cam.target), dx = (x - vp.w / 2) * k, dy = (vp.h / 2 - y) * k, t = cam.target;
    return { x: t.x + o.right.x * dx + o.up.x * dy, y: t.y + o.right.y * dx + o.up.y * dy, z: t.z + o.right.z * dx + o.up.z * dy };
  }
  /** 无限长直线（过 p、方向 dir 单位）的可画两端：从离视野中心最近的那点往两边各 viewReach + 那点到中心的距离。 */
  private infLine(p: Vec3, dir: Vec3, target: Vec3): [Vec3, Vec3] {
    const t = (target.x - p.x) * dir.x + (target.y - p.y) * dir.y + (target.z - p.z) * dir.z;
    const c = { x: p.x + dir.x * t, y: p.y + dir.y * t, z: p.z + dir.z * t }, L = this.viewReach + Math.hypot(c.x - target.x, c.y - target.y, c.z - target.z);
    return [{ x: c.x - dir.x * L, y: c.y - dir.y * L, z: c.z - dir.z * L }, { x: c.x + dir.x * L, y: c.y + dir.y * L, z: c.z + dir.z * L }];
  }
  /** 画无限长线的缓存键：视野范围按对数分档、中心按范围量化（相机大挪才重建）。 */
  private reachKey(target: Vec3): string { const q = this.viewReach / 8; return `${Math.round(Math.log2(this.viewReach) * 2)}@${Math.round(target.x / q)},${Math.round(target.y / q)},${Math.round(target.z / q)}`; }
  private syncCamera(cam: CameraSource, vp: ViewportSize, sphere: { c: Vec3; r: number } | null): any {
    const eye = cam.eye(), up = cam.up();
    let c: any;
    if (cam.projection === "persp") {
      c = this.camPersp;
      const d = cam.eyeDist();
      c.fov = (cam.fovY * 180) / Math.PI;
      c.aspect = vp.w / vp.h;
      c.near = Math.max(cam.nearClamp(), d * 0.02);
      const toScene = sphere ? Math.hypot(sphere.c.x - eye.x, sphere.c.y - eye.y, sphere.c.z - eye.z) + sphere.r : 0;
      c.far = Math.max(d * 40, toScene * 1.05, c.near * 100);   // 拉近看小零件时场景的其余部分也不被裁（以前 +100 m 补）
      this.viewReach = c.far;
    } else {
      c = this.camOrtho;
      const halfW = cam.halfW(vp);
      c.left = -halfW; c.right = halfW;
      c.top = cam.halfH; c.bottom = -cam.halfH;
      // 深度窗口围着 target（眼在 5000 m 外）：R 随 zoom 走、并且盖住整个场景（以前下限写死 500 m）；小零件也有细的深度分辨率
      const D = cam.eyeDist(), toScene = sphere ? Math.hypot(sphere.c.x - cam.target.x, sphere.c.y - cam.target.y, sphere.c.z - cam.target.z) + sphere.r : 0;
      const R = Math.max(cam.halfH * 100, toScene * 1.05);
      c.near = Math.max(D * 1e-6, D - R); c.far = D + R;
      this.viewReach = R;
    }
    c.position.set(eye.x, eye.y, eye.z);
    c.up.set(up.x, up.y, up.z);
    c.lookAt(cam.target.x, cam.target.y, cam.target.z);
    c.updateProjectionMatrix();
    return c;
  }

  render(input: FrameInput): void {
    this.ownGraphics();
    const cam = input.camera, vp = input.viewport;
    const presenting = !!this.renderer.xr.isPresenting;
    let cam3: any;
    if (presenting) {
      // XR：three 从 HMD 写 camPersp 姿态与投影；我们只管 near/far（会话 depthNear/Far）
      cam3 = this.camPersp;
      cam3.near = input.near ?? 0.05; cam3.far = 2000;
    } else {
      this.rig.position.set(0, 0, 0); this.rig.rotation.set(0, 0, 0);
      cam3 = this.syncCamera(cam, vp, this.sceneSphere());   // 场景包围球：上传那一下每份几何各算好，这里按摆放合起来
    }
    this.syncLineScale(presenting);
    // ---- 视图对象 + frame graph（步 4）：现状 = 四组往一张画布上追加画的 pass（膜 / 边、地面网格、叠加层、X 光），还是 three 的一个渲染调用；
    //      规划器只决定哪几组存在（X 光关着 = 那条 pass 不在表里，不是画了再藏）。分目标的 pass（泛光 / 描边 / 整数倍放大）等后处理落地。
    cam3.updateMatrixWorld();
    const eye = cam.eye(); this.lastTarget = cam.target;
    this.lastView = { id: "main", camera: { view: cam3.matrixWorldInverse.elements, projection: cam3.projectionMatrix.elements, eye, kind: cam.projection === "persp" ? "persp" : "ortho" }, target: presenting ? { kind: "xr-eye", width: this.flatRes.w, height: this.flatRes.h } : { kind: "canvas", width: this.flatRes.w, height: this.flatRes.h }, budget: DEFAULT_VIEW_BUDGET, quality: "full" };
    this.frameRecipe = this.currentRecipe();   // XR 走引擎自己的那一份
    this.lineEdges.value = LINE_EDGES_GPU[this.frameRecipe.material.lineEdges];   // 画风的线画哪些边（绘制工单第 53 刀）
    this.wanted = residentsOf(this.frameRecipe);
    this.residency.submit(this.wanted, performance.now());   // 画风递交名单：要的亮、不要的藏、久没要的放显存（常驻表）
    { const b = this.frameRecipe.colors.paper; if (b !== this.bgHex) { this.bgHex = b; this.scene.background.setHex(b); } }   // 不走屏幕那条路时的背景 = 环境的背景色
    this.lastPlan = planFrame(this.passes(), ["frame"]);

    // ---- 面：光向 uniform 每帧（视空间：法向走 normalMatrix）；几何只在键变时重建 ----
    // 那一盏灯（light.key）：跟相机 = 度数就是视空间的；钉在世界里 = 世界方向转进视空间。线稿那条和平涂那条读同一个。VR 里照引擎自己的那一份，灯钉在头显上
    if (presenting) { const L = this.xrKeyLight(); this.keyLightV.set(L.x, L.y, L.z).transformDirection(cam3.matrixWorldInverse); }
    else {
      const k = this.frameRecipe.light.key, az = k.az * Math.PI / 180, el = k.el * Math.PI / 180, sa = Math.sin(az) * Math.cos(el), ca = Math.cos(az) * Math.cos(el);
      if (k.followCamera) this.keyLightV.set(sa, Math.sin(el), ca); else this.keyLightV.set(sa, ca, Math.sin(el)).transformDirection(cam3.matrixWorldInverse);
    }
    this.faceMat.uniforms.uLight.value.copy(this.keyLightV);
    // 池级路径：每槽一组节点 + 每池一份几何（只重建变了的池）。内容键由提供者给（世界身份 + 版本 + 淡出集 = 以前的 kid:rev:dimK）；没给 = 每帧都拉
    const styled = this.lastPlan.order.includes("upscale");   // 这一帧走风格那条路（规划器说了算：XR / 截图时它不在表里）
    this.unlitU.value = this.frameRecipe.material.shade === "none";
    this.faceBaseU.uShowTexture.value = this.frameRecipe.material.showTextures; this.faceBaseU.uMarkTint.value = this.frameRecipe.facesTint;
    this.ensurePaper();
    if (!styled && this.tron && (this.frameRecipe.material.rim || this.frameRecipe.material.glow)) this.tron.sync(this.frameRecipe.material.rim, this.frameRecipe.material.glow, 1);   // 不走屏幕那条路：线宽按画布像素（走屏幕的在 renderStyled 里按小图换算）
    if ((this.frameRecipe.material.rim || this.frameRecipe.material.glow) && !this.tron) this.tron = new TronMaterials(DEPTH.face, DEPTH.faceOther, this.lineEdges);
    if (this.frameRecipe.material.pbr && !this.pbr && this.aoBaker) {   // 铸铜：环境图 + 表面材质（遮蔽烘焙器 ensurePaper 已建）
      this.envSky = new EnvSky(); this.pbr = new PbrMaterials(this.aoBaker.uniforms, this.faceBaseU, this.envSky, DEPTH.face, DEPTH.faceOther);
      this.pbr.ground.layers.set(GROUND_LAYER); this.scene.add(this.pbr.ground);
    }
    this.perf.time("syncSource", () => this.syncSource());   // 取账：变了的那几份重拿（null = 全部重拿）
    // 正在编辑的那一层（事实）和编辑叠加层开没开（模式定）：前者定共面时谁赢，两样一起定编辑线画在哪（user 12-14：front 退掉，「它和 editing 是同一个事实」）
    const editing = input.editing?.() ?? null, editOverlay = input.editOverlay?.() ?? true;
    const editKey = editing ? `${editing.pool}#${editing.id}` : null;
    const dk = `${this.contentGen}:${this.lineStyleInUse()}:${this.frameLookKey()}:${editKey ?? "*"}:${editOverlay ? 1 : 0}`;
    if (dk !== this.dressKey) { this.dressKey = dk; this.dress(editKey, editOverlay); }
    this.syncPaper(cam3);   // 平涂 / 地面 / 遮蔽（剪纸）：没用到 = 地面藏着、什么都不建
    const raw = input.marks ? input.marks() : [];
    const marks = this.frameRecipe.facesAsEdges ? this.facesAsEdgesOnce(raw) : raw;   // 画风说选中的面画成边（Tron）：先换成边的标记（标记和几何都没变 = 用上一次换好的）
    this.syncMarks(marks, input.hiddenEdges?.() === true);   // 标记（选中 / 悬停的面换材质槽；刀 b）：行号经 face / edge 对照换成顶点段

    // ---- 地面网格 + 三色轴：跟上下文的帧（绘图轴 / 组的轴）与格距走（0.11 ⑤）----
    // 显示不细分（user 2026-10-25「即使开了，grid也不应该在显示层细分」「sub incremental就是sub刻度的」）：吸附的 1/5、1/10 只管吸，像尺子上的小刻度，不画成网格线
    // 层 = 编辑器给的进位表，每帧按视线目标处一像素多长挑一段（GRID_FRAG 头）；grid = null = 栅格面「关」：网格和三色轴都不画（user 10-30「grid除了三个平面之外还能关。和坐标轴一起关」）
    const gfr = input.grid?.frame ?? WORLD_FRAME3;
    const gk = `${gfr.origin.x},${gfr.origin.y},${gfr.origin.z}|${gfr.x.x},${gfr.x.y},${gfr.x.z}|${gfr.y.x},${gfr.y.y},${gfr.y.z}|${gfr.z.x},${gfr.z.y},${gfr.z.z}|${this.frameRecipe.light.axisColors?.join(",") ?? ""}`;
    if (gk !== this.gridKey) { this.gridKey = gk; this.rebuildGrid(gfr); }
    this.syncGridSpan(cam3, cam.target);
    const gridShown = input.grid !== null;
    for (const o of [this.gridMesh, this.axesObj, this.gridPix, this.axesPix]) if (o) o.visible = gridShown;
    if (input.grid) { const lv = ladderWindow(input.grid.ladder, this.worldPerPx(cam, vp, cam.target), GRID_FINEST_PX, GRID_LEVELS), u = this.gridMat.uniforms.uLv.value as number[]; for (let k = 0; k < GRID_LEVELS; k++) u[k] = lv[k]; }

    // ---- 叠加层（步 6a 线段族 / 6b 点 标记 三角 文字）：内容归编辑器（view.overlay），量尺归这里（一像素多长 / 视野多远 / 相机三轴；XR 和桌面在 worldPerPx 里分）----
    const octx: OverlayCtx = {
      worldPerPx: (p) => this.worldPerPx(cam, vp, p),
      infLine: (p, dir) => this.infLine(p, dir, cam.target),
      atScreen: (x, y) => this.atScreen(cam, vp, octx, x, y),
      reachKey: () => this.reachKey(cam.target),
      target: cam.target, forward: cam.forward(),
      right: { x: cam3.matrixWorld.elements[0], y: cam3.matrixWorld.elements[1], z: cam3.matrixWorld.elements[2] },
      up: { x: cam3.matrixWorld.elements[4], y: cam3.matrixWorld.elements[5], z: cam3.matrixWorld.elements[6] },
      lineWeightPx: this.lineWeight, dpr: this.renderer.getPixelRatio?.() || 1, look: this.frameLook(), lookKey: this.frameLookKey(),
      pixelCss: styled ? this.styledK() / this.dpr : 1 / this.dpr,
      marks: this.frameMarks(), status: { selected: this.markHex("edgeSelected"), scrub: this.markHex("edgeHot"), warn: this.markHex("edgeWarn") },
    };
    const items = input.overlay ? input.overlay(octx) : [];
    this.overlayLines.sync(items.filter((it): it is OverlayLines => it.kind === "lines"), styled && this.lineStyleInUse() === "pixel", styled);   // 像素那条路：细线 = 1 像素 GL 线（和模型的边同一条规矩）
    this.overlayMarks.sync(items.filter((it) => it.kind !== "lines") as Exclude<OverlayItem, OverlayLines>[], this.dpr, styled ? this.styledK() : 1, styled);
    // 正在编辑的那一层（上岸表第 110 件）：点和软边淡线的样子归画风，不走标记；编辑叠加层关着（绘制模式）= 不画
    const overlayAt = editOverlay ? editing : null;
    this.syncPoints(marks, overlayAt, input.pointLook ? input.pointLook(octx) : null, styled ? this.styledK() : 1);   // 点（上岸表第 102 件）：样子问画风，量尺和叠加层的点同一套
    if (input.editLineLook) { const c = input.editLineLook(octx).color; this.editThickMat.color.setHex(c); this.editPixelMat.color.setHex(c); }   // 编辑线的颜色归画风
    this.syncSoftEdges(overlayAt, input.softEdgeLook ? input.softEdgeLook(octx) : null, styled);

    const t0 = performance.now();
    const info3 = this.renderer.info;
    if (!styled) { this.prepareLines(cam3, this.flatRes.w, this.flatRes.h); this.renderer.render(this.scene, cam3); }
    else { info3.autoReset = false; info3.reset(); try { this.renderStyled(cam3); } finally { info3.autoReset = true; } }
    // ---- 血槽位（步 7）：三个数 + 预算核对。显存 = 每份几何的显卡副本 + 风格的小图 ----
    const info = info3?.render;
    // 显存 = 实际常驻的（常驻表；以前只算当前画风的那几块：切过别的画风后显存比显示的多）
    let bytes = this.residency.bytes() + this.facePlanes.bytes();
    for (const g of this.gpus.values()) bytes += g.bytes;   // 每份几何上传那一下数好的（数组传上去就放了）
    const m: Measurement = { frameMs: performance.now() - t0, vramMb: bytes / 1048576, drawCalls: info?.calls ?? 0, triangles: info?.triangles ?? 0, passes: this.lastPlan?.order.length ?? 0 };
    this.lastMeasurement = m; this.lastBudget = this.lastView ? checkBudget(m, this.lastView.budget) : null;
    const P = this.perf;
    P.last["render.ms"] = m.frameMs; P.last["render.drawCalls"] = m.drawCalls; P.last["render.triangles"] = m.triangles ?? 0; P.last["render.vramMb"] = m.vramMb;
    if (this.lastBudget?.over.length) P.count["budget.over"] = (P.count["budget.over"] ?? 0) + 1;
    if (!this.capturing) this.onMeasured?.(this.lastBudget, m);   // 血槽位披露（app 层决定什么时候说；截缩略图那帧不算）
  }

  /** 平涂的材质 / 地面 / 遮蔽烘焙器：第一次有预设要它们时才建（要在拉流之前：槽节点换材质要用）。 */
  private ensurePaper(): void {
    const p = this.frameRecipe;
    if (this.paper || (!p.light.ao && !p.light.ground && p.material.shade !== "flat" && p.material.shade !== "pbr" && !isPixelSky(p))) return;
    this.aoBaker = new AoBaker(this.faceBaseU);
    this.paper = new PaperMaterials(this.aoBaker.uniforms, this.faceBaseU, DEPTH.face, DEPTH.faceOther);
    this.paper.ground.layers.set(GROUND_LAYER); this.scene.add(this.paper.ground);
  }
  /**
   * 平涂 / 地面 / 遮蔽（剪纸 · 色纸）：预设要地面或遮蔽才建。遮蔽 = 后台作业的小学版：内容键（提供者给）变了先记下，停手 AO_QUIET_MS 才重烘
   * （拖着改的时候影子停在上一份，停手后跟上；第一次立刻烘）；烘的时间记在 perf.last["aoBake"]。场景是空的（没有包围球）= 不烘、不遮。
   */
  private syncPaper(cam3: any): void {
    const p = this.frameRecipe, L = p.light;
    // 走哪条按画风递交的名单（residentsOf，和常驻表同一个来源）；藏 / 亮归常驻表，这里不开关任何东西（以前各条分支记得藏别人的——早退那条漏了写实的海天地面）
    if (!this.paper || !(this.wanted.has("paperGround") || this.wanted.has("pbrGround"))) return;
    const sphere = this.sceneSphere();
    const env = L.env, az = (env?.sunAz ?? 0) * Math.PI / 180, el = (env?.sunEl ?? 0) * Math.PI / 180;
    const sunW = env ? { x: Math.sin(az) * Math.cos(el), y: Math.cos(az) * Math.cos(el), z: Math.sin(el) } : null;   // 世界（z 上）；实验室坐标 = (x, z, −y)
    if (L.ao && this.aoBaker) {
      const ck = `c${this.contentGen}`, now = performance.now();
      if (ck !== this.aoSeen) {
        this.aoSeen = ck; this.aoChangedAt = now;
        if (this.aoBaked !== "") { if (this.aoTimer) clearTimeout(this.aoTimer); this.aoTimer = setTimeout(() => { this.aoTimer = null; this.onRedrawWanted?.(); }, AO_QUIET_MS + 10); }
      }
      const want = `${ck}|${sunW ? `${sunW.x.toFixed(4)},${sunW.y.toFixed(4)},${sunW.z.toFixed(4)}` : "-"}`;   // 太阳那格跟着预设走：只换了太阳（换风格）= 内容没变，立刻烘
      if (sphere && this.aoBaked !== want && (this.aoBaked === "" || this.aoBaked.startsWith(`${ck}|`) || now - this.aoChangedAt >= AO_QUIET_MS)) {
        const baker = this.aoBaker;
        this.perf.time("aoBake", () => baker.bake(this.renderer, this.scene, sphere, sunW));
        this.aoBaked = want;
      }
    }
    cam3.updateMatrixWorld();
    const fade = this.lastView?.camera.kind === "ortho" ? this.lastTarget : (this.lastView?.camera.eye ?? { x: 0, y: 0, z: 0 });
    if (this.wanted.has("pbrGround") && p.material.pbr && this.pbr && this.envSky && env && sunW) {   // 写实 / 铸铜：地面 / 背景归表面那份（环境图 + 太阳 + 遮蔽）
      const es = this.envSky;
      if (es.ensure(this.renderer, env.recipe, [sunW.x, sunW.z, -sunW.y])) { this.perf.last.envBake = es.lastMs; this.perf.count.envBake = (this.perf.count.envBake ?? 0) + 1; }   // 真烘了才记
      this.pbr.sync(p.material.pbr, p.material.surface, p.material.colorize === "model", env, sunW, L.ao, !!sphere && this.aoBaked !== "", L.ground ? { color: L.ground.color, on: 1 } : null, cam3, fade);
      return;
    }
    if (env && sunW && isPixelSky(p)) {   // 像素天：按屏幕的像素密度烘（画面中心一个屏幕像素 = 一格），交给平涂那份背景
      const ps = (this.pixelSky ??= new PixelSky());
      const tpr = this.pixelSkyDensity(cam3);
      if (ps.ensure(this.renderer, env.recipe, [sunW.x, sunW.z, -sunW.y], tpr)) { this.perf.last.envBake = ps.lastMs; this.perf.count.envBake = (this.perf.count.envBake ?? 0) + 1; }
      this.paper.setSky(ps.texture.value);
    } else this.paper.setSky(null);
    this.paper.useModelColor(p.material.colorize !== "none");
    this.paper.sync(p.material.flat ?? { base: PALETTE.face, shadowTint: 0xffffff, contrast: 0, ramp: 1, steps: 1, soft: 0 }, this.keyLightV,
      L.ao, !!sphere && this.aoBaked !== "", L.ground ? { color: L.ground.color, on: 1, grid: 0 } : null, p.colors.paper, cam3, null);
  }

  /**
   * 风格那条路（Tron 第 1 步：像素描边）：① 模型画进小图（画布设备像素 ÷ k，k = 像素化 × 设备像素比取整，整数倍）——相机用 view offset 让小图恰好盖住
   * 「k × 小图」那么大一块，画布外多出来的那一点裁掉，叠加层和小图逐像素对齐；② 描边（后处理挂点）③ 最近邻放大回画布并写回深度 ④ 叠加层那一层
   * （网格、三轴、选中边、吸附、gizmo、文字、X 光线）按原分辨率画在上面，被写回的深度挡。选中 / 悬停的面是槽里的节点，跟着模型一起像素化。
   */
  /** 像素天每弧度几格：画面中心一个屏幕像素 = 一格。相机的竖直视野盖住整块画布，走屏幕那条路时一个屏幕像素 = ky 个设备像素
   *  （固定屏、全屏、铺满都一样算：全屏改的是 ky，所以换全屏会按新的密度重烘）；不走屏幕那条路 = 一个设备像素一格。正交相机没有视野角，照 45° 算。 */
  private pixelSkyDensity(cam3: any): number {
    const styled = isStyled(this.frameRecipe), ky = styled ? this.styledKXY()[1] : 1;
    const fov = cam3.isPerspectiveCamera ? cam3.fov * Math.PI / 180 : Math.PI / 4;
    return (this.flatRes.h / ky / 2) / Math.tan(fov / 2);
  }
  /** 小图一格 = 几个设备像素（固定屏：放得下的最大整数倍，居中、四周黑边；铺满：像素化 × 设备像素比取整）。 */
  private styledK(): number { return this.styledKXY()[0]; }
  private autoBuf: Uint8Array | null = null;
  private curveSuggestion: number | null = null;
  quantCurveSuggestion(): number | null { return this.curveSuggestion; }
  /** 色阶量化曲线「自动」：读回这一帧的小图（量化之前的），亮度照量化那一步一样按暗色 → 亮色归一；两档 = 大津法挑阈值，多档 = 中位数；
   *  只统计不是背景色的像素；交回让它落到 0.5 的伽马（log 0.5 / log t），夹在 0.2–5。小图很小（最大几百 × 几百），读回只在开着「自动」的画风、画面要重画时做一次。 */
  private autoCurve(low: any, w: number, h: number, q: { readonly levels: number | null; readonly dark: number; readonly light: number }, bg: number): number {
    const n = w * h * 4;
    if (!this.autoBuf || this.autoBuf.length !== n) this.autoBuf = new Uint8Array(n);
    try { this.renderer.readRenderTargetPixels(low, 0, 0, w, h, this.autoBuf); } catch { return 1; }
    const lum = (c: number): number => (0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;
    const d = lum(q.dark), span = Math.max(lum(q.light) - d, 1e-3), hist = new Float64Array(256), b = this.autoBuf;
    // 只统计画出来的东西：背景色的像素不算（整张图里背景和物体正好分成两堆，算进去挑出来的阈值只会把物体和背景分开，物体里面一片黑）
    const br = (bg >> 16) & 255, bgG = (bg >> 8) & 255, bb = bg & 255;
    let total = 0;
    for (let i = 0; i < n; i += 4) {
      if (Math.abs(b[i] - br) <= 2 && Math.abs(b[i + 1] - bgG) <= 2 && Math.abs(b[i + 2] - bb) <= 2) continue;
      const y = Math.min(1, Math.max(0, ((0.299 * b[i] + 0.587 * b[i + 1] + 0.114 * b[i + 2]) / 255 - d) / span)); hist[Math.min(255, Math.floor(y * 256))]++; total++;
    }
    if (total < 16) return 1;
    let t = 0.5;
    if (q.levels === 2) {   // 大津法：两类之间的方差最大的那一刀
      let sum = 0; for (let k = 0; k < 256; k++) sum += k * hist[k];
      let wB = 0, sB = 0, best = -1;
      for (let k = 0; k < 256; k++) { wB += hist[k]; if (!wB) continue; const wF = total - wB; if (!wF) break; sB += k * hist[k]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; t = (k + 1) / 256; } }
    } else { let acc = 0; for (let k = 0; k < 256; k++) { acc += hist[k]; if (acc >= total / 2) { t = (k + 0.5) / 256; break; } } }
    if (!(t > 0.01 && t < 0.99)) return 1;
    return Math.min(5, Math.max(0.2, Math.log(0.5) / Math.log(t)));
  }
  /** 有壳的屏四边留多宽的框（设备像素）：画面短边的 5%，至少 FILL_SHELL_PX 个 CSS 像素（user 12-14「所有的屏幕全屏的时候都要有框」；显像管的黑玻璃和壳的内沿要放得下）。没有壳 = 0。 */
  private shellFrame(): number {
    const sc = this.frameRecipe.screen;
    return sc.shell && !this.capturing ? Math.round(Math.max(FILL_SHELL_PX * this.dpr, 0.05 * Math.min(this.flatRes.w, this.flatRes.h))) : 0;
  }
  /** 横、竖各几个设备像素一格。固定屏的像素不是方的（aspect = 高 ÷ 宽）时横竖各取整数：从放得下的最大 kx 往下找，竖 = round(kx × aspect)；
   *  先找比例差不到 2% 的（DOS 的 1.2 = 5:6、10:12），找不到就取放得下的里面比例最准的（宁可画面小一圈，不让画面变形）。 */
  private styledKXY(): readonly [number, number] {
    const sc = this.frameRecipe.screen, m = 2 * this.shellFrame(), W = this.flatRes.w - m, H = this.flatRes.h - m;   // 有壳 = 四边先让出一圈框
    if (sc.ratio || !sc.fixed) { const k = Math.max(1, Math.round(sc.pixelate * this.dpr)); return [k, k]; }   // 只定比例：一格照 pixelate，屏多大由 fixedNow 照画布定
    const f = sc.fixed;
    if (f.fit) { const k = Math.max(1, Math.min(W / f.width, H / (f.height * f.aspect))); return [k, k * f.aspect]; }   // 全屏：按比例撑满，可以是非整数倍（user 12-14「全屏撑满时允许非整数倍」）
    let best: [number, number] = [1, Math.max(1, Math.round(f.aspect))], bestErr = Infinity;
    for (let kx = Math.max(1, Math.floor(W / f.width)); kx >= 1; kx--) {
      const ky = Math.max(1, Math.round(kx * f.aspect)); if (ky * f.height > H) continue;
      const err = Math.abs(ky / kx / f.aspect - 1);
      if (err <= 0.02) return [kx, ky];
      if (err < bestErr) { best = [kx, ky]; bestErr = err; }
    }
    return best;
  }
  /** 这一帧的固定屏：像素轴是固定屏 = 它；只定比例 = 画布里（四边先让出壳的框）放得下的最大的 aspect 矩形，按一格 k 个设备像素折成整数个画面像素；铺满 = null。 */
  private fixedNow(): ScreenRecipe["fixed"] {
    const sc = this.frameRecipe.screen;
    if (!sc.ratio) return sc.fixed;
    const a = sc.ratio.aspect, k = Math.max(1, Math.round(sc.pixelate * this.dpr)), m = 2 * this.shellFrame();
    const W = Math.max(1, this.flatRes.w - m), H = Math.max(1, this.flatRes.h - m), w = Math.min(W, H * a);
    return { width: Math.max(1, Math.floor(w / k)), height: Math.max(1, Math.floor(w / a / k)), aspect: 1, fit: false };
  }
  private renderStyled(cam3: any): void {
    const p = this.frameRecipe, W = this.flatRes.w, H = this.flatRes.h;
    const sc0 = this.frameRecipe.screen, [k, ky] = this.styledKXY();
    const sc = this.capturing && sc0.shell ? { ...sc0, shell: null } : sc0;   // 缩略图不带塑料壳（只拍画面）
    const ps = (this.pixelScreen ??= new PixelScreen());
    const fixed = this.fixedNow(), low = ps.prepare(W, H, k, fixed, sc.shell && !fixed ? this.shellFrame() : 0, ky), target = this.renderer.getRenderTarget();
    const bg = this.scene.background, mask = cam3.layers.mask, auto = this.renderer.autoClear;
    const cc = this.renderer.getClearColor(new THREE.Color()), ca = this.renderer.getClearAlpha();
    // 辅助几何缺省跟内容一起进小图（切刀第 2 步）；排在后处理之后的 / 原分辨率的，这一帧有才多画那一遍（画风表开了白名单才有）
    const late = this.overlayLines.has("late") || this.overlayMarks.has("late") || this.ptPasses.has("late"), native = this.overlayLines.has("native") || this.overlayMarks.has("native") || this.ptPasses.has("native");
    const toLow = (): void => cam3.setViewOffset(W, H, ps.ox, H - ps.oy - ps.h * ky, ps.w * k, ps.h * ky);   // 小图盖住画布上的哪一块（固定屏 = 居中那一块；相机不变 = 拾取照旧对得上）
    try {
      // ① 模型 + 辅助几何 + 网格 → 小图：先清成画风背景色的原始 sRGB 数（setRGB 按线性空间存 = 原样写进渲染目标）；
      //    网格 / 轴用 1 像素线版跟内容一起进小图（T101；切刀第 2 步起走这条路的画风全都这样，Tron 用自己的网格色，T57）
      const b = p.colors.paper;
      this.scene.background = null;
      this.renderer.setClearColor(this.tmpColor.setRGB(((b >> 16) & 255) / 255, ((b >> 8) & 255) / 255, (b & 255) / 255, THREE.LinearSRGBColorSpace), 1);
      cam3.layers.mask = 1 | (1 << GROUND_LAYER) | (1 << PIXEL_GRID_LAYER) | (1 << AUX_LAYER);
      if (this.gridPix) {
        const u = this.gridPix.material.uniforms, c = this.pixelGridColor(p), f = this.gridFrame;
        u.uRes.value.set(ps.w, ps.h);
        u.uAxX.value.set(f.x.x, f.x.y, f.x.z).transformDirection(cam3.matrixWorldInverse); u.uAxY.value.set(f.y.x, f.y.y, f.y.z).transformDirection(cam3.matrixWorldInverse); u.uColor.value.set(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255); u.uStipple.value = p.light.gridStipple ? 1 : 0; u.uMinPx.value = p.light.gridStipple ? PIXEL_GRID_MIN_PX_STIPPLE : PIXEL_GRID_MIN_PX;
      }
      toLow();
      if (this.gridPix) this.gridPix.material.uniforms.uProj.value.copy(cam3.projectionMatrix);   // 小图那遍的投影（含视口偏移）：解析雅可比用
      const pxScale = H / this.dpr / ps.h;   // LineSegments2 按画布 CSS 视口算像素：小图里线宽要乘回去（tron-shader.ts 头）——不乘 = 粗线在小图里只有几分之一像素宽、画成断断续续的虚线（user 10-29 iPad 截图：线稿粗细 1.5 的粗线路）
      if (this.tron && (p.material.rim || p.material.glow)) this.tron.sync(p.material.rim, p.material.glow, pxScale);
      const lw0 = this.edgeMat.linewidth, lwd0 = this.edgeDimMat.linewidth, pa0 = this.profileAdd.value;
      this.edgeMat.linewidth = lw0 * pxScale; this.markEdgeMat.linewidth = lw0 * pxScale; this.edgeDimMat.linewidth = lwd0 * pxScale; this.editThickMat.linewidth = lw0 * pxScale; this.profileAdd.value = pa0 * pxScale;
      this.overlayLines.scaleMain(pxScale);   // 主分辨率的粗线在小图里按小图像素
      const restoreLines = (): void => { this.edgeMat.linewidth = lw0; this.markEdgeMat.linewidth = lw0; this.edgeDimMat.linewidth = lwd0; this.editThickMat.linewidth = lw0; this.profileAdd.value = pa0; this.overlayLines.scaleMain(1); };
      try {
      this.prepareLines(cam3, ps.w * LINE_PLANES_PER_PIXEL, ps.h * LINE_PLANES_PER_PIXEL);
      this.inkMark(true);
      try { this.renderer.setRenderTarget(low); this.renderer.render(this.scene, cam3); } finally { this.inkMark(false); }
      if (p.post.pixelOutline?.structure && !p.post.bloom) this.renderStructure(cam3, ps);   // 结构线：同一个相机（含小图的视口偏移）
      if (p.post.bloom) {
        // 辉光那遍：同一个场景再画一遍进半精度的辉光图（面只出轮廓光、线全色、被挡的边 × 0.4、地格的光）
        const bl = (this.bloom ??= new Bloom()); bl.prepare(ps.w, ps.h);
        // 辉光图清成黑的：背景不发光（以前 Tron 带着一块和背景同色、不画的地面，那一遍里它把整屏写成黑的；画风工单第 2 刀拿掉那块地面之后由这里清）
        this.tron?.setGlowPass(true); this.paper?.setGlowPass(true); this.renderer.setClearColor(this.tmpColor.setRGB(0, 0, 0), 1);
        const unhush = p.material.shade === "rim" ? null : this.hushFaces();   // 伪 HDR：普通的面亮度到不了 1，辉光那遍只写深度（挡住后面的线，自己不晕开）
        try { this.renderer.setRenderTarget(bl.glow); this.renderer.render(this.scene, cam3); } finally { unhush?.(); this.tron?.setGlowPass(false); this.paper?.setGlowPass(false); this.renderer.setClearColor(this.tmpColor.setRGB(((b >> 16) & 255) / 255, ((b >> 8) & 255) / 255, (b & 255) / 255, THREE.LinearSRGBColorSpace), 1); }
        if (late) this.renderLayer(cam3, LATE_LAYER, low);   // 排在辉光之后：画进小图（辉光图已经取过样了 = 它们不发光）
        cam3.clearViewOffset();
        // ② 辉光合成（后处理挂点）③ 放大回画布（屏幕一刀：CRT 电视）
        bl.run(this.renderer, low.texture, ps.postTarget, p.post.bloom);
        ps.upscale(this.renderer, target, this.ghosted(ps, sc), sc, native, this.dpr);
      } else {
        cam3.clearViewOffset();
        // ② 描边（后处理挂点；把小图的深度一起写进描边后的那张）③ 放大
        const q = p.post.quantize, sug = q ? this.autoCurve(low, ps.w, ps.h, q, b) : null;   // 色阶量化曲线：量化的时候每一帧照小图统计一个推荐值（面板上显示；「自动」同一帧就用上，不晚一帧）
        this.curveSuggestion = sug;
        const quantize = q && q.curve === "auto" ? { ...q, curve: sug ?? 1 } : q;
        ps.outline(this.renderer, { outline: p.post.pixelOutline, background: b, near: cam3.near, far: cam3.far, ortho: !!cam3.isOrthographicCamera, bgInTex: true, quantize });
        if (late) { toLow(); this.renderLayer(cam3, LATE_LAYER, ps.postTarget); cam3.clearViewOffset(); }   // 排在描边之后：同一张小图、同一块深度
        ps.upscale(this.renderer, target, this.ghosted(ps, sc), sc, native, this.dpr);
      }
      } finally { restoreLines(); }
      // ④ 原分辨率那层（混合分辨率这项功能；缺省没人用 = 这一遍不画）：放大那遍把小图的深度写回了画布，照样被模型挡
      if (native) { this.prepareLines(cam3, W, H); this.renderLayer(cam3, NATIVE_LAYER, target); }
    } finally {
      this.scene.background = bg; cam3.layers.mask = mask; this.renderer.autoClear = auto; this.renderer.setClearColor(cc, ca);
      if (cam3.view?.enabled) cam3.clearViewOffset();
    }
  }
  /** 这一遍画线之前：面的平面画进 w × h。这一帧没有线、没有网格和坐标轴 = 不画。VR 还没接（要两只眼睛各画一张）= 当作没有面、线全露。 */
  private prepareLines(cam3: any, w: number, h: number): void {
    if (this.renderer.xr.isPresenting) { this.facePlanes.off(); return; }
    const faces = new Set<any>(); let lines = !!this.gridMesh?.visible || !!this.frameRecipe.post.pixelOutline?.structure || !!this.soft?.obj.visible || this.overlayLines.any() || this.overlayMarks.anyTris();
    for (const g of this.gpus.values()) for (const n of g.nodes) { if (n.plain.visible) faces.add(n.plain); if (n.linesVisible || n.pixel.visible || n.thickMark.visible) lines = true; }
    this.facePlanes.prepare(this.renderer, this.scene, cam3, w, h, lines ? faces : null);
  }
  /** 结构线的小图（像素描边用）：和线稿同一套边（轮廓、开放边、硬边），照几何画成 1 像素线，露不露和别的线同一个判断。编辑线、标记不在里面。
   *  轮廓也在里面：东西坐在地上的那一圈、贴着脸的刘海，前后差得太少，描边看深度找不到。 */
  private readonly structureMat: any = contourLineMaterial({ color: 0xffffff, depthWrite: false });
  private renderStructure(cam3: any, ps: PixelScreen): void {
    const shown: { n: SlotNodes; visible: boolean; geometry: any }[] = [], lines = new Set<any>();
    for (const g of this.gpus.values()) for (const n of g.nodes) {
      if (!n.plain.visible || n.thickLines || !n.pixelSrc.getAttribute("position")) continue;
      shown.push({ n, visible: n.pixel.visible, geometry: n.pixel.geometry }); lines.add(n.pixel); n.pixel.geometry = n.pixelSrc; n.pixel.visible = true;
    }
    const hidden: any[] = [];
    this.scene.traverseVisible((o: any) => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && !lines.has(o)) hidden.push(o); });
    for (const o of hidden) o.visible = false;
    const mask = cam3.layers.mask, over = this.scene.overrideMaterial, auto = this.renderer.autoClear, cc = this.renderer.getClearColor(new THREE.Color()), ca = this.renderer.getClearAlpha();
    cam3.layers.mask = 1; this.scene.overrideMaterial = this.structureMat; this.renderer.autoClear = false;
    this.renderer.setClearColor(this.tmpColor.setRGB(0, 0, 0), 0);
    try { this.renderer.setRenderTarget(ps.structureTarget()); this.renderer.clear(true, false, false); this.renderer.render(this.scene, cam3); }   // 深度是小图那一张，不清
    finally {
      cam3.layers.mask = mask; this.scene.overrideMaterial = over; this.renderer.autoClear = auto; this.renderer.setClearColor(cc, ca);
      for (const o of hidden) o.visible = true;
      for (const s of shown) { s.n.pixel.visible = s.visible; s.n.pixel.geometry = s.geometry; }
    }
  }
  /** 残影：描边 / 辉光之后的小图和上一帧混（屏幕的旋钮 ghost = 衰减时间）；拍缩略图那一帧不混、也不动历史。交回放大那一遍读的贴图。 */
  private ghostAt = 0;
  private ghosted(ps: PixelScreen, sc: Recipe["screen"]): any {
    if (this.capturing) return ps.postTarget.texture;
    const now = performance.now(), dt = (now - this.ghostAt) / 1000; this.ghostAt = now;
    return ps.ghost(this.renderer, sc.ghost, dt, sc.panel === 1 || sc.panel === 2 || sc.panel === 6 || sc.panel === 7);
  }
  /** 这一份画风画完一帧之后还要接着画多少秒画面才停下来（残影淡完；没有残影 = 0）。引擎按需画、不自己循环：叫的人照这个数在画面变过之后接着叫 render。 */
  settleSeconds(): number { const sc = this.currentRecipe(); return isStyled(sc) && sc.screen.ghost > 0 ? 5 * sc.screen.ghost : 0; }
  /**
   * 辉光那遍里普通的面只写深度、不写颜色（2026-12-10，user「折纸，用辉光屏反而会过曝」「其实辉光的话，是不是要一点伪 HDR？」）：
   * 发光的东西（发光的线、轮廓光的面、网格、标记的线）照旧写进辉光图；普通的面当作亮度不超过 1 的表面，过不了「超过 1 才晕开」的门槛 = 不进辉光，
   * 但照样挡住后面的线。只有轮廓光（Tron）的面自己分得清哪里发光，那时不用这一步。交回一个放回去的函数。
   */
  private hushFaces(): () => void {
    const touched = new Set<any>();
    for (const g of this.gpus.values()) for (const n of g.nodes) {
      const m = n.plain.material;
      for (const x of Array.isArray(m) ? m : [m]) if (x && x.colorWrite !== false) { x.colorWrite = false; touched.add(x); }
    }
    return () => { for (const x of touched) x.colorWrite = true; };
  }
  /** 只画一层、不清屏、画进 target（风格那条路里排在后处理之后 / 原分辨率那两遍）。 */
  private renderLayer(cam3: any, layer: number, target: any): void {
    const auto = this.renderer.autoClear;
    this.renderer.autoClear = false; cam3.layers.mask = 1 << layer;
    try { this.renderer.setRenderTarget(target); this.renderer.render(this.scene, cam3); } finally { this.renderer.autoClear = auto; }
  }
  /** 风格那条路里网格线的颜色（原始 sRGB）：画风写了就用；没写 = 背景 × 网格系数（和以前的 1 像素网格同一个算法：背景的 sRGB 数 × 系数的线性值）。 */
  private pixelGridColor(p: Recipe): number {
    if (p.light.gridColor !== undefined) return p.light.gridColor;
    const bgc = p.colors.paper, m = hexToLinear(PALETTE.gridMajor);
    const ch = (sh: number, f: number): number => Math.min(255, Math.round(((bgc >> sh) & 255) * f));
    return (ch(16, m[0]) << 16) | (ch(8, m[1]) << 8) | ch(0, m[2]);
  }

  /**
   * 离屏截图（缩略图；转正纪元 2026-09-20）：照现在的画风拍 w×h（user 2026-12-10「catsup 为什么thumb的截图不带画风？」——
   * 以前换白模，理由「画风是视图」是画风按设备记、不进文件的时候的；画风工单第 2 刀起画风跟着文件走）。
   * dpr = 拍出来的几个像素算一个 CSS 像素（主画布是 resize 给的设备像素比）：线宽、像素化、塑料壳都照它算，和屏幕上看着一样密。
   * 走屏幕那条路的画风（像素、固定屏）：照 w/dpr × h/dpr、dpr = 1 画，再每格原样放大 dpr 倍——像素块是整数个 CSS 像素，
   * 叫的人再按 dpr 平均回去（package-thumbnail 的四格平均）块的边不糊（user 12-10「像素屏当然是要有一个整数像素的换算」）。
   * 返回 RGBA、行序**自上而下**（three 读回是自下而上，这里翻好）。XR 会话中不截（相机归 XR）；VR 里退回线稿是另一回事（plainNow）。
   */
  captureRgba(input: FrameInput, dpr = 1): Uint8Array {
    if (this.renderer.xr.isPresenting) throw new Error("captureRgba: not available during an XR session");
    this.ownGraphics();
    // viewport = CSS 尺寸（和 resize 一样）；交回 (w × d) × (h × d) 个像素。2026-12-11 Claude Opus 5.5：以前这里把 viewport 当成拍出来的像素数，
    //   叫的人（src/app/boot.ts 拍缩略图）照合同递 CSS 边长、要 side × dpr，两倍那条路拍出来少了一半 → 抛 → 默认画风存的包里没有缩略图（12-10 起）。
    const vp = input.viewport, d = Math.max(1, Math.round(dpr)), W = vp.w * d, H = vp.h * d;
    const styled = planFrame(this.passes(), ["frame"]).order.includes("upscale");
    const down = styled && d > 1;   // 屏幕那条路：照 CSS 尺寸、一倍画，再每格原样放大 d 倍
    const rw = down ? vp.w : W, rh = down ? vp.h : H, rd = down ? 1 : d;
    const flat0 = this.flatRes, dpr0 = this.dpr;
    const rt = new THREE.WebGLRenderTarget(rw, rh, { depthBuffer: true });
    this.dressKey = "";   // 强制重穿衣服；选区 / 悬停不进缩略图 = 调用方递的是干净视图（叠加层里没有高亮，画家自己藏）
    this.capturing = true;
    this.flatRes = { w: rw, h: rh }; this.dpr = rd;   // 这一帧的画布 = 拍的这一张
    try {
      this.renderer.setRenderTarget(rt);
      this.render({ ...input, viewport: { w: rw / rd, h: rh / rd } });
      const buf = new Uint8Array(rw * rh * 4);
      this.renderer.readRenderTargetPixels(rt, 0, 0, rw, rh, buf);
      const out = new Uint8Array(W * H * 4), f = down ? d : 1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const s = ((rh - 1 - Math.floor(y / f)) * rw + Math.floor(x / f)) * 4, t = (y * W + x) * 4;
        out[t] = buf[s]; out[t + 1] = buf[s + 1]; out[t + 2] = buf[s + 2]; out[t + 3] = buf[s + 3];
      }
      return out;
    } finally {
      this.renderer.setRenderTarget(null);
      rt.dispose();
      this.flatRes = flat0; this.dpr = dpr0;
      this.dressKey = ""; this.capturing = false;   // 下一帧按主视图重穿
    }
  }


  /** 线稿风格（视图菜单「粗线稿」）：池的边换粗线 / 像素线 = 重拉一次（块不变，槽节点换几何）。 */
  setLineStyle(style: LineStyle): void { if (this.lineStyle !== style) { this.lineStyle = style; this.dressKey = ""; } }
  /** 这一帧的 pass 声明：不走屏幕 = 膜 + 边直接画进 frame；走屏幕 = 场景画进小图 → 后处理 → 放大（minccino/recipe recipePasses）。开关 = 在不在表里。
   *  XR 会话里先只走引擎自己的那一份（小图 / 放大还没接两只眼）。 */
  private passes(): PassDecl[] { return recipePasses(this.currentRecipe()); }
  /** 这一帧该用的旋钮：XR 会话里 = 引擎自己的那一份（屏幕那条路没接两只眼；记账在画风工单）。截缩略图照画风画。 */
  private plainNow(): boolean { return this.renderer.xr.isPresenting; }
  private currentRecipe(): Recipe { return this.plainNow() ? this.plainRecipe : this.recipe; }
  private frameLook(): Look { return this.plainNow() ? ENGINE_PLAIN_LOOK : this.look; }
  private frameLookKey(): string { return this.plainNow() ? "plain" : `L${this.lookGen}`; }
  private accent: MarkAccent | null = null;
  setAccent(a: MarkAccent | null): void { if (this.accent !== a) { this.accent = a; this.dressKey = ""; } }   // 重跑标记（颜色在材质 / 拷贝里）
  getAccent(): MarkAccent | null { return this.accent; }
  /** 画风 = 七条轴的值（画风工单第 2 刀）。和现在的一份值一样 = 什么都不做；不一样 = 重翻旋钮、重穿衣服。 */
  setLook(look: Look): void {
    if (look === this.look) return;
    const k = JSON.stringify(look);
    if (k === this.lookJson) { this.look = look; return; }
    const c = compileLook(look);
    this.look = look; this.lookJson = k; this.recipe = c.recipe; this.gaps = c.gaps; this.lookGen++; this.dressKey = "";
  }
  getLook(): Look { return this.look; }
  lookGaps(): readonly string[] { return this.gaps; }
  private lookJson = JSON.stringify(ENGINE_PLAIN_LOOK);
  /** 不走屏幕那条路时的背景色（sRGB）。 */
  private bgHex: number = PALETTE.background;
  /** 正在截缩略图（这一帧不报血槽位）。 */
  private capturing = false;
  getLineStyle(): LineStyle { return this.lineStyle; }
  /** 实际画的线：像素化的风格（像素描边等）锁成原生 1 像素线——光栅器自己的 Bresenham = 像素准确；粗线是三角形拼的，放大后台阶不匀（user 10-29「调成1px就lineart perfect了……像素的时候锁1px加这么一条风格覆盖」）。Tron 例外：它自己的发光粗线。 */
  lineStyleInUse(): LineStyle { const p = this.frameRecipe; return isStyled(p) && !p.material.glow ? "pixel" : this.lineStyle; }
  /** 线稿粗细（设备像素）：1 = 原生线；> 1 = 粗线 + SU 轮廓线。 */
  setLineWeight(w: number): void { this.lineWeight = w; this.setLineStyle(w > 1 ? "thick" : "pixel"); }
  getLineWeight(): number { return this.lineWeight; }

  /** 探针：这一帧不在主分辨率画的 / 排在后处理之后的辅助几何 id（缺省都空：画风表开了白名单才有）。 */
  nativeIds(): string[] { return [...this.overlayLines.idsIn("native"), ...this.overlayMarks.idsIn("native")]; }
  lateIds(): string[] { return [...this.overlayLines.idsIn("late"), ...this.overlayMarks.idsIn("late")]; }
  overlayVisible(id: string): boolean { return this.overlayLines.isVisible(id) || this.overlayMarks.isVisible(id); }
  /** 引擎这边的入口：流提供者（编辑器那边的 EditorStreamProvider；骨架稿 v2 不变量 2：引擎拉、提供者吐）。 */
  /** 内容那一道（大刀第三十三刀）：换了源 / 不给源 = 下一帧全部重拿；开着的那本账合上。 */
  setSource(src: SceneSource | null): void {
    if (src === this.source) return;
    this.cursor?.close(); this.cursor = null; this.source = src; this.refetchAll = true;
  }
  /** 名单用的三样（大刀第四十五刀，HeldSource）：取账 = 每帧开头那一下；全部重拿 = 下一次取账整个重来；手里每份形状的摘要（收到时算好的）。 */
  takeSource(): void { this.syncSource(); }
  refetchSource(): void { this.refetchAll = true; }
  held(): Held { return [...this.gpus.keys()].sort().map((p) => { const g = this.gpus.get(p)!; return [p, g.heldGeo, g.heldPlace] as const; }); }
  /** 场景的包围球（先取一次账，好让相机在画之前就知道东西在哪；不在契约里，给开发页 / 探针摆相机用）。没有内容 = null。 */
  sceneBounds(): { c: Vec3; r: number } | null { this.syncSource(); return this.sceneSphere(); }
  /** 取账：null = 全部重拿；不然只重拿账上那几份（摆放先，新出现的那份顺手拿几何）。线稿设定换了 = 线全部重拿（这里跟几何一起拿）。 */
  private syncSource(): void {
    this.ownGraphics();
    const src = this.source;
    if (!src) { if (this.gpus.size) { for (const p of [...this.gpus.keys()]) this.dropPool(p); this.contentGen++; } return; }
    if (!this.cursor) { this.cursor = src.cursor(); this.refetchAll = true; }
    let d = this.cursor.take();
    const bevel = (this.recipe.material.pbr?.bevel ?? 0) > 0;
    if (bevel !== this.bevelBuilt) { this.bevelBuilt = bevel; this.refetchAll = true; }
    if (this.refetchAll) { d = null; this.refetchAll = false; }
    const thick = this.lineStyleInUse() === "thick", geo = new Set<PoolId>();
    let texChanged = false;
    if (d === null) {
      for (const p of [...this.gpus.keys()]) this.dropPool(p);
      this.dropTextures();   // 全部重拿 = 贴图也全部重拿（下面传几何时再问）
      for (const p of src.pools()) if (this.takePlacements(p)) geo.add(p);
    } else {
      for (const p of d.placements) if (this.takePlacements(p)) geo.add(p);
      for (const p of d.geometry) if (this.gpus.has(p)) geo.add(p);
      for (const t of d.textures) if (this.textures.has(t)) { this.fetchTexture(t); texChanged = true; }   // 只管用着的那几张
    }
    if (thick !== this.linesThick) { this.linesThick = thick; for (const p of this.gpus.keys()) geo.add(p); }
    for (const p of geo) this.upload(p, thick);
    if (this.textures.size) {   // 没有几何用着的贴图放掉
      const used = new Set<TextureId>();
      for (const g of this.gpus.values()) if (g.map !== null) used.add(g.map);
      for (const [id, t] of [...this.textures]) if (!used.has(id)) { this.freeTexture(t); this.textures.delete(id); }
    }
    if (d === null || d.geometry.length || d.placements.length || geo.size || texChanged) this.contentGen++;
  }
  /** 向上游要一张贴图的像素，传给显卡（换掉手上的那一张）。上游这一刻没有 = 记成 null。放大、缩小都取最近的那一格（像素画看得清；以后归材质 / 画风）。 */
  private fetchTexture(id: TextureId): void {
    const had = this.textures.get(id), px = this.source!.texture(id);
    this.ownGraphics();   // 上游可以在 texture() 里用共用的显卡画面（合成）
    if (!px || !(px.width > 0) || !(px.height > 0)) { this.freeTexture(had); this.textures.set(id, null); return; }
    // 已经在显卡上的那一种（绘制工单第 14 刀）：不上传。three 的贴图对象只是一个壳，背后指着上游的那一张；上游每次交的可能不是同一张，所以每次都重新指。
    if ("onGraphics" in px) {
      if (!px.onGraphics) { this.freeTexture(had); this.textures.set(id, null); return; }
      let t = had && !had.own ? had : null;
      if (!t) { this.freeTexture(had); const tex = new THREE.Texture(); tex.generateMipmaps = false; t = { tex, w: 0, h: 0, own: false }; this.textures.set(id, t); }
      const props = this.renderer.properties.get(t.tex);
      props.__webglTexture = px.onGraphics; props.__webglInit = true;   // three 照「已经传过」办：version 是 0，绑的时候不上传、不改取样设置
      t.w = px.width; t.h = px.height;
      return;
    }
    if (px.rgba.length !== 4 * px.width * px.height) { this.freeTexture(had); this.textures.set(id, null); return; }
    // 上游说只有一个矩形变了、手上那一张大小没变 = 只重传那一块（绘制工单第 11 刀）
    const c = px.changed;
    if (had && had.own && c && had.w === px.width && had.h === px.height && c.x >= 0 && c.y >= 0 && c.x + c.w <= px.width && c.y + c.h <= px.height) {
      had.tex.image.data = px.rgba;   // 显卡画面丢了又恢复时 three 整张重传用的那一份
      if (c.w > 0 && c.h > 0) {
        const part = new Uint8Array(4 * c.w * c.h);
        for (let y = 0; y < c.h; y++) part.set(px.rgba.subarray(4 * ((c.y + y) * px.width + c.x), 4 * ((c.y + y) * px.width + c.x + c.w)), 4 * y * c.w);
        const sub = new THREE.DataTexture(part, c.w, c.h, THREE.RGBAFormat, THREE.UnsignedByteType);
        sub.magFilter = THREE.NearestFilter; sub.minFilter = THREE.NearestFilter; sub.generateMipmaps = false; sub.needsUpdate = true;
        this.renderer.copyTextureToTexture(sub, had.tex, null, new THREE.Vector2(c.x, c.y));
        sub.dispose();
      }
      return;
    }
    this.freeTexture(had);
    const tex = new THREE.DataTexture(px.rgba, px.width, px.height, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;   // 行从上到下、不翻、不预乘、不解码（取样拿到存着的 sRGB 的数）
    this.textures.set(id, { tex, w: px.width, h: px.height, own: true });
  }
  /** 放掉手上的一张：自己上传的 = 删；上游交来的 = 只让 three 忘掉它背后指着谁（那一张归上游，引擎不删）。 */
  private freeTexture(t: { tex: any; own: boolean } | null | undefined): void {
    if (!t) return;
    if (t.own) t.tex.dispose(); else this.renderer.properties.remove(t.tex);
  }
  private dropTextures(): void { for (const t of this.textures.values()) this.freeTexture(t); this.textures.clear(); }
  /** 画一个槽的面之前：把这份几何的贴图换进面材质的 uniform（几份几何共用同一个材质，所以每次都换；不是带贴图口的材质 = 不管）。 */
  private bindMap(id: TextureId | null, material: any): void {
    const u = material?.uniforms;
    if (!u || u.uMap !== this.mapU) return;
    const t = id !== null ? this.textures.get(id) : null;
    this.mapU.value = t ? t.tex : this.noMap; this.mapSizeU.value.set(t ? t.w : 0, t ? t.h : 0);
    material.uniformsNeedUpdate = true;
  }
  /** 重拿一份的摆放：零个 = 放掉这一份；第一次出现 = 交 true（要拿几何）。槽节点跟着个数增减，矩阵照新的设。 */
  private takePlacements(pool: PoolId): boolean {
    const pl = this.source!.placements(pool);
    if (pl.count === 0) { this.dropPool(pool); return false; }
    let g = this.gpus.get(pool), fresh = false;
    if (!g) {
      const made: GpuPool = g = { faces: null, lines: null, face: EMPTY_I32, edge: EMPTY_I32, faceRev: null, edgeRev: null, points: null, point: EMPTY_I32, pointRev: null, sphere: null, mats: pl.matrices, ids: pl.ids, nodes: [], bytes: 0, heldGeo: null, heldPlace: null,
        map: null, bind: (_r, _s, _c, _g, material) => this.bindMap(made.map, material) };
      this.gpus.set(pool, g); fresh = true;
    }
    g.mats = pl.matrices; g.ids = pl.ids; g.heldPlace = placementsDigest(pl);
    while (g.nodes.length > pl.count) this.dropNode(g.nodes.pop()!);
    while (g.nodes.length < pl.count) { const n = this.makeSlotNodes(); n.plain.onBeforeRender = g.bind; g.nodes.push(n); }
    for (let i = 0; i < pl.count; i++) setMatrix(g.nodes[i].root, pl.matrices.subarray(12 * i, 12 * i + 12) as unknown as Xform12);
    return fresh;
  }
  private dropNode(n: SlotNodes): void {
    this.dropThickOwn(n); this.dropThickMark(n);
    for (const k of [...n.marked.keys()]) this.dropMarked(n.marked, k);
    for (const e of n.pts.values()) this.dropPtOwn(e);
    this.scene.remove(n.root);
  }
  private dropPool(pool: PoolId): void {
    const g = this.gpus.get(pool); if (!g) return;
    for (const n of g.nodes) this.dropNode(n);
    g.faces?.geo.dispose(); g.lines?.geo.dispose(); g.points?.geo.dispose();
    this.gpus.delete(pool);
  }
  /** 一份几何 → 显卡：双精度转单精度、面用缺省的白、线照现在的线稿设定出像素线或粗线；包围球这一下算好；传上去之后数组放掉。拿不到 = 这份不画（摆放留着）。 */
  private upload(pool: PoolId, thick: boolean): void {
    const g = this.gpus.get(pool)!;
    g.faces?.geo.dispose(); g.lines?.geo.dispose(); g.points?.geo.dispose();
    g.faces = null; g.lines = null; g.faceRev = null; g.edgeRev = null; g.sphere = null; g.bytes = 0; g.face = EMPTY_I32; g.edge = EMPTY_I32;
    g.points = null; g.point = EMPTY_I32; g.pointRev = null; g.map = null;
    for (const n of g.nodes) { for (const k of [...n.marked.keys()]) this.dropMarked(n.marked, k); this.dropThickOwn(n); n.markKey = "\u0000"; for (const e of n.pts.values()) { this.dropPtOwn(e); e.obj.geometry = this.emptyGeo; e.obj.visible = false; e.key = "\u0000"; } }
    const pg = this.source!.geometry(pool);
    g.heldGeo = geometryDigest(pg);   // 交给显卡之前（传上去之后数组放掉）
    if (!pg) return;
    g.sphere = sphereOf(pg);
    const bs = g.sphere ? new THREE.Sphere(new THREE.Vector3(g.sphere.c.x, g.sphere.c.y, g.sphere.c.z), g.sphere.r) : new THREE.Sphere();
    let bytes = 0;
    const keep = <A extends { array: ArrayLike<number> & { byteLength: number }; onUpload(cb: () => void): unknown }>(a: A): A => { bytes += a.array.byteLength; a.onUpload(releaseArray); return a; };
    if (pg.tris.count > 0) {
      const V = pg.tris.count, A = pg.tris.attributes, col = new Float32Array(3 * V).fill(FACE_WHITE);
      const geo = new THREE.BufferGeometry(), c = keep(new THREE.BufferAttribute(col, 3));
      geo.setAttribute("position", keep(new THREE.BufferAttribute(f32(A.position.array), 3)));
      geo.setAttribute("normal", keep(new THREE.BufferAttribute(f32(A.normal.array), 3)));
      geo.setAttribute("aColor", c); geo.setAttribute("aColorB", c);   // 没有材质：两侧一样的白（一份缓冲挂两个名字）
      // 倒角那几列（全量那条 shader 读；绘制工单第 49 刀）：只在画风开着倒角时算、传（没传 = 显卡给 0 = 不倒角）
      const bv = this.bevelBuilt ? bevelColumns(pg) : null;
      if (bv) for (const [k, to, norm] of BEVEL_GL) geo.setAttribute(to, keep(new THREE.BufferAttribute(bv[k], 3, norm)));
      // 贴图（绘制工单第 4 刀）：现在没有材质，名字是 color 的那一行画成面的颜色，别的行带着不画。有一个角没有位置（NaN）的三角形照没有贴图画。
      const row = pg.imageMapping?.find((r) => r.name === "color"), uvA = row ? A[row.uv] : undefined;
      if (row && row.texture !== undefined && uvA && uvA.size === 2 && uvA.array.length >= 2 * V) {
        const src = uvA.array, uv = new Float32Array(3 * V);
        for (let t = 0; t + 2 < V; t += 3) {
          let placed = 1;
          for (let k = 0; k < 6; k++) if (!Number.isFinite(src[2 * t + k])) { placed = 0; break; }
          if (placed) for (let i = t; i < t + 3; i++) { uv[3 * i] = src[2 * i]; uv[3 * i + 1] = src[2 * i + 1]; uv[3 * i + 2] = 1; }
        }
        geo.setAttribute("aUvBox", keep(new THREE.BufferAttribute(faceUvBoxes(uv), 4)));   // 选格的范围（face-base.ts）；先算，uv 传上去之后就放掉
        geo.setAttribute("aUv", keep(new THREE.BufferAttribute(uv, 3)));
        g.map = row.texture;
        if (!this.textures.has(row.texture)) this.fetchTexture(row.texture);
      }
      geo.setDrawRange(0, V); geo.boundingSphere = bs;   // three 排序时要包围球：给上，它就不去读（已经放掉的）数组
      g.faces = { geo, count: V }; g.face = pg.tris.face;
    }
    if (pg.lines.count > 0) {
      const n = pg.lines.count, A = pg.lines.attributes, a = A.a.array, b = A.b.array, w1 = A.w1.array, w2 = A.w2.array, fl = A.flag.array;
      let geo: any;
      if (thick) {
        const seg = new Float32Array(6 * n), col = new Float32Array(6 * n).fill(EDGE_LIN), flag = new Float32Array(n);
        for (let i = 0; i < n; i++) { for (let q = 0; q < 3; q++) { seg[6 * i + q] = a[3 * i + q]; seg[6 * i + 3 + q] = b[3 * i + q]; } flag[i] = gpuLineFlag(fl[i]); }
        const sb = keep(new THREE.InstancedInterleavedBuffer(seg, 6, 1)), cb = keep(new THREE.InstancedInterleavedBuffer(col, 6, 1));
        geo = new LineSegmentsGeometry();
        geo.setAttribute("instanceStart", new THREE.InterleavedBufferAttribute(sb, 3, 0)); geo.setAttribute("instanceEnd", new THREE.InterleavedBufferAttribute(sb, 3, 3));
        geo.setAttribute("instanceColorStart", new THREE.InterleavedBufferAttribute(cb, 3, 0)); geo.setAttribute("instanceColorEnd", new THREE.InterleavedBufferAttribute(cb, 3, 3));
        geo.setAttribute("instanceW1", keep(new THREE.InstancedBufferAttribute(f32(w1), 3))); geo.setAttribute("instanceW2", keep(new THREE.InstancedBufferAttribute(f32(w2), 3)));
        geo.setAttribute("instanceFlag", keep(new THREE.InstancedBufferAttribute(flag, 1)));
        geo.instanceCount = n;
      } else {
        const P = new Float32Array(6 * n), O = new Float32Array(6 * n), W1 = new Float32Array(6 * n), W2 = new Float32Array(6 * n), F = new Float32Array(2 * n), C = new Float32Array(6 * n).fill(EDGE_LIN);
        for (let i = 0; i < n; i++) {
          const o = 6 * i;
          for (let q = 0; q < 3; q++) {
            P[o + q] = a[3 * i + q]; P[o + 3 + q] = b[3 * i + q];   // 每段两个顶点
            O[o + q] = b[3 * i + q]; O[o + 3 + q] = a[3 * i + q];   // 每个顶点记另一头（轮廓判断用）
            W1[o + q] = W1[o + 3 + q] = w1[3 * i + q]; W2[o + q] = W2[o + 3 + q] = w2[3 * i + q];
          }
          F[2 * i] = F[2 * i + 1] = gpuLineFlag(fl[i]);
        }
        geo = new THREE.BufferGeometry();
        geo.setAttribute("position", keep(new THREE.BufferAttribute(P, 3))); geo.setAttribute("color", keep(new THREE.BufferAttribute(C, 3)));
        geo.setAttribute("aOther", keep(new THREE.BufferAttribute(O, 3))); geo.setAttribute("aW1", keep(new THREE.BufferAttribute(W1, 3)));
        geo.setAttribute("aW2", keep(new THREE.BufferAttribute(W2, 3))); geo.setAttribute("aFlag", keep(new THREE.BufferAttribute(F, 1)));
        geo.setDrawRange(0, 2 * n);
      }
      geo.boundingSphere = bs;
      g.lines = { geo, count: n, instanced: thick }; g.edge = pg.lines.edge;
    }
    if (pg.points && pg.points.count > 0) {   // 点（上岸表第 102 件）：位置双精度转单精度，传上去之后数组放掉；行号对照留着
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", keep(new THREE.BufferAttribute(f32(pg.points.attributes.position.array), 3)));
      geo.setDrawRange(0, pg.points.count); geo.boundingSphere = bs;
      g.points = { geo, count: pg.points.count }; g.point = pg.points.point;
    }
    g.bytes = bytes;
  }
  /** 场景的包围球：每份几何自己的球按每个摆放的矩阵挪过去（半径乘最大的轴长），再合成一个。内容没变 = 用上次的。 */
  private sceneSphere(): { c: Vec3; r: number } | null {
    if (this.sphereGen === this.contentGen) return this.sphereCache;
    const S: { c: Vec3; r: number }[] = [];
    for (const g of this.gpus.values()) {
      if (!g.sphere) continue;
      const { c, r } = g.sphere, M = g.mats;
      for (let o = 0; o + 12 <= M.length; o += 12) {
        const k = Math.max(Math.hypot(M[o], M[o + 4], M[o + 8]), Math.hypot(M[o + 1], M[o + 5], M[o + 9]), Math.hypot(M[o + 2], M[o + 6], M[o + 10]));
        S.push({ c: { x: M[o] * c.x + M[o + 1] * c.y + M[o + 2] * c.z + M[o + 3], y: M[o + 4] * c.x + M[o + 5] * c.y + M[o + 6] * c.z + M[o + 7], z: M[o + 8] * c.x + M[o + 9] * c.y + M[o + 10] * c.z + M[o + 11] }, r: r * k });
      }
    }
    let out: { c: Vec3; r: number } | null = null;
    if (S.length) {
      const lo = { x: Infinity, y: Infinity, z: Infinity }, hi = { x: -Infinity, y: -Infinity, z: -Infinity };
      for (const s of S) { lo.x = Math.min(lo.x, s.c.x - s.r); lo.y = Math.min(lo.y, s.c.y - s.r); lo.z = Math.min(lo.z, s.c.z - s.r); hi.x = Math.max(hi.x, s.c.x + s.r); hi.y = Math.max(hi.y, s.c.y + s.r); hi.z = Math.max(hi.z, s.c.z + s.r); }
      const c = { x: (lo.x + hi.x) / 2, y: (lo.y + hi.y) / 2, z: (lo.z + hi.z) / 2 };
      let r = 0; for (const s of S) r = Math.max(r, Math.hypot(s.c.x - c.x, s.c.y - c.y, s.c.z - c.z) + s.r);
      out = { c, r };
    }
    this.sphereCache = out; this.sphereGen = this.contentGen;
    return out;
  }
  /** 给每个槽节点穿衣服：按画风 / 线稿设定 / 是不是正在编辑的那一层挑材质和几何。editKey = null = 没有在编辑的（都当共面时赢的那一层）。
   *  线有两种、两个主人、互不借用（user 12-14）：画风的线 = 画风说画（material.edges = all）就画，用画风的材质（Tron 的发光线）；
   *  编辑线 = 编辑叠加层开着时正在编辑的那一层的边，用标准的线材质（不借画风的），像素画风里走 1 像素线那条路（= 像素化）；那一层两样都要画时画编辑线。 */
  private dress(editKey: string | null, editOverlay: boolean): void {
    // 画风的线色（线稿那一格，2026-12-15）：模型的线顶点里写的是 EDGE_LIN（#2a2a2a 的线性），材质颜色 = 线色 ÷ #2a2a2a（没写 = 1，和以前一样）
    const lc = hexToLinear(this.frameRecipe.material.lineColor), l0 = hexToLinear(PALETTE.edge), k = [0, 1, 2].map((i) => lc[i]! / l0[i]!);   // 同一个函数算两边：默认正好 1
    this.edgeMat.color.setRGB(k[0], k[1], k[2]); this.pixelMat.color.setRGB(k[0], k[1], k[2]);
    for (const [pool, g] of this.gpus) g.nodes.forEach((n, i) => {
      n.root.visible = true;
      const key = `${pool}#${g.ids[i]}`;
      const isFront = !editKey || key === editKey;   // 深度优先级档：共面时赢的那一层 = 正在编辑的那一层（面 DEPTH.face，别的 DEPTH.faceOther）
      const editLines = editOverlay && key === editKey;   // 这一份画编辑线
      const paper = this.frameRecipe.material.shade === "flat" ? this.paper : null;   // 平涂（剪纸）：纸的那组材质，深度偏移档照旧
      const tron = this.frameRecipe.material.shade === "rim" ? this.tron : null;      // 轮廓光的面（Tron）：深色面；选中面被拉向选中的边的颜色
      const glow = this.frameRecipe.material.glow ? this.tron : null;                   // 发光的线（Tron）：和面分开（画风工单第 2 刀）
      const pbr = this.frameRecipe.material.shade === "pbr" ? this.pbr : null;          // 铸铜：有光照的表面，不借模型颜色
      n.plain.material = paper ? paper.face("double", isFront, false) : tron ? tron.face("double", isFront, false) : pbr ? pbr.face("double", isFront, false, false, this.frameRecipe.material.surface) : (isFront ? this.faceMat : this.faceMatOther);
      const F = g.faces, showPlain = !!F && F.count > 0;
      n.plain.geometry = showPlain ? F!.geo : this.emptyGeo; n.plain.visible = showPlain;
      n.plainSrc = n.plain.geometry; n.plainMat = n.plain.material; n.markKey = "\u0000";   // 标记下一帧按新的源几何重分段
      // 边：画不画线（ai-docs/20261029-edge-display-scenarios.md）：画风的线归画风（all / none）；编辑线 = 编辑叠加层开着时正在编辑的那一层，任何画风都画
      const edgesMode = this.frameRecipe.material.edges, Lg = g.lines, hasL = !!Lg && Lg.count > 0, showL = hasL && (edgesMode === "all" || editLines);
      const thickLines = !!Lg && Lg.instanced;
      if (thickLines) { n.thick.geometry = Lg!.geo; n.thick.visible = showL; n.pixel.visible = false; }
      else { n.pixel.geometry = hasL ? Lg!.geo : this.emptyGeo; n.pixel.visible = showL; n.thick.visible = false; }
      const lookGlow = editLines ? null : glow;   // 编辑线不借画风的发光线
      n.thick.material = editLines ? this.editThickMat : lookGlow ? lookGlow.lineThick : this.edgeMat; n.pixel.material = editLines ? this.editPixelMat : lookGlow ? lookGlow.linePixel : this.pixelMat;
      n.thickMat = n.thick.material; n.pixelMat = n.pixel.material;
      // 被挡住的边（FrameInput.hiddenEdges）：同一份线几何再画一遍、深度大于才画；显不显示在 syncMarks 里照那一格定，这里只备好几何 / 材质
      n.xthick.material = lookGlow ? lookGlow.hiddenThick : this.hiddenThickMat; n.xpixel.material = lookGlow ? lookGlow.hiddenPixel : this.hiddenPixelMat; n.xpixelMat = n.xpixel.material;
      n.xthick.geometry = n.thick.geometry; n.xpixel.geometry = n.pixel.geometry;
      n.linesVisible = showL; n.thickLines = thickLines; n.xthick.visible = false; n.xpixel.visible = false; n.pixelSrc = n.pixel.geometry;
      if (n.thickOwn) this.dropThickOwn(n);
    });
  }
  // ---- 标记（契约 v2 第 ② 批，刀 b；user 10-29「我想的是画原色但是踢掉选中的，然后画选中的」「index赞！」）----
  // 大刀第三十三刀：标记指的是「哪一份几何的第几个摆放上哪几张面 / 哪几条边」（行号）；行号经 face / edge 对照换成三角形 / 线段（反过来的表有人指到那一份时才建）。
  // 之后照旧：有标记的网格换成「共享源几何的属性 + 自己的索引」，普通的在前、每个材质槽的标记段接在后面 = 不重叠、不画两遍。指着不在的行、不在的摆放 = 当没有。
  /** 选中的面 → 它的边（画风的 marks.faces = edges；画风工单第 3 刀之后，2026-12-10）：faceSelected / faceActive 的标记换成同一份摆放上 edgeSelected / edgeActive 的标记，
   *  行 = 这几张面围着的边（几何交的 faceEdges）；Active 那张面的边只算 Active。几何说不出面由哪几条边围成（没给 faceEdges）= 这一条照原样涂面。别的标记原样。 */
  private facesAsEdgesMemo: { readonly raw: readonly Mark[]; readonly gen: number; readonly out: readonly Mark[] } | null = null;
  /** facesAsEdges，照「交进来的那一份标记是不是同一份、几何变没变」记一次（2026-12-15）：选区没动的帧不重算每张面的边。 */
  private facesAsEdgesOnce(raw: readonly Mark[]): readonly Mark[] {
    if (!raw.length) return raw;
    const m = this.facesAsEdgesMemo;
    if (m && m.raw === raw && m.gen === this.contentGen) return m.out;
    const out = this.facesAsEdges(raw);
    this.facesAsEdgesMemo = { raw, gen: this.contentGen, out };
    return out;
  }
  private facesAsEdges(marks: readonly Mark[]): readonly Mark[] {
    const out: Mark[] = [];
    const act = new Map<string, Set<number>>();
    const edgesOf = (m: Mark): Set<number> | null => {
      const fe = this.source?.geometry(m.pool)?.faceEdges;
      if (!fe) return null;
      const set = new Set<number>(), nF = fe.start.length - 1;
      const add = (f: number): void => { if (f >= 0 && f < nF) for (let k = fe.start[f]; k < fe.start[f + 1]; k++) if (fe.edge[k] >= 0) set.add(fe.edge[k]); };
      if (m.rows) for (const f of Array.from(m.rows)) add(f); else for (let f = 0; f < nF; f++) add(f);
      return set;
    };
    for (const m of marks) if (m.domain === "face" && m.material === "faceActive") {
      const es = edgesOf(m);
      if (!es) { out.push(m); continue; }
      act.set(`${m.pool}#${m.id}`, es);
      out.push({ pool: m.pool, id: m.id, domain: "edge", rows: Int32Array.from(es), material: "edgeActive" });
    }
    for (const m of marks) {
      if (m.domain === "face" && m.material === "faceActive") continue;
      if (m.domain !== "face" || m.material !== "faceSelected") { out.push(m); continue; }
      const es = edgesOf(m);
      if (!es) { out.push(m); continue; }
      const a = act.get(`${m.pool}#${m.id}`);
      const rows = [...es].filter((e) => !a?.has(e));
      if (rows.length) out.push({ pool: m.pool, id: m.id, domain: "edge", rows: Int32Array.from(rows), material: "edgeSelected" });
    }
    return out;
  }
  /** hidden = 被挡住的边画不画（FrameInput.hiddenEdges；一帧一个值，每一份摆放都一样）。 */
  private syncMarks(marks: readonly Mark[], hidden: boolean): void {
    const byNode = new Map<string, Mark[]>();
    for (const m of marks) { if (m.domain === "point") continue; const k = `${m.pool}#${m.id}`; let l = byNode.get(k); if (!l) { l = []; byNode.set(k, l); } l.push(m); }   // 点的标记归 syncPoints
    for (const [pool, g] of this.gpus) g.nodes.forEach((n, i) => {
      const ms = byNode.get(`${pool}#${g.ids[i]}`) ?? [];
      const key = (hidden ? "H" : "") + (ms.length ? ms.map((m) => `${m.domain}:${m.material}:${m.rows ? Array.from(m.rows).join(",") : "*"}`).sort().join("|") : "");
      if (n.markKey === key) return;
      n.markKey = key;
      const fdim = ms.some((m) => m.domain === "face" && m.material === "faceDim" && !m.rows);   // 变淡 = 整个摆放（不给 rows）
      this.applyMarks(n.plain, n.plainSrc, n.plainMat, fdim, this.faceSegs(g, ms), n.marked);
      // 线：淡出 = 底材质整块换（edgeDim）；选中 / 悬停 / 检查 = 按段换材质；被挡住的边（hidden）= 同一份几何再画一遍、深度大于才画
      const em = ms.filter((m) => m.domain === "edge");
      const dim = em.some((m) => m.material === "edgeDim" && !m.rows);
      const sel = this.edgeSel(g, em);
      let up: PoolGeometry["lines"]["attributes"] | null | undefined;
      const lines = (): PoolGeometry["lines"]["attributes"] | null => {   // 标记的边要拷一份粗线：顶点数组已经放掉了，向上游再要这一份（只在标记变了时）；对不上 = 当没有
        if (up !== undefined) return up;
        const A = this.source?.geometry(pool)?.lines;
        return (up = A && A.count === (g.lines?.count ?? -1) ? A.attributes : null);
      };
      const baseThick = dim ? this.lineSlotMaterial(n.thickMat, "edgeDim") : n.thickMat, basePixel = dim ? this.lineSlotMaterial(n.pixelMat, "edgeDim") : n.pixelMat;
      if (n.thickLines) {
        n.thick.material = baseThick;
        n.xthick.visible = hidden && n.linesVisible; n.xpixel.visible = false;
        this.syncThickMarks(n, g, sel, hidden, lines);
      } else {
        this.applyPixelLineMarks(n, basePixel, sel, hidden, lines);
      }
    });
  }
  /** 面的标记 → 顶点段（每个三角形 3 个顶点）。rows 不给 = 整个摆放。 */
  private faceSegs(g: GpuPool, ms: readonly Mark[]): Seg[] {
    const out: Seg[] = [], V = g.faces?.count ?? 0;
    if (!V) return out;
    for (const m of ms) {
      if (m.domain !== "face" || !Renderer3.MARK_SLOTS.includes(m.material as FaceSlot)) continue;
      const material = m.material as FaceSlot;
      if (!m.rows) { out.push({ start: 0, count: V, material }); continue; }
      const rev = (g.faceRev ??= revOf(g.face));
      for (const r of Array.from(m.rows)) { if (!(r >= 0 && r + 1 < rev.off.length)) continue; for (let k = rev.off[r]; k < rev.off[r + 1]; k++) out.push({ start: 3 * rev.at[k], count: 3, material }); }
    }
    return out;
  }
  /** 边的标记 → 线段号。rows 不给 = 整个摆放。 */
  private edgeSel(g: GpuPool, ms: readonly Mark[]): EdgeSel[] {
    const out: EdgeSel[] = [], n = g.lines?.count ?? 0;
    if (!n) return out;
    for (const m of ms) {
      if (!Renderer3.EDGE_SLOTS.includes(m.material as LineSlot)) continue;
      const material = m.material as LineSlot;
      if (!m.rows) { for (let s = 0; s < n; s++) out.push({ s, material }); continue; }
      const rev = (g.edgeRev ??= revOf(g.edge));
      for (const r of Array.from(m.rows)) { if (!(r >= 0 && r + 1 < rev.off.length)) continue; for (let k = rev.off[r]; k < rev.off[r + 1]; k++) out.push({ s: rev.at[k], material }); }
    }
    return out;
  }
  private static readonly EDGE_SLOTS: readonly LineSlot[] = ["edgeSelected", "edgeActive", "edgeHot", "edgeWarn"];
  /** 画风专属东西的常驻表（residency.ts）：每帧画风递交「要哪几样」，表去对账（要的亮、不要的藏、久没要的放显存）。 */
  private readonly residency = new Residency();
  private wanted: Set<ResidentId> = new Set();
  /** 标记色：选中的那一套 = 画风的颜色轴写明的（LookMarks），视图「选中色」整组换（撞色的将删 / 检查跟着它让开），颜色轴标了 keep 的不换；将删 / 检查 = 选中那一套里的警示；淡出 = 全局色板。
   *  （2026-12-02 起不再从强调色推；user「选中颜色应该是画风配置的不是推断的」。换画风 / 换「选中色」= 重穿衣服，标记材质按这一帧重写颜色。） */
  private markHex(slot: FaceSlot | LineSlot | "pointSelected" | "pointActive"): number {
    if (slot === "faceDim") return PALETTE.faceDim;
    const p = this.frameRecipe, a = p.ownMarks ? null : this.accent;
    if (slot === "edgeHot") return a?.scrub ?? p.colors.warn;
    if (slot === "edgeWarn") return a?.warn ?? a?.scrub ?? p.colors.warn;
    const m = a ? a.marks : p.marks;
    return slot in m ? m[slot as keyof MarkColors] : m.edgeSelected;
  }
  /** 这一帧选中的那一套，交给叠加层 / 画风（OverlayCtx.marks）。 */
  private frameMarks(): MarkColors {
    const k = ["faceSelected", "faceActive", "faceHover", "edgeSelected", "edgeActive", "pointSelected", "pointActive"] as const;
    return Object.fromEntries(k.map((s) => [s, this.markHex(s)])) as unknown as MarkColors;
  }
  private lineMarkMats = new Map<string, any>();
  /**
   * 「这是墨线」的记号（v0.17.51）：画风小图那一遍里，1 像素模型边（普通 / 淡出 / 选中悬停那几份）的透明通道写 0——描边那遍靠它认出墨线，清碎屑时不把对角走的墨线当孤点抹掉
   * （screen-pixel.ts OUTLINE_FS）。不透明 + 普通混合时 three 会把透明通道强制写成 1（OPAQUE），所以这一遍切成「不混合 + 不透明度 0」，画完切回：画到画布的东西一个字节不变。
   */
  private inkMark(on: boolean): void {
    const b = on ? THREE.NoBlending : THREE.NormalBlending, o = on ? 0 : 1;
    const set = (m: any): void => { if (m.blending !== b || m.opacity !== o) { m.blending = b; m.opacity = o; m.needsUpdate = true; } };
    set(this.pixelMat); set(this.pixelDimMat); set(this.editPixelMat);
    for (const m of this.lineMarkMats.values()) if (!m.transparent) set(m);
  }
  /** 原生线的标记材质：可见那份（换成标记色）/ 隐线那份（深度大于才画、半透明）。 */
  private lineMarkMaterial(slot: LineSlot, hidden: boolean): any {
    const key = `${slot}|${hidden ? 1 : 0}`;
    let m = this.lineMarkMats.get(key);
    if (!m) {
      m = hidden ? contourLineMaterial({ transparent: true, opacity: HIDDEN_OPACITY, depthWrite: false, depthFunc: THREE.GreaterDepth }) : contourLineMaterial();
      this.lineMarkMats.set(key, m);
    }
    // 只在风格那条路用（小图按 sRGB 原值存）：颜色按 sRGB 原值写；每次都按这一帧的画风重写（换画风会重跑标记）
    const hex = this.markHex(slot); m.color.setRGB(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, THREE.LinearSRGBColorSpace);
    return m;
  }
  /** 原生（1 像素）线：索引把顶点分成「普通的 / 每个标记槽一段」（同面的踢掉再画）；底线不画的风格（剪纸 / 写实…）只画标记那几段。隐线那份同一套分段。 */
  private applyPixelLineMarks(n: SlotNodes, base: any, sel: readonly EdgeSel[], hidden: boolean, lines: () => PoolGeometry["lines"]["attributes"] | null): void {
    const src = n.pixelSrc;
    const count: number = !src || src === this.emptyGeo ? 0 : Number.isFinite(src.drawRange.count) ? src.drawRange.count : src.attributes.position.count;
    if (!sel.length || !count) {
      n.thickMark.visible = false; n.thickMarkHidden.visible = false;
      n.pixel.geometry = src; n.pixel.material = base; n.pixel.visible = n.linesVisible && count > 0;
      n.xpixel.geometry = src; n.xpixel.material = n.xpixelMat; n.xpixel.visible = hidden && n.linesVisible;
      this.dropMarked(n.marked, "lines");
      return;
    }
    let e = n.marked.get("lines");
    if (e && (e.src !== src || e.index.count !== count)) { this.dropMarked(n.marked, "lines"); e = undefined; }
    if (!e) {
      const geo = new THREE.BufferGeometry();
      for (const name of Object.keys(src.attributes)) geo.setAttribute(name, src.attributes[name]);
      const index = new THREE.BufferAttribute(new Uint32Array(count), 1); index.setUsage(THREE.DynamicDrawUsage);
      geo.setIndex(index); geo.boundingSphere = src.boundingSphere; e = { geo, src, index }; n.marked.set("lines", e);
    }
    const slots = Renderer3.EDGE_SLOTS, taken = new Uint8Array(count);
    for (const m of sel) { const si = slots.indexOf(m.material) + 1, v = 2 * m.s; if (v + 1 < count) { taken[v] = si; taken[v + 1] = si; } }
    // 不走小图（白模 / 线稿粗细 1）：标记的边照旧画成粗线（v0.9.2「边默认原生细线，选中 / 悬停仍粗线」——看得清），拷一份进 thickMark；原生线里只剩普通的
    const thickSel = !this.lastPlan?.order.includes("upscale");
    if (thickSel) {
      const A = lines(), S: number[] = [], C: number[] = [];
      if (A) { const a = A.a.array, b = A.b.array; for (const m of sel) { const c = this.tmpColor.setHex(this.markHex(m.material)), s = m.s; for (let q = 0; q < 3; q++) S.push(a[3 * s + q]); for (let q = 0; q < 3; q++) S.push(b[3 * s + q]); C.push(c.r, c.g, c.b, c.r, c.g, c.b); } }
      this.setMarkCopy(n, S, C, null, hidden);
    } else { n.thickMark.visible = false; n.thickMarkHidden.visible = false; }
    const idx = e.index.array as Uint32Array, mats: any[] = [], hmats: any[] = [];
    let w = 0;
    e.geo.clearGroups();
    if (n.linesVisible) { for (let i = 0; i < count; i++) if (taken[i] === 0) idx[w++] = i; e.geo.addGroup(0, w, 0); mats.push(base); hmats.push(n.xpixelMat); }
    if (!thickSel) slots.forEach((sl, k) => {
      const s0 = w;
      for (let i = 0; i < count; i++) if (taken[i] === k + 1) idx[w++] = i;
      if (w > s0) { e!.geo.addGroup(s0, w - s0, mats.length); mats.push(this.lineMarkMaterial(sl, false)); hmats.push(this.lineMarkMaterial(sl, true)); }
    });
    e.index.needsUpdate = true; e.geo.setDrawRange(0, w);
    n.pixel.geometry = e.geo; n.pixel.material = mats; n.pixel.visible = mats.length > 0;
    n.xpixel.geometry = e.geo; n.xpixel.material = hmats; n.xpixel.visible = hidden && hmats.length > 0;
  }
  /** 粗线（实例化）：被标记的那几条拷一份（位置 / 两侧面 / 轮廓旗照抄，颜色换成标记色），用边线材质画；底线换成「旗」自己拷的那份、被标记的旗写 -1（着色器收成零宽）
   *  = 每条线只画一遍（2026-10-29 Opus；Fable 元规则「一遍」：以前底线照画、拷贝靠画序盖上去）。X 光再配一份「深度大于才画」的，隐线那份底线同样踢掉被标记的。
   *  第三十三刀：顶点数组传上显卡就放了，拷的那几条和旗从上游再要一遍（lines()；对不上 = 当没有）。 */
  private syncThickMarks(n: SlotNodes, g: GpuPool, sel: readonly EdgeSel[], hidden: boolean, lines: () => PoolGeometry["lines"]["attributes"] | null): void {
    const gl = g.lines, A = sel.length && gl && gl.instanced ? lines() : null;
    if (!A || !gl) {
      n.thickMark.visible = false; n.thickMarkHidden.visible = false;
      if (n.thickOwn) { if (gl) { n.thick.geometry = gl.geo; n.xthick.geometry = gl.geo; } this.dropThickOwn(n); }
      return;
    }
    const a = A.a.array, b = A.b.array, w1 = A.w1.array, w2 = A.w2.array, flag = A.flag.array;
    const S: number[] = [], C: number[] = [], W1: number[] = [], W2: number[] = [], F: number[] = [];
    for (const m of sel) {
      const c = this.tmpColor.setHex(this.markHex(m.material)), s = m.s;
      for (let q = 0; q < 3; q++) S.push(a[3 * s + q]); for (let q = 0; q < 3; q++) S.push(b[3 * s + q]);
      C.push(c.r, c.g, c.b, c.r, c.g, c.b);
      for (let q = 0; q < 3; q++) { W1.push(w1[3 * s + q]); W2.push(w2[3 * s + q]); }
      F.push(gpuLineFlag(flag[s]));
    }
    this.setMarkCopy(n, S, C, { W1, W2, F }, hidden);
    // 底线：被标记的那几条踢掉
    let own = n.thickOwn;
    if (own && (own.src !== gl.geo || own.flag.count < gl.count)) { this.dropThickOwn(n); own = null; }
    if (!own) {
      const geo = new LineSegmentsGeometry();
      for (const name of ["instanceStart", "instanceEnd", "instanceColorStart", "instanceColorEnd", "instanceW1", "instanceW2"]) geo.setAttribute(name, gl.geo.attributes[name]);
      const fa = new THREE.InstancedBufferAttribute(new Float32Array(gl.count), 1); fa.setUsage(THREE.DynamicDrawUsage); geo.setAttribute("instanceFlag", fa);
      geo.boundingSphere = gl.geo.boundingSphere;
      own = { geo, flag: fa, src: gl.geo }; n.thickOwn = own;
    }
    const f = own.flag.array as Float32Array;
    for (let i = 0; i < gl.count; i++) f[i] = flag[i];
    for (const m of sel) f[m.s] = -1;
    own.flag.needsUpdate = true; own.geo.instanceCount = gl.count;
    n.thick.geometry = own.geo; n.xthick.geometry = own.geo;
  }
  /** 放掉槽自己那份粗线底线（共享的属性先摘下来，不跟着释放；只放掉自己的旗和底板四边形）。 */
  private dropThickOwn(n: SlotNodes): void {
    const own = n.thickOwn; if (!own) return;
    for (const name of ["instanceStart", "instanceEnd", "instanceColorStart", "instanceColorEnd", "instanceW1", "instanceW2"]) own.geo.deleteAttribute(name);
    own.geo.dispose(); n.thickOwn = null;
  }
  /** 槽的节点扔掉时：标记粗线那份自己的几何（thickMark / thickMarkHidden 共用，每个槽建时自己 new 一份）也还掉——以前漏了，每换一次文件漏一份（1-4d「连开十份文件」量出来的，2026-11-11 Opus）。 */
  private dropThickMark(n: SlotNodes): void { const g = n.thickMark.geometry; if (g !== this.emptyLineGeo) g.dispose(); }
  /** 被标记的边的粗线拷贝（边线材质、颜色 = 标记色）；轮廓旗没有（原生线来的）= 按内边画。 */
  private setMarkCopy(n: SlotNodes, S: number[], C: number[], prof: { W1: number[]; W2: number[]; F: number[] } | null, hidden: boolean): void {
    if (!S.length) { n.thickMark.visible = false; n.thickMarkHidden.visible = false; return; }
    const geo = new LineSegmentsGeometry(), m = S.length / 6;
    geo.setPositions(S); geo.setColors(C);
    const arr = (a: number[] | undefined, n: number): Float32Array => (a ? new Float32Array(a) : new Float32Array(n));
    geo.setAttribute("instanceW1", new THREE.InstancedBufferAttribute(arr(prof?.W1, m * 3), 3)); geo.setAttribute("instanceW2", new THREE.InstancedBufferAttribute(arr(prof?.W2, m * 3), 3)); geo.setAttribute("instanceFlag", new THREE.InstancedBufferAttribute(arr(prof?.F, m), 1));
    const old = n.thickMark.geometry; n.thickMark.geometry = geo; n.thickMarkHidden.geometry = geo; if (old !== this.emptyLineGeo) old.dispose();
    n.thickMark.visible = true; n.thickMarkHidden.visible = hidden;
  }
  /** 线的材质槽（刀 c：只有 edgeDim）：白模的边 → 淡出那份；别的风格（Tron）的线材质自己不认淡出 = 照旧。 */
  private lineSlotMaterial(base: any, slot: LineSlot): any {
    if (slot === "edgeDim") { if (base === this.edgeMat) return this.edgeDimMat; if (base === this.pixelMat) return this.pixelDimMat; }
    return base;
  }
  private static readonly MARK_SLOTS: readonly FaceSlot[] = ["faceSelected", "faceActive", "faceHover"];   // 分段的槽；faceDim 是整块的（底材质换掉）
  private applyMarks(mesh: any, src: any, mat: any, dim: boolean, mine: readonly Seg[], cache: Map<string, MarkedGeo>): void {
    const count: number = !src || src === this.emptyGeo ? 0 : Number.isFinite(src.drawRange.count) ? src.drawRange.count : src.attributes.position.count;
    // 整块的标记（淡出 faceDim）= 底材质换掉，不分段；分段只管选中 / 悬停
    if (dim) mat = this.markMaterial(mat, "faceDim");
    if (!mine.length || !count) { mesh.geometry = src ?? this.emptyGeo; mesh.material = mat; this.dropMarked(cache, "faces"); return; }
    let e = cache.get("faces");
    if (e && (e.src !== src || e.index.count !== count)) { this.dropMarked(cache, "faces"); e = undefined; }
    if (!e) {
      const geo = new THREE.BufferGeometry();
      for (const name of Object.keys(src.attributes)) geo.setAttribute(name, src.attributes[name]);   // 属性共享，不拷
      const index = new THREE.BufferAttribute(new Uint32Array(count), 1); index.setUsage(THREE.DynamicDrawUsage);
      geo.setIndex(index); geo.boundingSphere = src.boundingSphere;
      e = { geo, src, index }; cache.set("faces", e);
    }
    const slots = Renderer3.MARK_SLOTS, taken = new Uint8Array(count);   // 0 = 普通；k + 1 = 第 k 个材质槽
    for (const m of mine) { const si = slots.indexOf(m.material as FaceSlot) + 1; if (!si) continue; const end = Math.min(m.start + m.count, count); for (let i = Math.max(m.start, 0); i < end; i++) taken[i] = si; }
    const idx = e.index.array as Uint32Array;
    let w = 0;
    for (let i = 0; i < count; i++) if (taken[i] === 0) idx[w++] = i;
    e.geo.clearGroups(); e.geo.addGroup(0, w, 0);
    const mats: any[] = [mat];
    slots.forEach((sl, k) => {
      const s0 = w;
      for (let i = 0; i < count; i++) if (taken[i] === k + 1) idx[w++] = i;
      if (w > s0) { e!.geo.addGroup(s0, w - s0, mats.length); mats.push(this.markMaterial(mat, sl as FaceSlot)); }
    });
    e.index.needsUpdate = true;
    e.geo.setDrawRange(0, w);
    mesh.geometry = e.geo; mesh.material = mats;
  }
  // ---- 点（上岸表第 102 件；user 11-28 夜「补成和面、边同一条路 同意，做」「然后是可以配置的画风，以后我会说规则，你让渲染可以配置就行」）----
  // 点的标记指「哪一份几何的哪一个摆放上的全部点 / 哪几个点」；每个摆放每种槽一个 Points，挂在摆放的 root 下（位置的换算 = 摆放的矩阵，在这里）。
  // 点长什么样全部从画风来（FrameInput.pointLook）：这里不写任何数；画风没给 = 不画。
  private static readonly POINT_SLOTS: readonly PointSlot[] = ["point", "pointSelected", "pointActive"];
  /** 这一帧有点画在哪几层（后处理之后 / 原分辨率那遍有人才画）。 */
  private ptPasses = new Set<"main" | "late" | "native">();
  /** 点的材质：画法一样的共用一份（大小每帧按量尺设）。 */
  private ptMats = new Map<string, any>();
  private syncPoints(marks: readonly Mark[], editing: { readonly pool: PoolId; readonly id: number } | null, looks: Readonly<Record<PointSlot, PointLook>> | null, mainScale: number): void {
    this.ptPasses.clear();
    const byNode = new Map<string, { material: PointSlot; rows?: ArrayLike<number> }[]>();
    const add = (pool: PoolId, id: number, m: { material: PointSlot; rows?: ArrayLike<number> }): void => { const k = `${pool}#${id}`; let l = byNode.get(k); if (!l) { l = []; byNode.set(k, l); } l.push(m); };
    if (looks) {
      if (editing) add(editing.pool, editing.id, { material: "point" });   // 正在编辑的那一层的全部点（第 110 件：不是标记）
      for (const m of marks) if (m.domain === "point" && (m.material === "pointSelected" || m.material === "pointActive")) add(m.pool, m.id, { material: m.material, rows: m.rows });   // 标记里的点只认选中的、Active Selection 那一个（UX 表第 39 件）
    }
    const mats = new Map<PointSlot, { mat: any; layer: number; order: number }>();
    if (looks && byNode.size) for (const sl of Renderer3.POINT_SLOTS) {
      const L = looks[sl], pass = L.resolution === "native" ? "native" : L.stage === 1 ? "late" : "main";
      const mk = `${L.sizePx}|${L.shape}|${L.pull}|${L.color}|${L.depth}|${L.alpha ?? 1}|${pass}`;
      let mat = this.ptMats.get(mk); if (!mat) { mat = pointMaterial(L); this.ptMats.set(mk, mat); }
      mat.uniforms.uSize.value = Math.max(1, L.sizePx * this.dpr / (pass === "native" ? 1 : mainScale));   // 主分辨率的点在小图里按小图像素（和叠加层的点一样）
      mats.set(sl, { mat, layer: pass === "native" ? NATIVE_LAYER : pass === "late" ? LATE_LAYER : AUX_LAYER, order: L.layer ?? 0 });
    }
    for (const [pool, g] of this.gpus) g.nodes.forEach((n, i) => {
      const ms = byNode.get(`${pool}#${g.ids[i]}`);
      for (const sl of Renderer3.POINT_SLOTS) {
        const mine = ms?.filter((m) => m.material === sl) ?? [], P = g.points, look = mats.get(sl);
        let e = n.pts.get(sl);
        if (!mine.length || !P || !look) { if (e) { e.obj.visible = false; } continue; }
        if (!e) {
          const obj = new THREE.Points(this.emptyGeo, look.mat); obj.frustumCulled = false; obj.visible = false;
          n.root.add(obj); e = { obj, own: null, key: "\u0000" }; n.pts.set(sl, e);
        }
        const all = mine.some((m) => !m.rows), key = all ? "*" : [...new Set(mine.flatMap((m) => Array.from(m.rows!)))].sort((a, b) => a - b).join(",");
        if (e.key !== key) {
          e.key = key;
          if (all) { this.dropPtOwn(e); e.obj.geometry = P.geo; }
          else {
            const rev = (g.pointRev ??= revOf(g.point));   // 同一个行号可以有好几格（修改器镜出来的那一个和存着的是同一行；修改器工单第 2 刀）
            const idx: number[] = []; for (const t of key.split(",")) { const r = Number(t); if (r >= 0 && r + 1 < rev.off.length) for (let q = rev.off[r]; q < rev.off[r + 1]; q++) idx.push(rev.at[q]); }   // 指着不在的行 = 当没有
            this.dropPtOwn(e);
            const geo = new THREE.BufferGeometry(); geo.setAttribute("position", P.geo.attributes.position);   // 属性共享，不拷
            const index = new THREE.BufferAttribute(new Uint32Array(idx), 1); geo.setIndex(index); geo.boundingSphere = P.geo.boundingSphere;
            e.own = { geo, src: P.geo, index }; e.obj.geometry = geo;
          }
        }
        e.obj.material = look.mat; e.obj.renderOrder = look.order; e.obj.layers.set(look.layer);
        e.obj.visible = true; this.ptPasses.add(look.layer === NATIVE_LAYER ? "native" : look.layer === LATE_LAYER ? "late" : "main");
      }
    });
  }
  // ---- 软边淡线（上岸表第 110 件；user 11-29「淡线归画风」「画风能识别在编辑的那一层（不包括它的孩子）」）----
  // 正在编辑的那一层（一个摆放，不含孩子）的软边另外画一份 1 像素线，挂在那个摆放的 root 下；样子问画风（FrameInput.softEdgeLook），这里不写颜色。
  // 线的材质和画池的 1 像素线同一个（contourLineMaterial：往镜头挪一点赢过贴着的面）；旗减掉 10 = 不再当软边收掉，每条都画；被挡住的照深度不画。
  // 顶点数组传上显卡就放了：软边那几条从上游再要一遍（和标记的粗线拷贝同一个办法），只在换了一层或者那份几何重拿时重建。
  private soft: { obj: any; src: any; key: string } | null = null;
  private softMat: any = null;
  private syncSoftEdges(editing: { readonly pool: PoolId; readonly id: number } | null, look: SoftEdgeLook | null, styled: boolean): void {
    const g = editing && look ? this.gpus.get(editing.pool) : undefined, i = g && editing ? Array.prototype.indexOf.call(g.ids, editing.id) : -1;
    const n = g && i >= 0 ? g.nodes[i] : undefined, L = g?.lines;
    if (!editing || !look || !g || !n || !L) { if (this.soft) this.soft.obj.visible = false; return; }
    const key = `${editing.pool}#${editing.id}`;
    if (!this.soft || this.soft.src !== L.geo || this.soft.key !== key || this.soft.obj.parent !== n.root) {
      const A = this.source?.geometry(editing.pool)?.lines;
      const at = A && A.count === L.count ? A.attributes : null;
      const P: number[] = [], O: number[] = [], W1: number[] = [], W2: number[] = [], F: number[] = [];
      if (at) {
        const a = at.a.array, b = at.b.array, w1 = at.w1.array, w2 = at.w2.array, fl = at.flag.array;
        for (let s = 0; s < A!.count; s++) {
          if (!(fl[s] & LINE_FLAG.SMOOTH)) continue;
          for (let q = 0; q < 3; q++) P.push(a[3 * s + q]); for (let q = 0; q < 3; q++) P.push(b[3 * s + q]);
          for (let q = 0; q < 3; q++) O.push(b[3 * s + q]); for (let q = 0; q < 3; q++) O.push(a[3 * s + q]);
          for (let k = 0; k < 2; k++) for (let q = 0; q < 3; q++) { W1.push(w1[3 * s + q]); W2.push(w2[3 * s + q]); }
          F.push(fl[s] & LINE_FLAG.FACES, fl[s] & LINE_FLAG.FACES);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(P), 3)); geo.setAttribute("aOther", new THREE.BufferAttribute(new Float32Array(O), 3));
      geo.setAttribute("aW1", new THREE.BufferAttribute(new Float32Array(W1), 3)); geo.setAttribute("aW2", new THREE.BufferAttribute(new Float32Array(W2), 3));
      geo.setAttribute("aFlag", new THREE.BufferAttribute(new Float32Array(F), 1));
      geo.setDrawRange(0, P.length / 3); geo.boundingSphere = L.geo.boundingSphere;
      this.softMat ??= contourLineMaterial({ transparent: true, depthWrite: false });
      if (this.soft) { this.soft.obj.parent?.remove(this.soft.obj); this.soft.obj.geometry.dispose(); }
      const obj = new THREE.LineSegments(geo, this.softMat); obj.frustumCulled = false; obj.renderOrder = 1;
      n.root.add(obj); this.soft = { obj, src: L.geo, key };
    }
    // 颜色：画风那条路的小图按 sRGB 原值存（和标记的线同一个写法）；直接画到画布的那条路按 sRGB 换成线性，片元再换回去
    const m = this.softMat;
    if (styled) m.color.setRGB(((look.color >> 16) & 255) / 255, ((look.color >> 8) & 255) / 255, (look.color & 255) / 255, THREE.LinearSRGBColorSpace);
    else m.color.setHex(look.color);
    m.opacity = look.alpha ?? 1;
    this.soft.obj.visible = this.soft.obj.geometry.drawRange.count > 0;
  }
  private dropPtOwn(e: PtNode): void {
    if (!e.own) return;
    e.own.geo.deleteAttribute("position"); e.own.geo.dispose(); e.own = null;   // 属性是源几何的，不跟着释放；只放掉自己的索引
  }
  private dropMarked(cache: Map<string, MarkedGeo>, which: string): void {
    const e = cache.get(which); if (!e) return;
    for (const name of Object.keys(e.geo.attributes)) e.geo.deleteAttribute(name);   // 属性是源几何的，不跟着释放；只放掉自己的索引
    e.geo.dispose(); cache.delete(which);
  }
  private markMats = new Map<any, Map<FaceSlot, any>>();
  /** 标记的材质 = 这个槽的面材质 + SEL / DIM 变体（同一套 shader / uniforms / 深度偏移；每个风格的 shader 自己说变体长什么样：白模 = 换成状态色 / 往淡出色拉一半、写实 = 叠色、Tron = Clu 橙 + 辉光）。uMark = 调色板里那个槽位的颜色。 */
  private markMaterial(plain: any, slot: FaceSlot): any {
    let by = this.markMats.get(plain); if (!by) { by = new Map(); this.markMats.set(plain, by); }
    const hex = this.markHex(slot);
    let m = by.get(slot);
    if (m) { m.uniforms.uMark.value.set(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255); return m; }   // 同一份底材质（白模 / 像素描边共用）换画风 = 换标记色
    m = new THREE.ShaderMaterial({
      glslVersion: plain.glslVersion, vertexShader: plain.vertexShader, fragmentShader: plain.fragmentShader, defines: { ...plain.defines, [slot === "faceDim" ? "DIM" : "SEL"]: 1 },
      uniforms: { ...plain.uniforms, uMark: { value: new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255) } },
      side: plain.side, transparent: plain.transparent, depthTest: plain.depthTest, depthWrite: plain.depthWrite, blending: plain.blending,
      polygonOffset: true, polygonOffsetUnits: plain.polygonOffsetUnits,
    });
    by.set(slot, m); return m;
  }
  private makeSlotNodes(): SlotNodes {
    const root = new THREE.Group();
    root.matrixAutoUpdate = false;
    const plain = new THREE.Mesh(this.emptyGeo, this.faceMat); plain.frustumCulled = false; plain.visible = false;
    const pixel = new THREE.LineSegments(this.emptyGeo, this.pixelMat); pixel.frustumCulled = false; pixel.visible = false; pixel.renderOrder = LINE_ORDER;
    const thick = new LineSegments2(this.emptyLineGeo, this.edgeMat); thick.frustumCulled = false; thick.visible = false; thick.renderOrder = LINE_ORDER;
    const xpixel = new THREE.LineSegments(this.emptyGeo, this.hiddenPixelMat); xpixel.frustumCulled = false; xpixel.visible = false; xpixel.renderOrder = 3;
    const xthick = new LineSegments2(this.emptyLineGeo, this.hiddenThickMat); xthick.frustumCulled = false; xthick.visible = false; xthick.renderOrder = 3;
    // 粗线被标记（选中 / 悬停 / 检查）那几条的拷贝：同一种边线材质、颜色换成标记色，画在底线之后 = 同深度后画的赢（实例化的线没法按索引分段，拷几条比整块重排便宜）
    const thickMark = new LineSegments2(new LineSegmentsGeometry(), this.markEdgeMat); thickMark.frustumCulled = false; thickMark.visible = false; thickMark.renderOrder = 1;
    const thickMarkHidden = new LineSegments2(thickMark.geometry, this.hiddenThickMat); thickMarkHidden.frustumCulled = false; thickMarkHidden.visible = false; thickMarkHidden.renderOrder = 3;
    root.add(plain); root.add(pixel); root.add(thick); root.add(xpixel); root.add(xthick); root.add(thickMark); root.add(thickMarkHidden);
    this.scene.add(root);
    return { root, plain, plainSrc: this.emptyGeo, plainMat: this.faceMat, pixel, thick, thickMat: this.edgeMat, pixelMat: this.pixelMat, xpixelMat: this.hiddenPixelMat, pixelSrc: this.emptyGeo, thickMark, thickMarkHidden, linesVisible: false, thickLines: false, xpixel, xthick, gen: 0, markKey: "\u0000", marked: new Map(), pts: new Map() };
  }
  // 选中 / 悬停的面与边的高亮（原 rebuildOverlay）6c 起由编辑器算（editor/highlight.ts）、经叠加层契约进来，画在 overlay-faces.ts / overlay-lines.ts（"edge" 样式）。


  /** XR：key light 钉在 HMD 相机系（右上方一点：同 recipe/compile.ts 的 HEADLIGHT）。 */
  private xrKeyLight(): Vec3 {
    const c = this.renderer.xr.getCamera();
    const m = c.matrixWorld.elements;
    const e = { x: m[8], y: m[9], z: m[10] }, u = { x: m[4], y: m[5], z: m[6] }, r = { x: m[0], y: m[1], z: m[2] };
    const v = { x: e.x + u.x * 0.55 + r.x * 0.35, y: e.y + u.y * 0.55 + r.y * 0.35, z: e.z + u.z * 0.55 + r.z * 0.35 };
    const n = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / n, y: v.y / n, z: v.z / n };
  }

  /** 共享粗线材质（resolution 共享 Vector2；linewidth 由 syncLineScale 每帧按 lineScale 写）。 */
  /** 一组小三轴（每个帧：原点出三根屏幕定长 POOL_AXES_PX 的短轴，RGB = XYZ）；key 没变就不重建。返回新 key。 */
  /** 锁着时的轴线：每根过 through、两头各伸 LOCK_LINE_SPAN_PX 屏幕像素那么长（按那一点的一像素多长换算）；颜色 = 轴色，斜面 = 中性灰。 */
  /** 模型的粗线：轮廓线的顶点着色器（PROFILE_LINE_VERTEX）+ 露不露的判断。 */
  private profileLine(m: any, hidden = false): void { m.vertexShader = lineVisibilityThickVertex(PROFILE_LINE_VERTEX); m.fragmentShader = lineVisibilityFragment(m.fragmentShader); useLineVisibility(m, hidden); }
  private lineMat(px: number, opts: { vertexColors?: boolean; blend?: "multiply" } = {}): any {
    const mat = new LineMaterial({
      color: 0xffffff,
      linewidth: px,
      resolution: this.resolution,
      vertexColors: !!opts.vertexColors,
    });
    if (opts.blend === "multiply") { mat.blending = THREE.MultiplyBlending; mat.premultipliedAlpha = true; mat.transparent = true; mat.depthWrite = false; }   // 正片叠底：只变暗底下的东西，不盖色；three 要求 premultipliedAlpha
    this.lineMats.push(mat); this.lineMatPx.push(px);
    return mat;
  }

  /**
   * 地面网格 = 一张 shader 平面（GRID_FRAG；0.13.23 起不再一条条线）+ 三色轴一份粗线（SU 约定：X 红 / Y 绿 / Z 蓝向上）。
   * 0.11 ⑤ 起跟帧与格距走：平面贴在帧的 XY 面上、过帧原点；格距 / 细分是 uniform。网格关着时只画 1 m 主线（sub = 1）。
   */
  private rebuildGrid(frame: Frame3): void {
    const o = frame.origin, X = frame.x, Y = frame.y, Zd = frame.z;
    const L = GRID_N * GRID_STEP;
    if (!this.gridMesh) {
      this.gridMat = new THREE.ShaderMaterial({
        uniforms: { uLv: { value: new Array(GRID_LEVELS).fill(1) }, uPx: { value: STATIC_PX }, uMajor: { value: new THREE.Color(PALETTE.gridMajor) }, uCenter: { value: new THREE.Vector2() }, uReach: { value: 1 } },
        vertexShader: GRID_VERT, fragmentShader: GRID_FRAG,
        blending: THREE.MultiplyBlending, premultipliedAlpha: true, side: THREE.DoubleSide,   // 不写 transparent：排在不透明那一队里照 GRID_ORDER 画（面之后、坐标轴和线之前）； three 的 MultiplyBlending 只在 premultipliedAlpha 下生效（否则只报错不混合 = 白格子盖满地面）
      });
      useGridVisibility(this.gridMat);
      this.gridMesh = new THREE.Mesh(ringPlane(), this.gridMat);
      this.gridMesh.frustumCulled = false; this.gridMesh.renderOrder = GRID_ORDER; this.gridMesh.matrixAutoUpdate = false; this.gridMesh.layers.set(GRID_LAYER);
      this.scene.add(this.gridMesh);
      const axesMat = this.lineMat(STATIC_PX, { vertexColors: true });
      axesMat.vertexShader = lineVisibilityThickVertex(axesMat.vertexShader); axesMat.fragmentShader = lineVisibilityFragment(axesMat.fragmentShader); useAxisVisibility(axesMat);
      this.axesObj = new LineSegments2(new LineSegmentsGeometry(), axesMat);
      this.axesObj.frustumCulled = false; this.axesObj.renderOrder = AXES_ORDER; this.axesObj.layers.set(GRID_LAYER);
      this.scene.add(this.axesObj);
    }
    this.gridMesh.matrix.set(X.x, Y.x, Zd.x, o.x, X.y, Y.y, Zd.y, o.y, X.z, Y.z, Zd.z, o.z, 0, 0, 0, 1);
    this.gridMesh.matrixWorldNeedsUpdate = true;
    const at = (u: number, v: number, w: number): Vec3 => ({ x: o.x + X.x * u + Y.x * v + Zd.x * w, y: o.y + X.y * u + Y.y * v + Zd.y * w, z: o.z + X.z * u + Y.z * v + Zd.z * w });
    const apos: number[] = [], acol: number[] = [];
    const pushA = (a: Vec3, b: Vec3, hex: number): void => { apos.push(a.x, a.y, a.z, b.x, b.y, b.z); const c = this.tmpColor.setHex(hex); acol.push(c.r, c.g, c.b, c.r, c.g, c.b); };
    // 轴切成短段（2026-10-25 Opus）：LineMaterial 在屏幕上按两端点插值深度，一根 100 m 的线一端越过近平面被截断后插值误差很大，
    // 实测（2× 像素比）轴的深度会跑到压在它上面的边前面，多边形偏移也救不回来。短段各自插值，深度准。
    const AXIS_SEG = 2;   // 米
    const seg = (a: number, b: number, f: (t: number) => Vec3, hex: number): void => { for (let t = a; t < b - 1e-9; t += AXIS_SEG) pushA(f(t), f(Math.min(b, t + AXIS_SEG)), hex); };
    const ax = this.frameRecipe.light.axisColors ?? [PALETTE.axisX, PALETTE.axisY, PALETTE.axisZ];   // 画风可以换（Tron = 三根都是主色调）
    seg(-L, L, (t) => at(t, 0, 0), ax[0]);
    seg(-L, L, (t) => at(0, t, 0), ax[1]);
    seg(0, L, (t) => at(0, 0, t), ax[2]);
    setLineGeometry(this.axesObj, apos, acol);
    // 像素化风格的版本：三色轴 = 原生 1 像素线、网格 = 同一张同心圈平面换二值 shader。都不写深度（写了会被像素描边当成物体描一圈）
    if (!this.gridPix) {
      const pixMat = new THREE.ShaderMaterial({
        uniforms: { uLv: this.gridMat.uniforms.uLv, uMinPx: { value: PIXEL_GRID_MIN_PX }, uStipple: { value: 0 }, uColor: { value: new THREE.Vector3(1, 1, 1) },
          uAxX: { value: new THREE.Vector3(1, 0, 0) }, uAxY: { value: new THREE.Vector3(0, 1, 0) }, uProj: { value: new THREE.Matrix4() }, uRes: { value: new THREE.Vector2(1, 1) }, uCenter: this.gridMat.uniforms.uCenter, uReach: this.gridMat.uniforms.uReach },
        vertexShader: GRID_VERT, fragmentShader: GRID_PIX_FRAG, side: THREE.DoubleSide,   // 实色、不混合（user「半透明对移动设备不友好」）
      });
      useGridVisibility(pixMat);
      this.gridPix = new THREE.Mesh(ringPlane(), pixMat); this.gridPix.matrixAutoUpdate = false;
      this.axesPix = new THREE.LineSegments(new THREE.BufferGeometry(), plainLineMaterial({ vertexColors: true, axis: true }));
      for (const o of [this.gridPix, this.axesPix]) { o.frustumCulled = false; o.layers.set(PIXEL_GRID_LAYER); this.scene.add(o); }
      // 排在内容的面之后画（不透明那一队按 renderOrder 排）：不写深度的东西排在前面 = 后画的面不论前后都盖上去——从地下往上看，地面格点被它后面（上方）的几何盖掉（user 10-30「从下往上看的话在下面的格点会被上方的几何挡住」）
      this.gridPix.renderOrder = GRID_ORDER; this.axesPix.renderOrder = AXES_ORDER;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(apos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(acol.map(linToSrgb), 3));   // 只画进小图：sRGB 原值（小图的约定，overlay-lines.ts linToSrgb）
    this.axesPix.geometry.dispose(); this.axesPix.geometry = g;
    this.gridPix.matrix.copy(this.gridMesh.matrix); this.gridPix.matrixWorldNeedsUpdate = true;
    this.gridFrame = frame;
  }
  private gridFrame: Frame3 = WORLD_FRAME3;

  /** 网格平面这一帧摆在哪、多大（两张共用 uniform）：圆心 = 相机脚下（正交 = 视线目标下；拉近细看的地方三角形小），半径 = 相机看得到的最远处 × 2（正交再加半个视口）——视锥里的地面全在圈里。 */
  private syncGridSpan(cam3: any, target: Vec3): void {
    const f = this.gridFrame, o = f.origin, X = f.x, Y = f.y, ortho = !!cam3.isOrthographicCamera;
    const c = ortho ? target : cam3.getWorldPosition(this.scratchV), dx = c.x - o.x, dy = c.y - o.y, dz = c.z - o.z;
    const half = ortho ? Math.max(cam3.top - cam3.bottom, cam3.right - cam3.left) / (2 * (cam3.zoom || 1)) : 0;
    const u = this.gridMat.uniforms;
    u.uCenter.value.set(dx * X.x + dy * X.y + dz * X.z, dx * Y.x + dy * Y.y + dz * Y.z);
    u.uReach.value = 2 * (cam3.far + half);
  }
}

/** 3×4 行主序 Xform → three 矩阵（Group 的本地矩阵；matrixAutoUpdate 关着）。 */
function setMatrix(obj: any, m: Xform12): void {
  obj.matrix.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], 0, 0, 0, 1);
  obj.matrixWorldNeedsUpdate = true;
}


// faceTriangles（面的三角剖分：高亮的世界坐标那条路 + OBJ 导出）6c 起住 src/editor/face-triangles.ts，不再借 three 的 earcut。

/** 第三十三刀：内容那一道的小工具。 */
const EMPTY_I32 = new Int32Array(0);
/** 面的底色（sRGB 0..1）：没有颜色的面 = 白（绘制工单第 34 刀，user 12-13「我想在白的盒子上涂」）。两侧都用它；物体色、面色进来之后照读法交的颜色（第 43 刀）。 */
const FACE_WHITE = 1;
/** 线的灰（线性，= 调色板的 edge 0x2a2a2a 换成线性）。 */
const EDGE_LIN = 0.0232;
interface EdgeSel { readonly s: number; readonly material: LineSlot }
const f32 = (a: ArrayLike<number>): Float32Array => (a instanceof Float32Array ? a : Float32Array.from(a));
/** three 的属性传上显卡之后（onUpload）把数组放掉：显卡上有一份就够了。 */
function releaseArray(this: { array: unknown }): void { this.array = null; }
/** 一份几何自己坐标里的包围球（三角形和线的端点一起算）：包围盒中心 + 最远的点。 */
function sphereOf(g: PoolGeometry): { c: Vec3; r: number } | null {
  const pts: ArrayLike<number>[] = [g.tris.attributes.position?.array ?? [], g.lines.attributes.a?.array ?? [], g.lines.attributes.b?.array ?? []];
  let lx = Infinity, ly = Infinity, lz = Infinity, hx = -Infinity, hy = -Infinity, hz = -Infinity;
  for (const P of pts) for (let i = 0; i + 2 < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < lx) lx = x; if (y < ly) ly = y; if (z < lz) lz = z; if (x > hx) hx = x; if (y > hy) hy = y; if (z > hz) hz = z; }
  if (!(lx <= hx)) return null;
  const c = { x: (lx + hx) / 2, y: (ly + hy) / 2, z: (lz + hz) / 2 };
  let r2 = 0;
  for (const P of pts) for (let i = 0; i + 2 < P.length; i += 3) { const dx = P[i] - c.x, dy = P[i + 1] - c.y, dz = P[i + 2] - c.z, d = dx * dx + dy * dy + dz * dz; if (d > r2) r2 = d; }
  return { c, r: Math.sqrt(r2) };
}
/** 行号 → 段的反查表（CSR）。负的行号（补出来的、不在表里的）不进表。 */
function revOf(map: Int32Array): Rev {
  let max = -1; for (let k = 0; k < map.length; k++) if (map[k] > max) max = map[k];
  const off = new Int32Array(max + 2);
  for (let k = 0; k < map.length; k++) if (map[k] >= 0) off[map[k] + 1]++;
  for (let i = 0; i <= max; i++) off[i + 1] += off[i];
  const at = new Int32Array(off[max + 1]), fill = off.slice(0, max + 1);
  for (let k = 0; k < map.length; k++) { const r = map[k]; if (r >= 0) at[fill[r]++] = k; }
  return { off, at };
}
