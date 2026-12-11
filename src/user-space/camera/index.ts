// src/user-space/camera/index.ts —— 摄像机模块：把「视角」音位、没被认领的滚轮、右上角的拖柄翻成转 / 平移 / 缩放，读写编辑器的那台相机。
// created 2026-12-11 by Claude Opus 5.5（输入模块施工单 ai-docs/20261211-input-module-workorder.md 第 13 刀；user 12-11「摄像机：照滚轮的先例，驱动层不自己转相机；
//   另立摄像机模块，不归输入管」）。
// 三家各管一样：
//   · 输入模块（src/user-space/input-abstraction/）—— 归类出哪一下是视角手势，交 LookInput（怎么按的、按下那一刻的修饰键、挪了多少、捏、那一点、有没有工具指针按着）。不认识相机。
//   · 交互内核（src/user-space/interaction/kernel.ts）—— 定这一下交不交给这里（以后画画的一笔当中、步行模式在那里认领）。现在一律交。
//   · 这里 —— 定意思、写相机。相机住工作台的视图（按编辑器场景各一份），经 camAct 读改写（总接线 src/app/boot.ts 给），这里不认识工作台。
// 翻法（从原来设备层 dom.ts、交互内核原样搬来，行为不变）：
//   · 鼠标（左键以外的键）拖：按下时按着 Shift = 平移，不然 = 转。
//   · 一根手指拖 = 转。
//   · 两根手指：有工具指针按着（笔按住拖的中途，单指被当手掌转不了）= 质心转，平时 = 质心平移；指距变了 = 朝质心缩放（倍数 = 上一下指距 / 这一下指距）。
//   · 滚轮（交互内核里手势、工具、软选择都没认领的）= 朝光标缩放，滚一下 × WHEEL_ZOOM_STEP（往下滚 = 拉远）。
//   · 右上角的拖柄：转、平移照挪的 CSS px；缩放 = 上下挪一个 CSS px 视野乘 ZOOM_PER_PX（不朝哪一点）。
// 往这里加一种相机手势 = 输入模块交的东西不变，在 look 里认它的 how / button / mods；VR 的头显位姿不经这里（头显就是相机本身，直接写视图）。
import { WHEEL_ZOOM_STEP } from "../../controller/feel.ts";
import { pow } from "../../utilities/exact-math/index.ts";
import type { OrbitCamera, Viewport } from "../../view/camera.ts";
import type { LookInput } from "../input-abstraction/index.ts";

/** 缩放拖柄：上下拖一个 CSS 像素，视野乘多少（老的 src/app/view-gizmo.ts 原样；原来住交互内核）。 */
const ZOOM_PER_PX = 1.01;

export interface CameraDeps {
  /** 读改写编辑器的那台相机（读出来、改、写回工作台的视图）。 */
  readonly camAct: (f: (c: OrbitCamera) => void) => void;
  /** 这一刻的视口（CSS px；平移、朝一点缩放换算用）。 */
  readonly vp: Viewport;
}

export interface CameraModule {
  /** 视角音位的一下。 */
  look(e: LookInput): void;
  /** 一下没人认领的滚轮：朝 x / y 缩放（dyPx > 0 = 往下滚 = 拉远）。 */
  wheel(dyPx: number, x: number, y: number): void;
  /** 右上角的拖柄挪了一下。 */
  drag(handle: "orbit" | "pan" | "zoom", dxPx: number, dyPx: number): void;
}

export function openCamera(deps: CameraDeps): CameraModule {
  const camAct = deps.camAct;
  return {
    look(e) {
      camAct((c) => {
        if (e.how === "twoFingers") {
          if (e.toolHeld) c.orbit(e.dxPx, e.dyPx); else c.pan(e.dxPx, e.dyPx, deps.vp);
          if (e.pinch !== null) c.zoomAt(e.pinch, e.x, e.y, deps.vp);
        } else if (e.how === "mouse" && e.mods.shift) c.pan(e.dxPx, e.dyPx, deps.vp);
        else c.orbit(e.dxPx, e.dyPx);
      });
    },
    wheel(dyPx, x, y) { camAct((c) => c.zoomAt(dyPx > 0 ? WHEEL_ZOOM_STEP : 1 / WHEEL_ZOOM_STEP, x, y, deps.vp)); },
    drag(handle, dxPx, dyPx) {
      if (handle === "orbit") camAct((c) => c.orbit(dxPx, dyPx));
      else if (handle === "pan") camAct((c) => c.pan(dxPx, dyPx, deps.vp));
      else camAct((c) => c.zoomBy(pow(ZOOM_PER_PX, dyPx)));
    },
  };
}
