// src/controller/fine-cursor.ts —— Shift 微调用的「虚光标」（照 Blender transform_input.cc applyMouseInput 的 virtual_mval）。
// created 2026-11-30 by Claude Opus 5.5（user 11-30「shift变成微调，然后吸附是之前有一个手动开关的」「我建议默认关吧」）。
// 手势里每一帧递真的光标进来，交回量法该用的那一点：按着 Shift 的时候光标走的每一段乘 factor，松开照原样走；起点 = 手势起手那一点。
// 同一个光标位置再递一遍 = 不动（底座会拿同一个光标重算好几次：打数、按键、相机动了）。
// 移动 / 缩放 / 推拉 = 0.1（Blender precision_factor 1/10）；旋转的角另乘 1/30，不走这里（Blender InputAngle 自己乘）。
export const FINE_FACTOR = 0.1, FINE_ANGLE_FACTOR = 1 / 30;
export interface FineCursor { at(p: { readonly x: number; readonly y: number; readonly mods: { readonly shift: boolean } }): { x: number; y: number } }
export function fineCursor(start: { readonly x: number; readonly y: number }, factor = FINE_FACTOR): FineCursor {
  let rx = start.x, ry = start.y, vx = start.x, vy = start.y;
  return {
    at(p) {
      const k = p.mods.shift ? factor : 1;
      vx += (p.x - rx) * k; vy += (p.y - ry) * k; rx = p.x; ry = p.y;
      return { x: vx, y: vy };
    },
  };
}
