// experiments/20261215-paint-stroke-speed/run.mts —— 画一笔（paint.stroke）量速度、比画出来一不一样。用法和读数的规矩 = 同一个文件夹的 README.md。
// created 2026-12-15 by Claude Opus 5.5（绘制工单第 59 刀用的两份临时脚本合成一份；第 82、83 刀接着用）。
//   node run.mts frame [仓的根]    照界面的样子一帧两条 paint.stroke，每种笔大小量一帧多少毫秒
//   node run.mts hash  [仓的根]    固定种子的 240 笔随机笔触，每一笔之后打印合成好的图的哈希
// 仓的根不给 = 这个文件所在的仓。
import { apiHandOf } from "../../test/step-hand.ts";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const mode = process.argv[2], root = resolve(process.argv[3] ?? resolve(import.meta.dirname, "../.."));
if (mode !== "frame" && mode !== "hash") { console.error("node run.mts frame | hash [仓的根]"); process.exit(1); }
const load = (p: string): Promise<any> => import(pathToFileURL(resolve(root, p)).href);
await load("src/paint/kernel/test/kernel-shim.mjs");
(await load("src/paint/kernel/test/xml-shim.mjs")).installDomParserShim();
const { APIRegistry } = await load("src/systems/api/registry.ts");
const { withGeometryReadings } = await load("src/app/geometry-readings.ts");
const { PRODUCT_API_MODULES, productDocument } = await load("scripts/gen-commands.mts");
const { gid } = await load("test/document-walk-kit.ts");
const { softPaintingGraphics } = await load("test/painting-kit.ts");
const { texelOwnersOf } = await load("src/derived-data/of-document.ts");
const GRAPHICS = softPaintingGraphics(), A = gid(1), IMAGE = gid(2), STRIDE = 5;

/** 1 米的方块，细分 levels 级再应用；mirror = 再开着一个镜像；密度 = texel 每米。已经开始画。 */
function scene(levels: number, mirror: boolean, density: number): { d: any; api: any; owners: any } {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  const one = (name: string, args: object): void => { const r = api.runGesture([{ name, args }]); const said = d.lastComments?.() ?? []; if (said.some((c: any) => c.outcome === "canceled")) throw new Error(`${name}: ${JSON.stringify(said)} ${JSON.stringify(r)}`); };
  one("document.asset.add", { asset: A, type: "definitions", properties: { name: { value: "r" }, geometry_type: { value: "mesh" } } });
  one("mesh.add_primitive", { asset: A, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] });
  if (levels) { one("modifier.add", { asset: A, new_modifier: gid(50), type: "subdivision", params: { levels } }); one("modifier.apply", { asset: A, modifier: gid(50) }); }
  if (mirror) one("modifier.add", { asset: A, new_modifier: gid(51), type: "mirror", params: { axis: "x" } });
  one("paint.add_image", { asset: A, new_image: IMAGE, texel_density: density });
  return { d, api, owners: texelOwnersOf(d).of(A, "UVMap") };
}
/** 第 k 块多边形中间那一点在空间里的位置。 */
function pointOn(o: any, k: number): number[] {
  const P = o.polygonOn(o.blockFaces[k][0])!, m = P.length / 2;
  let u = 0, v = 0;
  for (let i = 0; i < m; i++) { u += P[2 * i] / m; v += P[2 * i + 1] / m; }
  return [...o.positionOn(o.blockFaces[k][0], u, v)];
}
const picture = (d: any): any => d.reader.blob(IMAGE).picture();

if (mode === "frame") {
  const DENSITY = 255, FRAMES = 14, WARM = 4;
  for (const radius of [0.05, 0.1, 0.2, 0.4]) {
    const s = scene(4, false, DENSITY), a = pointOn(s.owners, 700);
    // 笔尖贴着表面走：绕着竖轴转，每颗走半径的十分之一，再落到最近的那块多边形的中间
    const mids: number[][] = s.owners.blockFaces.map((_: unknown, k: number) => pointOn(s.owners, k));
    const onSurface = (p: number[]): number[] => mids.reduce((b, q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]) ? q : b);
    const ax = a[0] - 0.5, ay = a[1] - 0.5, turn = (0.1 * radius) / Math.hypot(ax, ay);
    const tips = (n: number, from: number): Float64Array => {
      const t = new Float64Array(n * STRIDE);
      for (let i = 0; i < n; i++) { const c = Math.cos((from + i) * turn), w = Math.sin((from + i) * turn); t.set([...onSurface([0.5 + ax * c - ay * w, 0.5 + ax * w + ay * c, a[2]]), radius, 0.7], i * STRIDE); }
      return t;
    };
    const call = (t: Float64Array, more: { unfinished?: true; tail?: Float64Array }) => ({ name: "paint.stroke", args: { asset: A, tips: t, ...more, brush: { color: [1, 0, 0], hardness: 0.3, accumulate: "max" } } });
    const ms: number[] = [];
    let texels = 0;
    apiHandOf(s.api).beginGesture("画");
    for (let k = 0; k < FRAMES; k++) {
      const frame = call(tips(2, 2 * k), { unfinished: true, tail: tips(2, 2 * k + 2) }), t0 = performance.now();
      apiHandOf(s.api).appendCall(frame);
      const t = performance.now() - t0;
      if (k >= WARM) ms.push(t);
    }
    ms.sort((x, y) => x - y);
    texels = apiHandOf(s.api).appendCall(call(new Float64Array(0), {})).cells;   // 收笔
    apiHandOf(s.api).commitGesture();
    const pic = picture(s.d);
    console.log(`半径 ${String(Math.round(radius * DENSITY)).padStart(3)} texel · paint.stroke 交回 ${String(texels).padStart(6)} 个 · 一帧中位 ${ms[ms.length >> 1].toFixed(1).padStart(6)} ms（最快 ${ms[0].toFixed(1)}，最慢 ${ms[ms.length - 1].toFixed(1)}）· ${s.owners.blockFaces.length} 张 face、画布 ${pic.width} × ${pic.height}`);
  }
} else {
  let seed = 1;
  const rnd = (): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (const [levels, mirror, density] of [[0, false, 60], [0, true, 60], [2, false, 60], [3, true, 80]] as const) {
    const s = scene(levels, mirror, density);
    console.log(`细分 ${levels} 级${mirror ? " + mirror" : ""} · ${s.owners.blockFaces.length} 块多边形`);
    for (let t = 0; t < 60; t++) {
      const n = 1 + Math.floor(rnd() * 6), tips = new Float64Array(n * STRIDE), a = pointOn(s.owners, Math.floor(rnd() * s.owners.blockFaces.length));
      for (let i = 0; i < n; i++) tips.set([a[0] + i * 0.05 * rnd(), a[1] + i * 0.05 * rnd(), a[2], 0.02 + rnd() * 0.4, 0.2 + rnd() * 0.8], i * STRIDE);
      const brush = { color: [rnd(), rnd(), rnd()], hardness: rnd(), accumulate: rnd() < 0.5 ? "max" : "over", pixel: rnd() < 0.4, erase: rnd() < 0.15 };
      s.api.runGesture([{ name: "paint.stroke", args: { asset: A, tips, brush } }]);
      const p = picture(s.d);
      console.log(`${t} ${brush.accumulate}${brush.pixel ? " 像素笔" : ""}${brush.erase ? " 橡皮" : ""} ${createHash("sha1").update(p.rgba).digest("hex").slice(0, 12)}`);
    }
  }
}
