// 摄像机模块（src/user-space/camera/）：视角音位、没被认领的滚轮、右上角的拖柄 → 转 / 平移 / 缩放。
// created 2026-12-11 by Claude Opus 5.5（输入模块施工单 ai-docs/20261211-input-module-workorder.md 第 13 刀）。
// 翻法是从设备层 dom.ts、交互内核原样搬来的；这里每条拿「原来直接叫相机的那几下」做对照，结果要一模一样。
import { describe, it, eq } from "./runner.mjs";
import { openCamera } from "../src/user-space/camera/index.ts";
import { OrbitCamera } from "../src/view/camera.ts";
import type { LookInput } from "../src/user-space/input-abstraction/index.ts";
import { WHEEL_ZOOM_STEP } from "../src/controller/feel.ts";
import { pow } from "../src/utilities/exact-math/index.ts";

const vp = { w: 800, h: 600 };
const fresh = (): OrbitCamera => { const c = new OrbitCamera(); c.projection = "persp"; return c; };
const snap = (c: OrbitCamera): string => JSON.stringify({ yaw: c.yaw, pitch: c.pitch, halfH: c.halfH, target: c.target });
/** 经摄像机模块做一下 vs 直接叫相机，两边的相机一样。 */
function same(viaModule: (m: ReturnType<typeof openCamera>) => void, direct: (c: OrbitCamera) => void): void {
  const a = fresh(), b = fresh();
  const m = openCamera({ camAct: (f) => f(a), vp });
  viaModule(m); direct(b);
  eq(snap(a), snap(b));
  eq(snap(a) === snap(fresh()), false, "这一下真的动了相机");
}
const look = (o: Partial<LookInput>): LookInput => ({ how: "mouse", button: 2, mods: { shift: false, ctrl: false, alt: false }, dxPx: 13, dyPx: -7, pinch: null, x: 300, y: 200, toolHeld: false, ...o });

describe("摄像机模块：视角音位的翻法（施工单第 13 刀）", () => {
  it("鼠标右键、中键拖 = 转", () => {
    same((m) => m.look(look({ button: 2 })), (c) => c.orbit(13, -7));
    same((m) => m.look(look({ button: 1 })), (c) => c.orbit(13, -7));
  });
  it("鼠标按下时按着 Shift = 平移", () => same((m) => m.look(look({ mods: { shift: true, ctrl: false, alt: false } })), (c) => c.pan(13, -7, vp)));
  it("一根手指拖 = 转（Shift 不看）", () => same((m) => m.look(look({ how: "finger", button: -1, mods: { shift: true, ctrl: false, alt: false } })), (c) => c.orbit(13, -7)));
  it("两根手指：平时 = 平移 + 朝质心缩放", () => same((m) => m.look(look({ how: "twoFingers", button: -1, pinch: 1.25 })), (c) => { c.pan(13, -7, vp); c.zoomAt(1.25, 300, 200, vp); }));
  it("两根手指：笔按住拖的中途 = 转 + 朝质心缩放", () => same((m) => m.look(look({ how: "twoFingers", button: -1, pinch: 0.8, toolHeld: true })), (c) => { c.orbit(13, -7); c.zoomAt(0.8, 300, 200, vp); }));
  it("两根手指没有捏的读数 = 不缩放", () => same((m) => m.look(look({ how: "twoFingers", button: -1, pinch: null })), (c) => c.pan(13, -7, vp)));
});
describe("摄像机模块：滚轮和拖柄", () => {
  it("往下滚 = 朝光标拉远、往上滚 = 拉近", () => {
    same((m) => m.wheel(100, 300, 200), (c) => c.zoomAt(WHEEL_ZOOM_STEP, 300, 200, vp));
    same((m) => m.wheel(-100, 300, 200), (c) => c.zoomAt(1 / WHEEL_ZOOM_STEP, 300, 200, vp));
  });
  it("拖柄：转、平移照挪的 px，缩放上下挪一个 px 视野乘 1.01", () => {
    same((m) => m.drag("orbit", 5, 9), (c) => c.orbit(5, 9));
    same((m) => m.drag("pan", 5, 9), (c) => c.pan(5, 9, vp));
    same((m) => m.drag("zoom", 0, 9), (c) => c.zoomBy(pow(1.01, 9)));
  });
});
