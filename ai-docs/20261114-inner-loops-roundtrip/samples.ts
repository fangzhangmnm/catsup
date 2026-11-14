// 样本：每个样本 = 一个硬表面物体（场景 + 根）。坐标单位米。
import { Kernel, type Pt3 } from "../snap/src/kernel/kernel.ts";
import { Scene, type PoolRef } from "../snap/src/scene/scene.ts";
import { applyOp } from "../snap/src/editor/ops.ts";
export type Map2 = (x: number, y: number) => Pt3;
export const FLAT: Map2 = (x, y) => ({ x, y, z: 0 });
export const SLANT: Map2 = (x, y) => ({ x: 0.6 * x + 1, y: 0.8 * x - 2, z: y + 0.5 });
const root = (s: Scene): PoolRef => ({ def: s.root, group: null });
export const K = (s: Scene): Kernel => s.brep(s.root).kernel;
const loop = (pts: [number, number][], M: Map2): [Pt3, Pt3][] => pts.map((p, i) => [M(...p), M(...pts[(i + 1) % pts.length])]);
const rect = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const draw = (s: Scene, segs: [Pt3, Pt3][], M: Map2): void => { const o = M(0, 0), a = M(1, 0), b = M(0, 1); const n = { x: (a.y - o.y) * (b.z - o.z) - (a.z - o.z) * (b.y - o.y), y: (a.z - o.z) * (b.x - o.x) - (a.x - o.x) * (b.z - o.z), z: (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x) }; applyOp(s, { op: "addEdges", at: root(s), segs, front: n }); };
const poly = (s: Scene, pts: [number, number][], M: Map2): void => draw(s, loop(pts, M), M);
const line = (s: Scene, a: [number, number], b: [number, number], M: Map2): void => draw(s, [[M(...a), M(...b)]], M);
const punch = (s: Scene, x: number, y: number, M: Map2): void => { const f = K(s).hitTest(M(x, y), 0.01).face; if (f === undefined || f === null) throw new Error(`punch: no face at ${x},${y}`); K(s).eraseFaces([f as number]); };
const circle = (cx: number, cy: number, r: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)] as [number, number]);
export interface Sample { name: string; build: (M: Map2) => Scene }
const S = (name: string, f: (s: Scene, M: Map2) => void): Sample => ({ name, build: (M) => { const s = new Scene(new Kernel()); f(s, M); return s; } });
export const SAMPLES: Sample[] = [
  S("01 墙开一扇窗", (s, M) => { poly(s, rect(0, 0, 4, 3), M); poly(s, rect(1, 1, 2, 2), M); punch(s, 1.5, 1.5, M); }),
  S("02 墙开两扇窗", (s, M) => { poly(s, rect(0, 0, 4, 3), M); poly(s, rect(1, 1, 1.8, 2), M); poly(s, rect(2.2, 1, 3, 2), M); punch(s, 1.4, 1.5, M); punch(s, 2.6, 1.5, M); }),
  S("03 洞碰到外框一个点（缝）", (s, M) => { poly(s, [[0, 0], [2, 0], [4, 0], [4, 3], [0, 3]], M); poly(s, [[2, 0], [3, 1], [1, 1]], M); punch(s, 2, 0.6, M); }),
  S("04 外框连一条线到窗框（桥）", (s, M) => { poly(s, rect(0, 0, 4, 3), M); poly(s, rect(1, 1, 2, 2), M); punch(s, 1.5, 1.5, M); line(s, [0, 0], [1, 1], M); }),
  S("05 洞里套岛", (s, M) => { poly(s, rect(0, 0, 6, 6), M); poly(s, rect(1, 1, 5, 5), M); poly(s, rect(2, 2, 4, 4), M); poly(s, rect(2.5, 2.5, 3.5, 3.5), M); punch(s, 1.5, 1.5, M); }),
  S("06 圆洞（16 边）", (s, M) => { poly(s, rect(0, 0, 4, 3), M); poly(s, circle(2, 1.5, 0.5, 16), M); punch(s, 2, 1.5, M); }),
  S("07 L 形洞", (s, M) => { poly(s, rect(0, 0, 4, 3), M); poly(s, [[1, 1], [3, 1], [3, 1.5], [1.5, 1.5], [1.5, 2.5], [1, 2.5]], M); punch(s, 1.2, 1.2, M); }),
  S("08 两个洞共用一个点", (s, M) => { poly(s, rect(0, 0, 4, 4), M); poly(s, rect(1, 1, 2, 2), M); poly(s, rect(2, 2, 3, 3), M); punch(s, 1.5, 1.5, M); punch(s, 2.5, 2.5, M); }),
  S("09 墙上画一条硬线（没有洞）", (s, M) => { poly(s, rect(0, 0, 4, 3), M); line(s, [0, 2.5], [4, 2.5], M); }),
  S("10 窗 + 窗上方一条硬线", (s, M) => { poly(s, rect(0, 0, 4, 3), M); poly(s, rect(1, 1, 2, 2), M); punch(s, 1.5, 1.5, M); line(s, [0, 2.5], [4, 2.5], M); }),
  S("11 面里一条悬着的线（一头接外框）", (s, M) => { poly(s, rect(0, 0, 4, 3), M); line(s, [0, 0], [0.5, 0.5], M); }),
  S("12 窗里留着玻璃（洞里是另一张面）", (s, M) => { poly(s, rect(0, 0, 4, 3), M); poly(s, rect(1, 1, 2, 2), M); }),
  S("13 凹的面（L 形墙，没有洞）", (s, M) => { poly(s, [[0, 0], [4, 0], [4, 1], [1, 1], [1, 3], [0, 3]], M); }),
];
