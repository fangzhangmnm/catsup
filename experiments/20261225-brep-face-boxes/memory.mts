// experiments/20261225-brep-face-boxes/memory.mts —— 同一批作品，面包围盒开和不开差多少内存（BRep 工单第 34 刀；提案第四节末尾要求施工收工补报）。
// created 2026-12-25 by Claude Code。跑：node experiments/20261225-brep-face-boxes/memory.mts（数 = 同目录 result.txt）
// 每份作品开和不开各起一个进程，做同样的几下，每一处相减：撤销历史、作品自己两边一样，减掉了。
// 数组 = arrayBuffers，对象 = heapUsed，都是回收到数组的数不再变之后读的。「这一下当中」不回收，读的是从动手到问完一共分配了多少，是峰值的上界；当中自己回收过的读不出来，照实写。
// 文档照产品的样子建（开发检查关着），面用 planar-brep 底座的原子写。不量时间。
import { execFileSync } from "node:child_process";
import { GCProfiler } from "node:v8";
import { withGeometryReadings } from "../../src/app/geometry-readings.ts";
import { faceBoxesOf, releaseGeometryDerivedData } from "../../src/derived-data/of-document.ts";
import { createDocument, STANDARD_REGISTRATIONS, STANDARD_TYPES, STANDARD_UNSTAMPED, type Document } from "../../src/document-model/document/index.ts";
import { writePlanarBrep, type PlanarBrepWrite } from "../../src/systems/planar-brep/index.ts";

const gc = (): void => { (globalThis as { gc?: () => void }).gc!(); };
const memory = (): { arrays: number; objects: number } => { const m = process.memoryUsage(); return { arrays: m.arrayBuffers, objects: m.heapUsed }; };
/** 数组的回收在后台线程里做完：每回收一次等一下，连着三次数组的数一样才算。 */
const settled = (): { arrays: number; objects: number } => {
  for (let same = 0, last = -1, i = 0; same < 3 && i < 60; i++) { gc(); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15); const { arrays } = memory(); same = arrays === last ? same + 1 : 0; last = arrays; }
  return memory();
};
const id = (n: number): string => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
type P = readonly [number, number, number];

