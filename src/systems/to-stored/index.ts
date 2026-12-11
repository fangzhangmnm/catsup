// src/systems/to-stored/index.ts —— 「回到存着的」：人在算出来的那一行上动手（镜出来的那一半），这一下怎么换回存着的那一行上。
// created 2026-12-07 by Claude Fable 5.2（修改器工单 ai-docs/20261207-modifier-workorder.md 第 4 刀；做出来的样子 = 那一页第十二节）。
//
// 这是什么：修改器纪元里，拾取点中的可以是存着的那一行的另一次出现（mirror 镜出来的那一半）。命令只认存着的行号和存着的坐标；
//   工具照真实的位置算（吸附、锁轴、取整都在光标真实在的地方做，user 11-14：「不把笔的坐标换到另一半去」），算完的结果要翻回存着的那一半。
// 做法（只有这一处；跨中线的一刀怎么算、以后怎么优化，只动这个模块）：
//   点中的那一次出现 = 存着的那一行照「位移换算」那个矩阵 M 摆过去的样子（吸附对象带着，拾取交在 PickHit.motion 上）。
//   这一下手势里，「这一层摆在世界里的矩阵」从 W 换成 W · M。工具照常拿这个矩阵在世界和这一层自己的坐标之间来回：
//   存着的几何经 W · M 落在点中的那一半上（工具量的、吸的、画的都是真实的位置），世界里算完的结果经 (W · M)⁻¹ 回到存着的坐标。
//   各把工具里没有「如果是镜出来的」；工具的底座只叫这里的一个函数。
// 第一版的界限：
//   · 整下手势用起手那一次出现的矩阵。mirror 的反射处处一样，精确；以后姿势（每个点一个矩阵）是起手那一点的近似，那时这个模块要长出「每个拿着的点各自换」。
//   · 跨过中线的一刀照 Blender：只切存着的那一半（这里不做任何事）。
//   · M 带反射（行列式是负的）时，会照一个坐标架造新几何的工具造出来的面是反的——哪些工具收得了这种手势，由工具的变体明写（tool.ts 的 movedRows），底座照它拦。
// 不在这里的（2026-12-08）：存着的点不许穿过镜像面、面上的点不许离开（夹住）住自由建模的引擎挪点的那一处（src/freeform/kernel/edit-mesh-on-asset.ts 的 ClipPlane），
//   面由修改器交、总接线递；这个模块照旧只管位移换算。做出来的样子 = ai-docs/20261207-modifier-workorder.md 第十四节。
// 无知：不认识修改器、mirror、任何一把工具。只认识两个 3 × 4 的矩阵（一行一行排）。系统层：node 里能跑，不碰浏览器。

/** 3 × 4、一行一行排的矩阵（和 occurrence 的表的 matrix 同一种排法）。 */
type M34 = ArrayLike<number>;

/** 这个位移换算是不是「就在存着的那一行原来的地方」（单位阵）。 */
export function isStoredPlace(motion: M34 | null | undefined): boolean {
  if (!motion) return true;
  for (let i = 0; i < 12; i++) if (motion[i] !== (i === 0 || i === 5 || i === 10 ? 1 : 0)) return false;
  return true;
}

/** 这一下手势里「这一层摆在世界里的矩阵」：layer = 这一层摆在世界里的矩阵（W），motion = 点中的那一次出现的位移换算（M）。交 W · M。 */
export function gestureLayerMatrix(layer: M34, motion: M34): Float64Array {
  const out = new Float64Array(12);
  for (let r = 0; r < 3; r++) {
    const a0 = layer[4 * r], a1 = layer[4 * r + 1], a2 = layer[4 * r + 2];
    for (let c = 0; c < 4; c++) out[4 * r + c] = a0 * motion[c] + a1 * motion[4 + c] + a2 * motion[8 + c] + (c === 3 ? layer[4 * r + 3] : 0);
  }
  return out;
}
