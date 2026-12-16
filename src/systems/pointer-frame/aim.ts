// src/systems/pointer-frame/aim.ts —— 3d 的拾取基座的「指着哪」：光标的位置 → 鼠标位置的像素的正中。
// created 2026-12-16 by Claude Opus 5.5（texel 的映射第 5 刀，ai-docs/20261216-render-correctness-and-precision.md）。
// 住指针帧这里：拾取和吸附互相不 import，都从这里拿。
// 工具拿到的位置是连续的（手感像素，小数）。问「光标下面是谁、落在哪」= 先在这里取到那一格的正中；拖着挪了多少、转了多少、缩了多少 = 连续的量，不经这里
//   （user 2026-12-16：「拖着移动、旋转、缩放……这个不是delta吗」「我们这个不是snap，它不是拾取」）。
// 点选（pickAt）、吸附（freeformSnap）、把手的命中（gripAt）自己取，叫的人照旧递连续的位置。取两遍和取一遍一样。
// pointedSample 给自己拿光标算落点的那几处：谁能叫写在守卫里（test/screen-viewport-guard.test.ts）；新写一把工具先问 ctx.pick、ctx.snapFreeform 够不够。
import type { Viewport } from "./index.ts";

/** 屏上一点（手感像素）→ 它所在的鼠标位置的像素的正中。视口没带格（VR、没有屏）= 原样。 */
export const aimAt = (vp: Viewport, x: number, y: number): { x: number; y: number } => vp.cells?.pointerPixelCenter(x, y) ?? { x, y };
/** 一下指针 → 指着的那一下：位置换成那一格的正中，别的照旧。 */
export const pointedSample = <S extends { readonly x: number; readonly y: number; readonly vp: Viewport }>(s: S): S => ({ ...s, ...aimAt(s.vp, s.x, s.y) });
