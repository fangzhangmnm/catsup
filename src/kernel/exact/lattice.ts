// exact/lattice.ts —— 老内核的米 ↔ 格点整数（单位 = 内核量化格 Q = 1 µm）。精确判定和格点的类型在 src/utilities/exact-math/（BRep 工单第 28 刀搬走）。
// 设计稿 ai-docs/20261024-exact-geometry-design.md §3。created 2026-10-24 by Claude Fable 5.1 · edited 2026-12-23 by Claude Code
import { Q } from "../geom.ts";
import type { Pt3 } from "../geom.ts";
import type { IPt3 } from "../../utilities/exact-math/lattice.ts";

export const toLattice3 = (p: Pt3): IPt3 => ({ x: Math.round(p.x / Q), y: Math.round(p.y / Q), z: Math.round(p.z / Q) });
export const fromLattice3 = (p: IPt3): Pt3 => ({ x: p.x * Q, y: p.y * Q, z: p.z * Q });
