// test/paint-86-sampling.test.ts —— 绘制工单第 86 刀：写和看对得上——像素笔点在哪一格，画上的就是那一格。
// created 2026-12-15 by Claude Opus 5.5。开发时用的测试（Node，画画内核自带的软件的显卡接口）。
//   看到的那一格 = 落点的 uv 往下取整（渲染引擎 face-base.ts 的取法）；对照从产品的落点、合成好的图里读，不手写期望值。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import type { Document } from "../src/document-model/document/index.ts";
import { APIRegistry } from "../src/systems/api/index.ts";
import { sampleImageColor, surfaceUvAt } from "../src/systems/paint/index.ts";
import { finalSurfaceHit } from "../src/derived-data/final-surface-hit/index.ts";
import { Painting } from "../src/paint-blob/painting.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";

const ROOT = gid(1), IMAGE = gid(2), N = 8, GRAPHICS = softPaintingGraphics();
function scene(): { d: Document; api: APIRegistry } {
  const d = withGeometryReadings(productDocument([], () => GRAPHICS)), api = new APIRegistry(d, PRODUCT_API_MODULES);
  api.runGesture([
    { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
    { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
  ]);
  api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: N } }]);
  api.runGesture([{ name: "paint.set_background", args: { asset: ROOT, visible: false } }]);
  return { d, api };
}
const painted = (d: Document): string[] => { const p = (d.reader.blob(IMAGE) as Painting).picture()!, out: string[] = []; for (let i = 0; i < p.width * p.height; i++) if (p.rgba[4 * i + 3]) out.push(`${i % p.width},${Math.floor(i / p.width)}`); return out; };

describe("绘制工单第 86 刀：写和看对得上", () => {
  it("1 个 texel 的像素笔点一下：画上的正好是看到的那一格（含一格的四个角附近）", () => {
    const { d, api } = scene();
    let shots = 0; const bad: string[] = [];
    for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) {
      const x = -0.44 + i * 0.0637, y = -0.44 + j * 0.0651;
      const hit = finalSurfaceHit(d, ROOT, { origin: [x, y, 5], dir: [0, 0, -1] })!, uv = surfaceUvAt(d, ROOT, "UVMap", hit);
      assert(!!uv, "落点有 uv");
      api.runGesture([{ name: "paint.stroke", args: { asset: ROOT, tips: Float64Array.from([...hit.at, 0.5 / N, 1]), brush: { color: [1, 0, 0], hardness: 1, accumulate: "max", pixel: true } } }]);
      const got = painted(d).join(" "), want = `${Math.floor(uv![0])},${Math.floor(uv![1])}`;
      if (got !== want) bad.push(`[${uv!.map((v) => v.toFixed(2))}] → ${got || "什么都没画"}`);
      if (got) d.undo();
      shots++;
    }
    eq(bad.length, 0, `${bad.length} / ${shots} 下不对：${bad.slice(0, 4).join("；")}`);
  });
});
