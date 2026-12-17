// test/texel-range.test.ts —— texel 的映射第 1 刀的验收：取格 = 整数夹，显示和笔对同一点取到同一格。
// created 2026-12-16 by Claude Opus 5.5。开发时用的测试（Node）。定义 = ai-docs/20261216-render-correctness-and-precision.md 第四节丙。
//   显示那一头 = 交给渲染引擎的几何上的 uv、texels 两个属性，照 face-base.ts 的 faceTexel() 同一句算（uv 走 32 位小数）；笔那一头 = surfaceTexelAt。
import "../src/paint/kernel/test/kernel-shim.mjs";
import { describe, it, eq, assert } from "./runner.mjs";
import { texelInRange, triangleTexelRange } from "../src/utilities/texel-range/index.ts";
import { APIRegistry } from "../src/systems/api/index.ts";
import { surfaceTexelAt } from "../src/systems/paint/index.ts";
import { finalTriMeshOf } from "../src/derived-data/of-document.ts";
import type { FinalSurfaceHit } from "../src/derived-data/final-surface-hit/index.ts";
import { AssetSceneSource } from "../src/workpiece-view/scene-source.ts";
import { withGeometryReadings } from "../src/app/geometry-readings.ts";
import { PRODUCT_API_MODULES, productDocument } from "../scripts/gen-commands.mts";
import { gid } from "./document-walk-kit.ts";
import { softPaintingGraphics } from "./painting-kit.ts";
import { layoutScreen, onPage, type ScreenSpec } from "../src/minccino/screen-layout.ts";

describe("小库 texel-range", () => {
  it("边长是整数格的方块，挪到哪里（含 uv 过 16384）：四条边、四个角上的点取到的都是自己的格", () => {
    for (const [ox, oy] of [[0, 0], [3, 5], [16384, 20000], [1 << 20, 1 << 21]]) for (const [w, h] of [[1, 1], [4, 3], [8, 8]]) {
      const uv = [ox, oy, ox + w, oy, ox + w, oy + h, ox, oy + h];
      for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) {
        const r = [0, 0, 0, 0];
        assert(triangleTexelRange(uv, a, b, c, r), "有值");
        eq(r.join(), [ox, oy, ox + w - 1, oy + h - 1].join());
        for (const [p, q] of [[a, b], [b, c], [c, a]]) for (let k = 0; k <= 16; k++) {
          const u = uv[2 * p] + (uv[2 * q] - uv[2 * p]) * k / 16, v = uv[2 * p + 1] + (uv[2 * q + 1] - uv[2 * p + 1]) * k / 16, [x, y] = texelInRange(u, v, r);
          assert(x >= ox && x < ox + w && y >= oy && y < oy + h, `(${u}, ${v}) → ${x}, ${y}`);
          assert(x <= u && u <= x + 1 && y <= v && v <= y + 1, "这一格挨着这一点");
        }
      }
    }
  });
  it("窄到不满一格、负的、没有值的", () => {
    const r = [9, 9, 9, 9];
    assert(triangleTexelRange([2.2, 3, 2.4, 3, 2.3, 3], 0, 1, 2, r)); eq(r.join(), "2,3,2,3", "躺在整数线上的：至少一格");
    assert(triangleTexelRange([-1.5, -2, 0, -1, -0.5, 0], 0, 1, 2, r)); eq(r.join(), "-2,-2,-1,-1");
    assert(!triangleTexelRange([NaN, 0, 1, 1, 0, 1], 0, 1, 2, r)); eq(r.join(), "-2,-2,-1,-1", "没有值 = 不写");
  });
});

