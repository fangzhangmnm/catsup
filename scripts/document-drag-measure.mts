// scripts/document-drag-measure.mts —— 量经 document 拖动的那条路（大刀第三十二刀之后的小刀；不进 npm test，数写进施工记录，代价是指导意见）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。施工单 ai-docs/20261121-big-knife-workorder.md「第三十二刀之后的小刀」第 1 条。
// 全程经 document 的口：造一样东西，document.asset.add_attribute 建 point.position，document.asset.add_elements 加 N 行。
// beginGesture → appendCommand(document.asset.set_attribute_values, 全部行) → 每帧 modifyPreviousCommand(同一条，换一组值) + publishFrame() → commitGesture → undo。
// 用底层命令不用 mesh.transform_points：只有点的表 lib/mesh 认不出；这里量的是容器和手势这条路的底价。
// 每帧拆三截：退回记号（手势的 backTo）、重跑这一条（手势的 run；modifyPreviousCommand 里余下的一点算进这一截）、发一帧（publishFrame）。
//   拆法：这个脚本自己包一层 src/document-model/undo 的 Gestures.begin 交出来的手势，给 backTo / run 计时（只在这个脚本里，产品代码不动）。
// 参数默认交 Float64Array / Int32Array（拖动的工具该交的样子：手势记参数时整块抄一份）；第三个参数写 plain = 交普通的数的清单（记参数时一个一个查、一个一个抄，慢很多，只当对照）。
// 用法：node scripts/document-drag-measure.mts [行数=10000] [帧数=60] [typed|plain]
import { handOf } from "../test/step-hand.ts";
import { createDocument, STANDARD_REGISTRATIONS } from "../src/document-model/document/index.ts";
import * as U from "../src/document-model/undo/index.ts";

const N = Number(process.argv[2] ?? 10_000), FRAMES = Number(process.argv[3] ?? 60), WARM = 5, PLAIN = process.argv[4] === "plain";
const G = "00000000-0000-4000-8000-000000000001";
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

let tBack = 0, tRun = 0;
const begin = U.Gestures.prototype.begin;
U.Gestures.prototype.begin = function (this: U.Gestures<unknown>, opts) {
  const g = begin.call(this, opts) as U.Gesture & { backTo(k: number): void; run(c: U.Call): unknown };
  const back = g.backTo.bind(g), run = g.run.bind(g);
  Object.defineProperty(g, "backTo", { value: (k: number) => { const t = performance.now(); try { return back(k); } finally { tBack += performance.now() - t; } } });
  Object.defineProperty(g, "run", { value: (c: U.Call) => { const t = performance.now(); try { return run(c); } finally { tRun += performance.now() - t; } } });
  return g;
};

let n = 0;
const d = createDocument({ sources: { mintEtag: () => `e${++n}`, now: () => `t${n}` }, registrations: STANDARD_REGISTRATIONS }, { conventions: {}, writtenBy: "document-drag-measure" });
d.runGesture([{ name: "document.asset.add", args: { asset: G, type: "definitions", properties: { name: { value: "points" } } } }]);
d.runGesture([{ name: "document.asset.add_attribute", args: { asset: G, domain: "point", spec: { name: "position", type: "generic_float", tuple_size: 3 } } }]);
const s0 = performance.now();
d.runGesture([{ name: "document.asset.add_elements", args: { asset: G, domain: "point", count: N, values: { position: new Array<number>(3 * N).fill(0) } } }]);
const addMs = performance.now() - s0;
const rows: Int32Array | number[] = PLAIN ? Array.from({ length: N }, (_, i) => i) : Int32Array.from({ length: N }, (_, i) => i);
const values = (f: number): Float64Array | number[] => { const v = PLAIN ? new Array<number>(3 * N) : new Float64Array(3 * N); for (let i = 0; i < N; i++) { v[3 * i] = 0.001 * (f + 1); v[3 * i + 1] = i; v[3 * i + 2] = 0; } return v; };
const args = (f: number) => ({ guid: G, domain: "point", name: "position", rows, values: values(f) }) as never;

handOf(d).beginGesture("drag");
handOf(d).appendCommand("document.asset.set_attribute_values", args(0));
const back: number[] = [], rerun: number[] = [], pub: number[] = [], all: number[] = [];
for (let f = 1; f <= FRAMES + WARM; f++) {
  const a = args(f);
  tBack = 0; tRun = 0;
  const t0 = performance.now();
  handOf(d).rollbackToMark(0); handOf(d).appendCommand("document.asset.set_attribute_values", a);   // modifyPreviousCommand 2026-12-15 退役（手势工单）
  const t1 = performance.now();
  handOf(d).publishFrame();
  const t2 = performance.now();
  if (f <= WARM) continue;
  if (tRun === 0) throw new Error("document-drag-measure: the wrapped run was never called (the split is wrong)");
  back.push(tBack); rerun.push(t1 - t0 - tBack); pub.push(t2 - t1); all.push(t2 - t0);
}
const c0 = performance.now(); const got = handOf(d).commitGesture(); const c1 = performance.now(); d.undo(); const c2 = performance.now();
if (got !== "committed") throw new Error(`document-drag-measure: commitGesture said ${got}`);
const p = d.reader.table(G, "point")!.column("position");
if (p[0] !== 0) throw new Error("document-drag-measure: undo did not bring the first row back to 0");
console.log(`node ${process.version}；${N} 行 point.position（f64 宽 3）；参数交${PLAIN ? "普通的数的清单" : " Float64Array / Int32Array"}；${FRAMES} 帧（前 ${WARM} 帧热身不算）；加 ${N} 行 ${addMs.toFixed(1)} ms`);
console.log(`  每帧中位数：退回记号 ${med(back).toFixed(2)} ms / 重跑这一条 ${med(rerun).toFixed(2)} ms / 发一帧 ${med(pub).toFixed(2)} ms / 合计 ${med(all).toFixed(2)} ms`);
console.log(`  落定一次 ${(c1 - c0).toFixed(2)} ms；撤销一次 ${(c2 - c1).toFixed(2)} ms`);
