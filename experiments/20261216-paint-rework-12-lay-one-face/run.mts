// experiments/20261216-paint-rework-12-lay-one-face/run.mts —— 大画布上往一张没有位置的面上落笔：那一条 paint.stroke（铺面、清 texel、算笔迹缓冲）多少毫秒（绘制返工工单第 12、15 刀）。
// created 2026-12-16 by Claude Opus 5.5。Node 里跑，笔迹缓冲 = CPU 的那一份；撑画布时显卡那一对图的代价看 ../20261216-paint-rework-4-graphics。
//   node run.mts [仓的根] [--ahead]      仓的根不给 = 这个文件所在的仓；--ahead = 先照进绘制模式那样备好（第 17 刀）
// 场景：1 米的方块细分 4 级（1536 张面）、每米 2500 格，已经开始画；旁边再添 12 个 5 厘米的小方块（72 张没有位置的面），一张一张地画。
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const root = resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? resolve(import.meta.dirname, "../.."));
const load = (p: string): Promise<any> => import(pathToFileURL(resolve(root, p)).href);
await load("src/paint/kernel/test/kernel-shim.mjs");
(await load("src/paint/kernel/test/xml-shim.mjs")).installDomParserShim();
const { APIRegistry } = await load("src/systems/api/registry.ts");
const { withGeometryReadings } = await load("src/app/geometry-readings.ts");
const { PRODUCT_API_MODULES, productDocument } = await load("scripts/gen-commands.mts");
const { gid } = await load("test/document-walk-kit.ts");
const { softPaintingGraphics } = await load("test/painting-kit.ts");
const { apiHandOf } = await load("test/step-hand.ts");
const GRAPHICS = softPaintingGraphics(), A = gid(1), IMAGE = gid(2), BOXES = 12, SIDE = 0.05;
const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
const one = (name: string, args: object): void => { api.runGesture([{ name, args }]); };
one("document.asset.add", { asset: A, type: "definitions", properties: { name: { value: "r" }, geometry_type: { value: "mesh" } } });
one("mesh.add_primitive", { asset: A, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] });
one("modifier.add", { asset: A, new_modifier: gid(50), type: "subdivision", params: { levels: 4 } });
one("modifier.apply", { asset: A, modifier: gid(50) });
one("paint.add_image", { asset: A, new_image: IMAGE, texel_density: 2500 });
for (let i = 0; i < BOXES; i++) one("mesh.add_primitive", { asset: A, kind: "box", frame: { o: [2 + 0.2 * i, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [SIDE, SIDE, SIDE] });
const size = (): { width: number; height: number } => { const s = d.reader.blob(IMAGE).size(); return { width: s.width, height: s.height }; };
const first = size(), brush = { color: [1, 0, 0], hardness: 0.3, accumulate: "max" }, same: number[] = [], grew: number[] = [];
if (process.argv.includes("--ahead")) {   // 第 17 刀：手上先没有「每一格归谁」，进绘制模式那一下算好
  const { texelOwnersOf } = await load("src/derived-data/of-document.ts"), { prepareToPaint, paintTargetState } = await load("src/systems/paint/index.ts");
  texelOwnersOf(d).releaseUnless(() => false);
  const t0 = performance.now(); prepareToPaint(d, { asset: A, uv: paintTargetState(d.reader, A, "color").uv, image: IMAGE });
  console.log(`进绘制模式那一下 ${(performance.now() - t0).toFixed(1)} ms`);
}
apiHandOf(api).beginGesture("lay");
let opening = 0;
for (let i = 0; i < BOXES; i++) for (const c of [[0.5, 0.5, 0], [0.5, 0.5, 1], [0.5, 0, 0.5], [0.5, 1, 0.5], [0, 0.5, 0.5], [1, 0.5, 0.5]]) {
  const was = size(), tips = Float64Array.from([2 + 0.2 * i + (c[0] - 0.5) * SIDE, (c[1] - 0.5) * SIDE, c[2] * SIDE, 0.004, 0.8]), t0 = performance.now();
  apiHandOf(api).appendCall({ name: "paint.stroke", args: { asset: A, tips, unfinished: true, brush } });
  const ms = performance.now() - t0, now = size();
  if (!opening) opening = ms; else (now.width !== was.width || now.height !== was.height ? grew : same).push(ms);
}
const last = size();
apiHandOf(api).appendCall({ name: "paint.stroke", args: { asset: A, tips: new Float64Array(0), brush } });
apiHandOf(api).commitGesture();
const say = (xs: number[]): string => { xs.sort((a, b) => a - b); return xs.length ? `${xs.length} 次，中位 ${xs[xs.length >> 1].toFixed(1)} ms（最快 ${xs[0].toFixed(1)}，最慢 ${xs[xs.length - 1].toFixed(1)}）` : "0 次"; };
console.log(`画布 ${first.width}×${first.height} → ${last.width}×${last.height}；第一张 ${opening.toFixed(1)} ms；没撑画布 ${say(same)}；撑了画布 ${say(grew)}`);
