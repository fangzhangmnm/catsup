// src/utilities/exact-math/lattice.ts —— 格点整数的点。精确判定（predicates.ts、predicates3d.ts、distance.ts）只收这种点。
// 坐标是 float64 里的整数，|坐标| ≤ 2^52：任意两个坐标的差都精确（定义页 N22）。一格多长由叫的人定，小库不管单位。
// 从老内核 src/kernel/exact/lattice.ts 搬来，moved 2026-12-23 by Claude Code（BRep 工单第 28 刀）。
export interface IPt2 { readonly x: number; readonly y: number; }
export interface IPt3 { readonly x: number; readonly y: number; readonly z: number; }
