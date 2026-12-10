// 第一次开窗摆在哪（src/app/ui/window-placement.ts）。created 2026-12-10 by Claude Fable 5.2（窗口系统整理）。
import { describe, it, eq, assert } from "./runner.mjs";
import { firstOpenSpot, WINDOW_GAP, type WindowRect } from "../src/app/ui/window-placement.ts";

const vp = { w: 1100, h: 720 };
const meets = (a: WindowRect, b: WindowRect): boolean => a.left < b.left + b.w && b.left < a.left + a.w && a.top < b.top + b.h && b.top < a.top + a.h;

describe("第一次开窗摆在哪", () => {
it("没有别的窗 = 想要的位置（钳进视口）", () => {
  const o = firstOpenSpot({ left: 692, top: 52, w: 300, h: 400 }, [], vp); eq(o.left, 692); eq(o.top, 52);
  const r = firstOpenSpot({ left: 2000, top: -50, w: 300, h: 400 }, [], vp);
  eq(r.left, 800); eq(r.top, 0);
});
it("想要的位置上有窗 = 挪到它左边、留一条缝；左边放不下 = 右边", () => {
  const other = { left: 692, top: 52, w: 300, h: 122 };
  const a = firstOpenSpot({ left: 692, top: 52, w: 300, h: 400 }, [other], vp);
  eq(a.left, 692 - WINDOW_GAP - 300); eq(a.top, 52);
  const left = { left: 98, top: 54, w: 300, h: 118 };
  const b = firstOpenSpot({ left: 98, top: 54, w: 300, h: 200 }, [left], vp);
  eq(b.left, 398 + WINDOW_GAP);
});
it("一路挪过好几扇窗；随便摆的一堆窗里只要挪得开就不相交", () => {
  const others = [{ left: 692, top: 52, w: 300, h: 122 }, { left: 384, top: 52, w: 300, h: 300 }];
  const r = firstOpenSpot({ left: 692, top: 52, w: 300, h: 400 }, others, vp);
  eq(r.left, 384 - WINDOW_GAP - 300);
  assert(!others.some((o) => meets({ ...r, w: 300, h: 400 }, o)));
});
it("左右都放不下 = 挪到下面", () => {
  const others = [{ left: 692, top: 8, w: 300, h: 122 }, { left: 98, top: 54, w: 300, h: 118 }];
  const r = firstOpenSpot({ left: 692, top: 8, w: 300, h: 400 }, others, vp);
  eq(r.left, 692); eq(r.top, 8 + 122 + WINDOW_GAP);
});
it("哪边都放不下（窄屏）= 往右下错开，左上角不和别的窗叠在一起", () => {
  const narrow = { w: 400, h: 700 }, other = { left: 50, top: 60, w: 300, h: 200 };
  const r = firstOpenSpot({ left: 50, top: 60, w: 300, h: 200 }, [other], narrow);
  assert(r.left !== other.left || r.top !== other.top);
  assert(r.top >= other.top + 32 || r.left >= other.left + 32);
  assert(r.left >= 0 && r.left + 300 <= narrow.w && r.top >= 0 && r.top + 200 <= narrow.h);
});
});
