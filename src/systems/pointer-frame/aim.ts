// src/systems/pointer-frame/aim.ts —— 3d 的拾取基座的「指着哪」：光标的位置 → 鼠标位置的子像素的正中。
// created 2026-12-16 by Claude Opus 5.5（texel 的映射第 5 刀，ai-docs/20261216-render-correctness-and-precision.md）。
// 住指针帧这里：拾取和吸附互相不 import，都从这里拿。
// 工具拿到的位置是连续的（手感像素，小数）。问「光标下面是谁、落在哪」= 先在这里取到那一格的正中；拖着挪了多少、转了多少、缩了多少 = 连续的量，不经这里
//   （user 2026-12-16：「拖着移动、旋转、缩放……这个不是delta吗」「我们这个不是snap，它不是拾取」）。
// 点选（pickAt）、吸附（freeformSnap）、把手的命中（gripAt）自己取，叫的人照旧递连续的位置。取两遍和取一遍一样。
// 屏外没有格（2026-12-17 user 定；同一页第六节，屏外的输入）：位置照样有，「光标下面是谁」的答案是「没有格」——点选、把手 = 没打中，吸附 = 没有候选。
//   屏外的东西也点不中、吸不到、圈不进，哪怕离光标在容差之内：候选的那一点投到屏上不在屏里（onScreen）= 不参赛。
// pointedSample 给自己拿光标算落点的那几处：谁能叫写在守卫里（test/screen-viewport-guard.test.ts）；新写一把工具先问 ctx.pick、ctx.snapFreeform 够不够。
import type { Pt3 } from "../../utilities/exact-math/vec3.ts";
import type { PointerFrame, Viewport } from "./index.ts";

/** 屏上一点（手感像素）→ 它所在的鼠标位置的子像素的正中；屏外 = null（没有格）。视口没带格（VR、没有屏）= 原样。 */
export const aimAt = (vp: Viewport, x: number, y: number): { x: number; y: number } | null => (vp.cells ? vp.cells.cellAt(x, y)?.pointerSubpixelCenter ?? null : { x, y });
/** 屏上一点在不在屏里（有没有格）。候选投到屏上的那一点、一下按下都问它。视口没带格 = 永远在。 */
export const onScreen = (vp: Viewport, p: { readonly x: number; readonly y: number }): boolean => !vp.cells || vp.cells.cellAt(p.x, p.y) !== null;
/** 世界里的一点看上去在不在屏里：投不上 = 不在。没有投影的指针（VR）、视口没带格 = 永远在。 */
export const seenOnScreen = (pf: PointerFrame, vp: Viewport, p: Pt3): boolean => {
  if (!vp.cells || !pf.project) return true;
  const q = pf.project(p, vp);
  return !!q && onScreen(vp, q);
};
/** 一下指针 → 指着的那一下：位置换成那一格的正中，别的照旧；屏外没有格可取 = 照连续的位置（拖出屏的框角、套索的点）。 */
export const pointedSample = <S extends { readonly x: number; readonly y: number; readonly vp: Viewport }>(s: S): S => ({ ...s, ...aimAt(s.vp, s.x, s.y) });