function document(definitions: number): Document {
  let n = 0;
  const d = withGeometryReadings(createDocument({ types: STANDARD_TYPES, sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: STANDARD_REGISTRATIONS, unstamped: STANDARD_UNSTAMPED }));
  d.runGesture(Array.from({ length: definitions }, (_, i) => ({ name: "document.asset.add", args: { asset: id(i), type: "definitions", properties: { geometry_type: { value: "planar_brep" } } } })));
  return d;
}
const segment = <T>(d: Document, g: number, program: (w: PlanarBrepWrite) => T): T => {
  const hand = d.beginGesture("x");
  const out = hand.runOpen([id(g)], (t) => program(writePlanarBrep(d.reader, t, id(g))));
  hand.commit();
  return out;
};
/** 一批位置、一批面（位置的序号）：点、边、圈一次写齐。holes = 面的序号 → 它的洞。 */
function write(w: PlanarBrepWrite, points: readonly P[], faces: readonly (readonly number[])[], holes: ReadonlyMap<number, readonly (readonly number[])[]> = new Map()): void {
  const first = w.addPoints(points.flat(), -1), seen = new Set<number>(), pairs: number[] = [];
  for (const ring of [...faces, ...[...holes.values()].flat()]) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], k = Math.min(a, b) * points.length + Math.max(a, b); if (!seen.has(k)) { seen.add(k); pairs.push(first + a, first + b); } });
  w.addEdges(pairs);
  const loop = (ring: readonly number[]) => ({ corners: ring.map((p) => ({ point: first + p })) });
  w.setLoops(faces.map((ring, i) => ({ face: -1, outer: loop(ring), holes: (holes.get(i) ?? []).map((h) => ({ hole: -1, loop: loop(h) })), plane: [points[ring[0]], points[ring[1]], points[ring[2]]], frontClockwise: false })));
}
const cube = (x: number, y: number, z: number): P[] => Array.from({ length: 8 }, (_, c) => [x + (c & 1) * 1e6, y + ((c >> 1) & 1) * 1e6, z + (c >> 2) * 1e6] as const);
const SIDES = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
function cubes(w: PlanarBrepWrite, n: number): void {
  const side = Math.ceil(Math.cbrt(n)), points: P[] = [], faces: number[][] = [];
  for (let i = 0; i < n; i++) { const at = points.length; points.push(...cube((i % side) * 1.5e6, (Math.floor(i / side) % side) * 1.5e6, Math.floor(i / side / side) * 1.5e6)); for (const s of SIDES) faces.push(s.map((c) => at + c)); }
  write(w, points, faces);
}
function sheet(w: PlanarBrepWrite, n: number): void {
  const side = Math.round(Math.sqrt(n)), points: P[] = [], faces: number[][] = [];
  for (let j = 0; j <= side; j++) for (let i = 0; i <= side; i++) points.push([20_000 * i, 20_000 * j, Math.round(300_000 * Math.sin(i / 9) * Math.cos(j / 7))]);
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) { const a = j * (side + 1) + i; faces.push([a, a + 1, a + side + 2, a + side + 1]); }
  write(w, points, faces);
}
/** 一堵墙开 n 扇窗，每扇窗里一张玻璃。 */
function windows(w: PlanarBrepWrite, n: number): void {
  const side = Math.ceil(Math.sqrt(n)), points: P[] = [[0, 0, 0], [2e6 * side, 0, 0], [2e6 * side, 2e6 * side, 0], [0, 2e6 * side, 0]], panes: number[][] = [];
  for (let i = 0; i < n; i++) { const x = 2e6 * (i % side) + 5e5, y = 2e6 * Math.floor(i / side) + 5e5, at = points.length; points.push([x, y, 0], [x + 1e6, y, 0], [x + 1e6, y + 1e6, 0], [x, y + 1e6, 0]); panes.push([at, at + 1, at + 2, at + 3]); }
  write(w, points, [[0, 1, 2, 3], ...panes], new Map([[0, panes]]));
}

const WORKS: readonly (readonly [string, number, (w: PlanarBrepWrite) => void])[] = [
  ["稠密：散的方盒子，9,996 张面", 1, (w) => cubes(w, 1666)],
  ["稠密：散的方盒子，99,996 张面", 1, (w) => cubes(w, 16666)],
  ["稠密：一片起伏的四边形，99,856 张面", 1, (w) => sheet(w, 99_856)],
  ["一堵墙开 10,000 扇窗、每扇一张玻璃", 1, (w) => windows(w, 10_000)],
  ["很多小定义：2,000 个，各一个方盒子，共 12,000 张面", 2000, (w) => write(w, cube(0, 0, 0), SIDES)],
];

