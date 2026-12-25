// test/face-boxes-kit.ts —— 面包围盒的笨办法（BRep 工单第 34 刀）。created 2026-12-25 by Claude Code。不叫 .test.ts。
// 笨办法 = 从存着的表逐张面绕外圈一趟、逐张比闭盒，不读 src/ 里的盒和树。test/face-boxes.test.ts 和 test/planar-brep-base-walk.test.ts 共用。
import { eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import { faceBoxesOf } from "../src/derived-data/of-document.ts";

export type P3 = readonly [number, number, number];
export type Box = readonly [P3, P3];
const J = (v: unknown): string => JSON.stringify(v);
export const up = (xs: Iterable<number>): number[] => [...xs].sort((a, b) => a - b);

/** 每张活面的盒：外圈各角的点逐轴最小、最大。 */
export function boxesInTables(d: Document, g: string): Map<number, Box> {
  const x = d.reader.table(g, "point")!.column("position"), C = d.reader.table(g, "corner")!, F = d.reader.table(g, "face")!, cp = C.column("point"), cn = C.column("next"), first = F.column("corner"), out = new Map<number, Box>();
  for (let f = 0; f < F.end; f++) if (F.alive(f)) {
    const ring: number[] = [];
    for (let c = first[f]; !ring.includes(c); c = cn[c]) ring.push(c);
    const side = (pick: (...v: number[]) => number): P3 => [0, 1, 2].map((k) => ring.map((c) => x[3 * cp[c] + k]).reduce((a, b) => pick(a, b))) as unknown as P3;
    out.set(f, [side(Math.min), side(Math.max)]);
  }
  return out;
}
const meet = (a: Box, b: Box): boolean => [0, 1, 2].every((k) => a[0][k] <= b[1][k] && b[0][k] <= a[1][k]);
const EXACT = 2 ** 24;
/** 问一次，留着的和从头算的都和笨办法比：一张不漏、不重；整数、±2²⁴ 以内一张不多。交回真的有几张。 */
export function askFaces(d: Document, g: string, box: Box, at: string): number {
  const all = boxesInTables(d, g), want = up([...all].filter(([, b]) => meet(b, box)).map(([f]) => f)), faces = faceBoxesOf(d);
  const exact = (b: Box): boolean => b.flat().every((v) => Number.isInteger(v) && Math.abs(v) <= EXACT);
  for (const [name, x] of [["留着的", faces.get(g)], ["从头算的", faces.fromScratch(g)]] as const) {
    const got = [...x.intersecting(...box)];
    eq(new Set(got).size, got.length, `${at}：${name}有重的`);
    eq(J(want.filter((f) => !got.includes(f))), "[]", `${at}：${name}漏了，盒 ${J(box)}`);
    for (const f of got) assert(all.has(f), `${at}：${name}交回了不活的面 ${f}`);
    if (exact(box) && [...all.values()].every(exact)) eq(J(up(got)), J(want), `${at}：${name}多了，盒 ${J(box)}`);
  }
  return want.length;
}
/** 留着的和从头算的两张照片一样、树没毛病、补的时候没抛过。 */
export function facesAgree(d: Document, at: string): void {
  const faces = faceBoxesOf(d), kept = faces.snapshot() as Record<string, { problem: string | null; faces: number[]; boxes: number[][] }>, scratch = faces.scratch() as typeof kept;
  for (const [g, k] of Object.entries(kept)) {
    eq(k.problem, null, at);
    eq(J(k.faces), J(scratch[g].faces), `${at}：树里的面`);
    k.boxes.forEach((b, i) => { eq(J(b), J(scratch[g].boxes[i]), `${at}：面 ${k.faces[i]} 的盒`); });
  }
  eq(faces.fault, null, `${at}：补的时候抛过`);
}
/** 随机问一个盒：贴着一张面的盒的一个角、从一张面里面取一点，或者随便一块。 */
export function someBox(d: Document, g: string, rnd: () => number): Box {
  const boxes = [...boxesInTables(d, g).values()], int = (n: number): number => Math.floor(rnd() * n);
  if (!boxes.length) return [[0, 0, 0], [100, 100, 100]];
  const b = boxes[int(boxes.length)], kind = rnd();
  const at = [0, 1, 2].map((k) => (kind < 0.4 ? b[int(2)][k] : Math.round(b[0][k] + rnd() * (b[1][k] - b[0][k]))));
  if (kind < 0.7) { const h = [0, 1, 5][int(3)], off = at.map(() => int(3) - 1); return [at.map((x, k) => x + off[k] - h) as unknown as P3, at.map((x, k) => x + off[k] + h) as unknown as P3]; }
  const other = boxes[int(boxes.length)][int(2)];
  return [at.map((x, k) => Math.min(x, other[k])) as unknown as P3, at.map((x, k) => Math.max(x, other[k])) as unknown as P3];
}
