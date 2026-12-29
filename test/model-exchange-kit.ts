// test/model-exchange-kit.ts —— 模型进出的测试共用的考题。created 2026-12-29 by Claude Code（模型进出工单第 1 刀）。
import { HUB, type ExchangeMesh, type ExchangeScene, type FormatTools } from "../src/model-exchange/index.ts";
import { nodeZipCodec } from "./node-zip-codec.ts";

export const TOOLS: FormatTools = { codec: nodeZipCodec, writtenBy: "CatsUp test" };
/** 2×2 的 PNG：左上红、右上绿、左下蓝、右下白。 */
export const FOUR_COLORS = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mP4z8DAAMIM/4EAAB/uBfvxq7p3AAAAAElFTkSuQmCC"), (c) => c.charCodeAt(0));

/** 一个盒子，从 min 到 max，六张四边形、每个角有面的法向；头一张面（正面，朝 −Y）铺满整张图，别的没有位置。 */
export function box(name: string, min: readonly number[], max: readonly number[]): ExchangeMesh {
  const at = (i: number): number[] => [i & 1 ? max[0]! : min[0]!, i & 2 ? max[1]! : min[1]!, i & 4 ? max[2]! : min[2]!];
  const faces: readonly (readonly [readonly number[], readonly number[]])[] = [[[0, 1, 5, 4], [0, -1, 0]], [[1, 3, 7, 5], [1, 0, 0]], [[3, 2, 6, 7], [0, 1, 0]], [[2, 0, 4, 6], [-1, 0, 0]], [[2, 3, 1, 0], [0, 0, -1]], [[4, 5, 7, 6], [0, 0, 1]]];
  return {
    name, position: Float64Array.from([0, 1, 2, 3, 4, 5, 6, 7].flatMap(at)), faceStart: Uint32Array.from([0, 4, 8, 12, 16, 20, 24]), cornerPoint: Uint32Array.from(faces.flatMap(([ring]) => ring)),
    normal: Float32Array.from(faces.flatMap(([ring, n]) => ring.flatMap(() => n))),
    uv: Float64Array.from([0, 1, 1, 1, 1, 0, 0, 0, ...new Array<number>(40).fill(NaN)]), faceMaterial: Int32Array.from([0, -1, -1, -1, -1, -1]),
  };
}
/** 一个身子（x 0–1，y 0–2，z 0–3）和两只手：同一个网格摆两份，一份转了、放大了，一份是镜像的。 */
export function figure(): ExchangeScene {
  const c = Math.cos(0.5), s = Math.sin(0.5);
  return {
    nodes: [
      { name: "身子", parent: -1, matrix: [1, 0, 0, 10, 0, 1, 0, 0, 0, 0, 1, 0], mesh: 0 },
      { name: "左手 <L>", parent: 0, matrix: [2 * c, -s, 0, 1, 2 * s, c, 0, 0, 0, 0, 1, 2], mesh: 1 },
      { name: "右手", parent: 0, matrix: [-1, 0, 0, -0.5, 0, 1, 0, 0, 0, 0, 1, 2], mesh: 1 },
    ],
    meshes: [box("body", [0, 0, 0], [1, 2, 3]), box("hand", [0, 0, 0], [0.5, 0.25, 0.125])],
    materials: [{ name: "皮 1", image: 0, cutout: false }], images: [{ name: "皮", bytes: FOUR_COLORS, mimeType: "image/png", nearest: true }],
  };
}
export const HUB_CONVENTION = HUB;
