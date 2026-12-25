// test/planar-brep-samples.ts —— 手写的几份合定义的 planar-brep，各占定义里的一种情形。不叫 .test.ts。
// created 2026-12-25 by Claude Code（BRep 工单第 32 刀）。自检、比较、和老内核对标、乱走的测试共用；后面的刀可以拿来当起点。
import type { Grid } from "../src/systems/planar-brep/index.ts";
import { sketch, type Brep, type SketchFace } from "./planar-brep-shape.ts";

/** 单位：100 格 = 0.1 毫米。 */
const on = (x: number, y: number, z = 0): Grid => [100 * x, 100 * y, 100 * z];
const box = (letters: string, [x, y, z]: readonly [number, number, number], [a, b, c]: readonly [number, number, number]): Record<string, Grid> =>
  Object.fromEntries([[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0], [0, 0, c], [a, 0, c], [a, b, c], [0, b, c]].map(([i, j, k], n) => [letters[n], on(x + i, y + j, z + k)]));
/** 六张面都朝外。 */
const sides = (l: string): SketchFace[] => ["3210", "4567", "0154", "1265", "2376", "3047"].map((f) => ({ outer: [...f].map((i) => l[+i]).join("") }));
const square = { A: on(0, 0), B: on(100, 0), C: on(100, 100), D: on(0, 100) };
const window = { E: on(30, 30), F: on(60, 30), G: on(60, 60), H: on(30, 60) };

export const SAMPLES: Readonly<Record<string, Brep>> = {
  "一条线": sketch({ A: on(0, 0), B: on(5, 3, 2) }, [], ["AB"]),
  "方盒": sketch(box("ABCDEFGH", [0, 0, 0], [40, 30, 20]), sides("ABCDEFGH")),
  "方盒少一张面": sketch(box("ABCDEFGH", [0, 0, 0], [40, 30, 20]), sides("ABCDEFGH").slice(1)),
  "窗，洞里另有一张面": sketch({ ...square, ...window }, [{ outer: "ABCD", holes: ["HGFE"] }, { outer: "EFGH", clockwise: true }]),
  "窗，洞里空着；面反着存": sketch({ ...square, ...window }, [{ outer: "DCBA", holes: ["EFGH"], clockwise: true }]),
  "洞里的岛里又有洞": sketch({ ...square, ...window, I: on(40, 40), J: on(50, 40), K: on(50, 50), L: on(40, 50) }, [{ outer: "ABCD", holes: ["HGFE"] }, { outer: "EFGH", holes: ["LKJI"] }]),
  "桥：来回各走一次": sketch({ ...square, ...window }, [{ outer: "ABCDAEHGFE" }]),
  "两个洞中间搭着桥": sketch({ ...square, E: on(20, 20), F: on(40, 20), G: on(30, 40), H: on(60, 60), I: on(80, 60), J: on(70, 80) }, [{ outer: "ABCD", holes: ["EGHJIHGF"] }]),
  "缝：洞贴着外圈的一个角": sketch({ ...square, E: on(30, 60), F: on(60, 30) }, [{ outer: "ABCDAEF" }]),
  "缝：两个洞共一个点": sketch({ ...square, E: on(50, 50), F: on(20, 60), G: on(20, 40), H: on(80, 40), I: on(80, 60) }, [{ outer: "ABCD", holes: ["EGFEIH"] }]),
  "面里有悬着的线，窗里也有一条": sketch({ ...square, ...window, I: on(10, 10), J: on(20, 10), K: on(20, 20), L: on(45, 45), M: on(45, 50) }, [{ outer: "ABCD", holes: ["HGFE"] }], ["IJ", "JK", "LM", "AI"]),
  "凹的面，三张面共一条边": sketch({ A: on(0, 0), B: on(90, 0), C: on(90, 90), D: on(60, 90), E: on(60, 30), F: on(0, 30), G: on(90, 0, 50), H: on(90, 90, 50), I: on(150, 0), J: on(150, 90) }, ["ABCDEF", "BCHG", "BIJC"]),
  "斜着的平面，点不全在平面上": sketch({ A: [0, 0, 0], B: [3000, -3000, 4], C: [6000, 0, -4003], D: [3000, 3000, -4001] }, [{ outer: "ABCD", plane: [[0, 0, 0], [3000, -3000, 0], [3000, 0, -2000]] }]),
  "同一条线上两张不共面的面，平面值不是边定的": sketch({ A: on(0, 0), B: on(50, 0), C: on(50, 50), D: on(0, 50), E: on(50, 0, 40), F: on(0, 0, 40) }, [{ outer: "ABCD", plane: [[0, 0, 5], [700, 0, 5], [0, 900, 5]] }, "ABEF"]),
  "两组同位，散几何也同位；标记": sketch(
    { A: on(0, 0), B: on(50, 0), C: on(0, 50), D: on(0, 0), E: on(50, 0), F: on(0, 50), G: on(0, 0), H: on(50, 0), I: on(0, 50) },
    ["ABC", { outer: "DEF", marks: ["hidden"] }, "GHI"], [], ["DEF", "GHI"], { AB: ["smooth"], EF: ["hidden", "smooth"], GH: ["auxiliary"] }),
};
export const EVERY_SAMPLE = Object.entries(SAMPLES);