describe("显示和笔取同一格", () => {
  it("方块的每个三角形，边上、角上、里面的点：两头取到的一样，都在这个三角形占着的格里", () => {
    const ROOT = gid(1), IMAGE = gid(2), g = softPaintingGraphics(), d = withGeometryReadings(productDocument([], () => g)), api = new APIRegistry(d, PRODUCT_API_MODULES);
    api.runGesture([
      { name: "document.asset.add", args: { asset: ROOT, type: "definitions", properties: { name: { value: "root" }, geometry_type: { value: "mesh" } } } },
      { name: "mesh.add_primitive", args: { asset: ROOT, kind: "box", frame: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size: [1, 1, 1] } },
    ]);
    api.runGesture([{ name: "paint.add_image", args: { asset: ROOT, new_image: IMAGE, texel_density: 8 } }]);
    const shown = new AssetSceneSource(d, ROOT).geometry(ROOT)!, row = shown.imageMapping!.find((r) => r.name === "color")!;
    const U = shown.tris.attributes[row.uv].array, T = shown.tris.attributes[row.texels].array, m = finalTriMeshOf(d, ROOT);
    assert(m !== null && typeof m !== "string");
    const mesh = m as Exclude<typeof m, string | null>, f32 = Math.fround;
    let n = 0;
    for (let i = 0; i < shown.tris.count; i += 3) {
      const t = i / 3, f = shown.tris.face[t];
      // 显示的三角形和缓存里的三角形先后一样（没有材质槽：一段）
      const s = mesh.ringStart[f], corners = [0, 1, 2].map((k) => mesh.ringCorner[s + mesh.tri[3 * t + k]]) as [number, number, number];
      for (let k = 1; k < 3; k++) for (let q = 0; q < 4; q++) eq(T[4 * (i + k) + q], T[4 * i + q], "三个顶点写一样的");
      for (let a = 0; a <= 16; a++) for (let b = 0; a + b <= 16; b++) {
        const w1 = a / 16, w2 = b / 16, w0 = 1 - w1 - w2;
        const pick = (k: number): number => Math.min(T[4 * i + 2 + k], Math.max(T[4 * i + k], Math.floor(f32(f32(U[2 * i + k] * w0) + f32(U[2 * i + 2 + k] * w1) + f32(U[2 * i + 4 + k] * w2)))));
        const pen = surfaceTexelAt(d, ROOT, "UVMap", { corners, weights: [w0, w1, w2] } as unknown as FinalSurfaceHit);
        eq(pen!.join(), [pick(0), pick(1)].join(), `三角形 ${t}，权重 ${w0}, ${w1}, ${w2}`); n++;
      }
    }
    assert(n === 12 * 153, `走了 ${n} 个点`);
  });
});

describe("屏上一点 → 盖着它的渲染像素的正中（第 4 刀）", () => {
  it("每个整数坐标（鼠标）：和照设备像素用整数算的同一格，压在格线上的也是", () => {
    const fill = (n: number): ScreenSpec => ({ pixelate: n, fixed: null, ratio: null, shell: false });
    const fixed = (width: number, height: number, aspect: number): ScreenSpec => ({ pixelate: 1, fixed: { width, height, aspect, fit: false }, ratio: null, shell: true });
    let n = 0, onLine = 0;
    for (const [w, h, dpr] of [[900, 700, 1], [901, 703, 1], [1133, 744, 2], [1280, 800, 1.5], [900, 640, 1.25]]) for (const spec of [fill(1 / dpr), fill(3), fill(5), fixed(160, 144, 1), fixed(256, 224, 7 / 6), { ...fill(4), ratio: { aspect: 4 / 3 }, shell: true }]) {
      const W = Math.floor(w * dpr), H = Math.floor(h * dpr), l = layoutScreen(spec, W, H, dpr), s = onPage(l, H, dpr), top = H - l.y - l.h;
      const one = (X: number, Y: number): void => {
        const q = s.toScreen(X, Y), cell = s.viewport.cells.cellAt(q.x, q.y);
        // 1.25、1.5 倍时设备像素的坐标都是 1/4 的整数倍，小数里一位不差
        const c = Math.floor((X * dpr - l.x) / l.kx), r = Math.floor((Y * dpr - top) / l.ky);
        eq(cell !== null, c >= 0 && c < l.cols && r >= 0 && r < l.rows, `${JSON.stringify(spec)} @ ${w}×${h}×${dpr}：(${X}, ${Y}) 在不在屏里`); if (!cell) return;
        const back = s.toCanvas(cell.renderPixelCenter.x, cell.renderPixelCenter.y);
        assert(Math.abs(back.x * dpr - (l.x + (c + 0.5) * l.kx)) < 1e-6 && Math.abs(back.y * dpr - (top + (r + 0.5) * l.ky)) < 1e-6, `${JSON.stringify(spec)} @ ${w}×${h}×${dpr}：(${X}, ${Y}) 该是第 ${c} 列 ${r} 行，交回 ${back.x * dpr}, ${back.y * dpr}`);
        n++; if ((X * dpr - l.x) % l.kx === 0) onLine++;
      };
      for (let X = 0; X < w; X++) one(X, (X * 7) % h);
      for (let Y = 0; Y < h; Y++) one((Y * 5) % w, Y);
    }
    assert(n > 40000 && onLine > 5000, `${n} 个点，${onLine} 个压在线上`);
  });
});