type Reading = { readonly arrays: number; readonly objects: number };
/** 一个进程里：建一份作品，照样走几下，每一处读一次。 */
function measure(work: number, open: boolean): { faces: number; bytes: number; readings: Record<string, Reading> } {
  const [, definitions, make] = WORKS[work], ids = Array.from({ length: definitions }, (_, i) => i), readings: Record<string, Reading> = {};
  const empty = settled(), d = document(definitions);
  for (const g of ids) segment(d, g, make);
  const own = settled(), ask = (): void => { if (open) for (const g of ids) faceBoxesOf(d).get(id(g)); };
  readings["作品自己"] = { arrays: own.arrays - empty.arrays, objects: own.objects - empty.objects };
  const read = (at: string): void => { readings[at] = settled(); };
  ask(); read("开了");
  const edit = (what: string, program: () => void): void => {
    const was = settled(), watch = new GCProfiler();
    watch.start(); program(); ask();
    const now = memory();
    if (!watch.stop().statistics.length) readings[`${what}，这一下当中`] = { arrays: now.arrays - was.arrays, objects: now.objects - was.objects };
    read(`${what}，之后`);
    d.undo(); ask(); read(`${what}，撤销之后`);
  };
  edit("挪一个点", () => { segment(d, 0, (w) => { w.movePoints([1], [1_100_000, 7, 7]); }); });
  edit("整份挪", () => { for (const g of ids) segment(d, g, (w) => { const all = Array.from({ length: w.end("point") }, (_, i) => i); w.movePoints(all, all.flatMap((p) => { const [x, y, z] = w.position(p); return [x + 3, y, z]; })); }); });
  if (open) faceBoxesOf(d).rebuild();
  ask(); read("整份重建之后");
  const bytes = open ? ids.reduce((n, g) => n + faceBoxesOf(d).measure(id(g)).bytes, 0) : 0;
  releaseGeometryDerivedData(d, () => false); read("放掉之后");
  return { faces: ids.reduce((n, g) => n + d.reader.table(id(g), "face")!.count, 0), bytes, readings };
}
/** 稀疏：一步当中删掉九成，行号还占着；落定时填洞。 */
function sparse(): void {
  console.log("\n稀疏：99,996 张面删掉九成（只列盒和树的数组）");
  const d = document(1), g = id(0);
  segment(d, 0, (w) => cubes(w, 16666));
  const boxes = faceBoxesOf(d), say = (at: string): void => { const t = d.reader.table(g, "face")!; console.log(`  ${at}：${kb(boxes.measure(g).bytes)} KB（活 ${t.count}，行号到 ${t.end}）`); };
  say("删之前");
  const hand = d.beginGesture("x");
  for (let k = 0; k < 9; k++) {   // 一次删一成，每次都问：逐张补，不走整份重建
    hand.runOpen([g], (t) => { const w = writePlanarBrep(d.reader, t, g); w.setLoops([], Array.from({ length: 99_996 }, (_, f) => f).filter((f) => f % 10 === k && w.alive("face", f))); });
    boxes.get(g);
  }
  say("一成一成删完，洞还在"); hand.commit(); say("落定、填了洞"); boxes.rebuild(); say("整份重建之后");
}
const kb = (x: number): string => { const v = x / 1e3, t = Math.abs(v) < 10 ? v.toFixed(1) : String(Math.round(v)); return t.replace(/\B(?=(\d{3})+$)/g, ","); };

const [, , mode, which] = process.argv;
if (mode === "on" || mode === "off") console.log(JSON.stringify(measure(Number(which), mode === "on")));
else {
  const run = (m: string, i: number): ReturnType<typeof measure> => JSON.parse(execFileSync(process.execPath, ["--expose-gc", "--max-semi-space-size=512", process.argv[1], m, String(i)], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }));
  console.log("面包围盒开着比不开多占多少。除了「作品自己」，每一行都是开着的减不开的。KB = 1000 字节。");
  WORKS.forEach(([name], i) => {
    const off = run("off", i), on = run("on", i), own = off.readings["作品自己"];
    console.log(`\n${name}\n  作品自己：数组 ${kb(own.arrays)} KB，对象 ${kb(own.objects)} KB\n  盒和树的数组照 byteLength 加起来 ${kb(on.bytes)} KB，每张面 ${(on.bytes / on.faces).toFixed(0)} 字节`);
    for (const what of ["开了", ...["挪一个点", "整份挪"].flatMap((e) => ["这一下当中", "之后", "撤销之后"].map((x) => `${e}，${x}`)), "整份重建之后", "放掉之后"]) if (!on.readings[what] || !off.readings[what]) console.log(`  ${what}：读不出（当中回收过）`);
    else console.log(`  ${what}：数组 ${kb(on.readings[what].arrays - off.readings[what].arrays)} KB，对象 ${kb(on.readings[what].objects - off.readings[what].objects)} KB`);
  });
  sparse();
}
