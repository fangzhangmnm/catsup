// src/snap/shape.ts —— 能吸的样子：一样东西一份，本地坐标，很平（大刀第三十六刀，施工单 ai-docs/20261121-big-knife-workorder.md「第三十六刀」）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。
// 两个对齐的系统（自由建模 freeform.ts、硬表面 align/）都只读这一份；它不知道谁在读。
// 现算、不留：每次问现切一次，交回之后一样都不留（没有缓存、没有屏幕索引）。
// 规矩（施工单「能吸的样子」那一节）：
//   · 藏着的图元不进：藏着的面（face.hide_poly）没有三角形、不进面；藏着的边（edge.hide_edge）不进线段。点：活着的都进（同拾取 src/pick）。
//   · 补出来的边（面的环上有、边那张表里没有的）不进线段：没有行号。
//   · 三角形和显示、拾取同一份切法：几何算法小库的 ringTriangles（lib/geometry；编辑引擎里经 src/freeform/kernel/face-geometry.ts 那层薄的；切三角形只许那一处，吸得到的 = 画出来的）。
//     第六十一刀丙（只改注释）：留着的那一份（src/freeform/snap-shape.ts openSnapShapes）读 document 名单上的 MeshRead + 中层两个函数，同一样东西、同一个戳。
//   · 下标只在这一份里有意思；往外交的是 ElementRef（asset + domain + 行号）。
//   · 面的平面 = 老的 mesh-view 那条规矩：法向 = 环的绕向（Newell），过形心；planar = 环上每个点离这个平面都在 coplanarTol 之内。
//   · 没有洞、没有圆心这两列（新的几何里还没有）。
// 大刀第四十七刀（edited 2026-11-26 by Claude Opus 5.5，Catsup小弟）：这里只剩样子的形状（用的人那一头定的）；怎么从一份几何算出样子归登记它的那个模块
//   （自由建模 = src/freeform/snap-shape.ts，在它的注册单里登「SnapShapes」），吸附照名字从 document.derived.get 拿。下面「规矩」那几条是自由建模那一份照着交的。
import type { Guid } from "../../lib/asset-workpiece/index.ts";

export interface ElementRef { readonly asset: Guid; readonly domain: "point" | "edge" | "face"; readonly row: number }
export interface SnapShape {
  readonly asset: Guid;
  /** 点：position = 米，xyz；row = 点那张表的行号。 */
  readonly points: { readonly count: number; readonly position: Float64Array; readonly row: Int32Array };
  /** 线段：ends = 两头在 points 里的下标；row = 边那张表的行号。 */
  readonly segments: { readonly count: number; readonly ends: Int32Array; readonly row: Int32Array };
  /** 面：第 i 张的环 = loop[loopStart[i] .. loopStart[i + 1])，points 里的下标；plane = nx ny nz d（n·p = d）；planar = 1 / 0；row = 面那张表的行号。 */
  readonly faces: { readonly count: number; readonly loopStart: Int32Array; readonly loop: Int32Array;
                    readonly plane: Float64Array; readonly planar: Uint8Array; readonly row: Int32Array };
  /** 三角形：corners = 三个角在 points 里的下标；face = 在 faces 里的下标（按面的先后排，同一张面的挨着）。 */
  readonly tris: { readonly count: number; readonly corners: Int32Array; readonly face: Int32Array };
  /** 共面容差，米。 */
  readonly coplanarTol: number;
}
