// reference/minccino-texture-paint/old-types.ts —— 从 src/minccino/contract/stream.ts（提交 76d90084）原样摘出的四个类型：TextureRef / LiveImage / ChangedCells / MaterialRef。
// 大刀第三十三刀隔离（Claude Opus 5.5，2026-11-26）：不进编译、不被 import；以后重做贴图和画时参考。
import type { Vec3, Xform12 } from "../../src/minccino/contract/geometry.ts";

/** 块的原语种类。开放集：以后加「笔画」（折线 + 每点宽度 / 压力，屏幕恒宽）= 多一个值，不改别的。 */
export type ChunkKind = "tris" | "lines" | "points";

/** 一张图（原图字节 + 物理尺寸 米）：引擎拿**这个对象**当解码缓存键——两个材质用同一张图 = 同一个对象 = 只解一次（2026-11-10 贴图主线 1-0½）。 */
export interface TextureRef {
  readonly mimeType: string; readonly bytes: Uint8Array; readonly sizeM: readonly number[];
  /**
   * 这张图是画的合成图（贴图主线 1-8b，统筹 11-11）：缺 = 普通贴图（平铺、跟画风换过滤、按导入的习惯上下翻）；有 = 和活的图同一种取样
   * （夹边、放大最近邻、缩小三线性、有缩小图、不跟画风换过滤；第 0 行 = 画布第 0 行，不翻），冷的画显示的就是它、和热起来之后显示的逐像素相同。
   * base = 这个材质的底色（sRGB 0..1）：图还在解的那几帧，占位用它（不用导入贴图那个灰色占位：打开文件时画过的面不许先闪一下灰）。
   */
  readonly paint?: { readonly base: readonly number[]; /** 平铺的画（施工单二十一第 3 刀）：显示图重复平铺、过滤跟画风（和自由的图一样）；缺 = 夹边、过滤固定。 */ readonly tile?: boolean };
}
/**
 * 一张活的图（贴图主线 1-3c）：别人（画画内核）已经放在同一个显卡画面里的图。渲染器每帧开画之前问一遍 `current()`（要重新合成的在这时候合成），
 * 问完统一作废一次自己的显卡状态缓存；`version` 变了就把 `gpuImage`（那张图的显卡句柄）拷进渲染器自己的专用显示图（带多级缩小图、放大最近邻、夹边）。
 * 那张图归别人：不许改采样设置、不许长期拿着。宽高 = 现在的实际大小（会变）。null = 现在没有（画面丢了）。和 TextureRef 一样按对象当缓存键。
 */
export interface LiveImage {
  readonly kind: "live"; readonly width: number; readonly height: number;
  /** 平铺的画（施工单二十一第 3 刀）：显示图重复平铺、过滤跟画风（和自由的图一样）；缺 = 夹边、放大最近邻 / 缩小三线性。同一张图一辈子不变（建的时候就定）。 */
  readonly tile?: boolean;
  current(): { readonly gpuImage: unknown; readonly version: number } | null;
  /**
   * 从版本 since 到现在变了哪些格（说不清 = "all"）。不给这个口 = 每次整张（1-4d 第 6 条：渲染器的显示图只拷变了的那些格、缩小图逐级只重做受影响的那些格）。
   * 给的人自己负责说真话：只在确切知道「别的地方一个像素都没变」时给格子（画画这边由变化史回答，见 paint/board.ts changedSince）。
   */
  changedSince?(since: number): ChangedCells | "all";
  /**
   * 渲染器手里没有这张的拷贝（第一次、显卡画面丢过、回收过、换了缩小图做法）而 current() 是空的：叫一声，给的人下一帧交一版（施工单十九第 3 刀）。
   * 画画这边睡着的画板 current() 是空的（合成目标随睡还池），渲染器接着显示自己那份拷贝；手里没有拷贝才叫它。不给这个口 = 不叫。
   */
  want?(): void;
}
/**
 * 一张图上变了的那些格（画画这边 = 内核的脏格子位图 DirtyCells，结构上满足；引擎不 import 它）：runs = 每行连着的脏格并成的段，两两不相交；
 * half = 下一级缩小图（宽高各减半）上的同一回事（2×2 格或起来，不会漏）。
 */
export interface ChangedCells {
  readonly w: number; readonly h: number;
  readonly empty: boolean;
  runs(): readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[];
  half(): ChangedCells;
}
/**
 * 对材质模块的引用：提供者从场景的材质 + 「这个材质用哪张图」那个口拼出来、按对象记住（同一个材质每次给同一个对象）；引擎拿它当着色器缓存键、拿 map 当解码缓存键。
 * 渲染器不认识场景（不知道贴图表、GUID）。颜色过渡期还由提供者烤进顶点色（提供者自己按调色板算，不再问后端）；材质模块落地后换成槽表（material/）。
 */
export interface MaterialRef {
  readonly color: readonly number[];
  /** 原图（要解码的字节）或活的图（画；1-3c）。 */
  readonly map?: TextureRef | LiveImage;
}
/** 贴图面画哪一侧（两个表面，DT8）：double = 两侧同一张贴图；front / back = 只画 +n / −n 那侧。 */
