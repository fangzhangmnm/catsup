// src/model-exchange/convention.ts —— 坐标约定当数据，换算只有这一处。模型进出工单第 1 刀。created 2026-12-29 by Claude Code。
import { type ExchangeScene, reversedFaces } from "./scene.ts";

export type Axis = "+x" | "-x" | "+y" | "-y" | "+z" | "-z";
export const AXES: readonly Axis[] = Object.freeze(["+x", "-x", "+y", "-y", "+z", "-z"] as const);
export interface Convention {
  /** 哪根轴朝上。 */
  readonly up: Axis;
  /** 模型的正面朝哪根轴（人站着，脸朝的那一边）。不许和 up 同一根。 */
  readonly front: Axis;
  readonly hand: "right" | "left";
  /** 坐标里的 1 = 几米。 */
  readonly metersPerUnit: number;
  /** V 从图的上边往下数，还是从下边往上数。 */
  readonly v: "down" | "up";
}
/** 枢纽自己的约定，和三维的一样：右手、+Z 朝上、正面朝 −Y、米、V 往下。 */
export const HUB: Convention = Object.freeze({ up: "+z", front: "-y", hand: "right", metersPerUnit: 1, v: "down" });

const vectorOf = (a: Axis): number[] => { const v = [0, 0, 0]; v["xyz".indexOf(a[1]!)] = a[0] === "-" ? -1 : 1; return v; };
export function conventionProblem(c: Convention): string | null {
  if (c.up[1] === c.front[1]) return "up and front are on the same axis";
  return Number.isFinite(c.metersPerUnit) && c.metersPerUnit > 0 ? null : "metersPerUnit is not a positive number";
}
/** 左、前、上三个方向在这个约定里的坐标。左 = 上 × 前（右手系），左手系反过来。 */
function frame(c: Convention): number[][] {
  const u = vectorOf(c.up), f = vectorOf(c.front), s = c.hand === "right" ? 1 : -1;
  return [[s * (u[1]! * f[2]! - u[2]! * f[1]!), s * (u[2]! * f[0]! - u[0]! * f[2]!), s * (u[0]! * f[1]! - u[1]! * f[0]!)], f, u];
}

/** 从一个约定换到另一个。同一个物体、同一个朝向，只是坐标的写法变了；左右手不同时面的走法倒过来，外面仍是外面。 */
export function convertScene(scene: ExchangeScene, from: Convention, to: Convention): ExchangeScene {
  for (const c of [from, to]) { const p = conventionProblem(c); if (p) throw new Error(`convertScene: ${p}`); }
  const A = frame(from), B = frame(to), k = from.metersPerUnit / to.metersPerUnit;
  const R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => A.reduce((s, a, n) => s + B[n]![i]! * a[j]!, 0) + 0));   // R = Σ 新方向 ⊗ 旧方向
  const flip = from.hand !== to.hand, flipV = from.v !== to.v;
  if (k === 1 && !flip && !flipV && R.every((r, i) => r[i] === 1)) return scene;
  const turn = (src: ArrayLike<number>, out: Float64Array | Float32Array, s: number): void => {
    for (let i = 0; i < src.length; i += 3) for (let d = 0; d < 3; d++) out[i + d] = s * (R[d]![0]! * src[i]! + R[d]![1]! * src[i + 1]! + R[d]![2]! * src[i + 2]!);
  };
  return {
    ...scene,
    meshes: scene.meshes.map((m) => {
      const position = new Float64Array(m.position.length), normal = m.normal && new Float32Array(m.normal.length), uv = m.uv && m.uv.slice();
      turn(m.position, position, k);
      if (normal) turn(m.normal!, normal, 1);
      if (uv && flipV) for (let i = 1; i < uv.length; i += 2) uv[i] = 1 - uv[i]!;
      const out = { ...m, position, normal, uv };
      return flip ? reversedFaces(out) : out;
    }),
    nodes: scene.nodes.map((n) => {   // R M R⁻¹，平移乘单位
      const M = n.matrix, out = new Array<number>(12).fill(0);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) out[4 * i + j]! += R[i]![a]! * M[4 * a + b]! * R[j]![b]!;
        out[4 * i + 3] = k * (R[i]![0]! * M[3]! + R[i]![1]! * M[7]! + R[i]![2]! * M[11]!);
      }
      return { ...n, matrix: out };
    }),
  };
}
