// test/import-2-image-import.test.ts —— 导入工单第一期第 2 刀：导入模块的第一天（配方 → 像素、四个口）。
// created 2026-12-18 by Claude Opus 5.5。开发时用的测试（Node）；对照都是算出来的：
//   · 不限大小 = 逐字节是源图，并且是另一份（改输出不碰源图）。
//   · 整数倍按面积缩 = 每块的笨办法平均（预乘）；完全透明的像素颜色不渗进来。
//   · 不是整数倍按面积缩：alpha 的总量（乘每格盖住的面积）守恒，只差取整。
//   · nearest = 每格中心落到的那个源像素。
//   · 输出多大：等比、最长边正好是上限、不放大。
//   · 四个口：打开（假的解码）、改配方（不对 = 抛、配方不变）、预览、确定；配方能原样 JSON 来回；close 之后都抛。
import { describe, it, eq, assert } from "./runner.mjs";
import { type Bitmap, ImageImportError, develop, openFromBitmap, openImageImport, outputSize } from "../src/image-import/index.ts";

/** 照函数填一张图。 */
function img(w: number, h: number, px: (x: number, y: number) => readonly [number, number, number, number]): Bitmap {
  const data = new Uint8ClampedArray(4 * w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(px(x, y), 4 * (y * w + x));
  return { width: w, height: h, data };
}
const at = (b: Bitmap, x: number, y: number): number[] => [...b.data.subarray(4 * (y * b.width + x), 4 * (y * b.width + x) + 4)];
const noise = (w: number, h: number, seed: number): Bitmap => { let s = seed; const r = () => (s = (s * 1103515245 + 12345) >>> 0) >>> 24; return img(w, h, () => [r(), r(), r(), r()]); };
const recipeFor = (b: Bitmap, longest_edge: number | null, sampling: "area" | "nearest" = "area") => ({ source: { name: "t", width: b.width, height: b.height }, output: { longest_edge, sampling } });
const throwsCode = (f: () => unknown, code: string): void => { try { f(); } catch (e) { assert(e instanceof ImageImportError && e.code === code, `抛的不是 ${code}：${e}`); return; } throw new Error(`没抛 ${code}`); };

describe("导入模块：配方 → 像素", () => {
  it("不限大小 = 逐字节是源图、另一份", () => {
    const src = noise(7, 5, 1), out = develop(src, recipeFor(src, null)).image;
    eq(out.data.join(), src.data.join(), "像素");
    assert(out.data !== src.data, "交回的是源图那一份");
  });
  it("上限比源图大 = 不放大", () => { const src = noise(7, 5, 2); eq(develop(src, recipeFor(src, 100)).image.width, 7, "宽"); });
  it("输出多大：等比，最长边 = 上限", () => {
    const s = (w: number, h: number, c: number) => { const r = outputSize({ source: { name: "", width: w, height: h }, output: { longest_edge: c, sampling: "area" } }); return `${r.width}x${r.height}`; };
    eq(s(4000, 3000, 1000), "1000x750", "横的"); eq(s(3000, 4000, 1000), "750x1000", "竖的"); eq(s(5000, 1, 100), "100x1", "细长的短边至少 1");
  });
  it("整数倍按面积缩 = 每块的笨办法平均（预乘）", () => {
    const src = noise(12, 8, 3), out = develop(src, recipeFor(src, 6)).image;   // 每块 2×2
    eq(`${out.width}x${out.height}`, "6x4", "大小");
    for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) { const p = at(src, 2 * x + dx, 2 * y + dy); r += p[0]! * p[3]!; g += p[1]! * p[3]!; b += p[2]! * p[3]!; a += p[3]!; }
      const want = a > 0 ? [Math.round(r / a), Math.round(g / a), Math.round(b / a), Math.round(a / 4)] : [0, 0, 0, 0];
      eq(at(out, x, y).join(), want.join(), `(${x},${y})`);
    }
  });
  it("完全透明的像素颜色不渗进来", () => {
    const src = img(2, 1, (x) => (x === 0 ? [255, 0, 0, 255] : [0, 0, 255, 0])), out = develop(src, recipeFor(src, 1)).image;
    eq(at(out, 0, 0).join(), "255,0,0,128", "红色、alpha 一半");
  });
  it("不是整数倍：alpha 的总量守恒（只差取整）", () => {
    const src = noise(37, 23, 4), out = develop(src, recipeFor(src, 10)).image;
    let sa = 0; for (let i = 3; i < src.data.length; i += 4) sa += src.data[i]!;
    let oa = 0; for (let i = 3; i < out.data.length; i += 4) oa += out.data[i]!;
    const cell = (37 / out.width) * (23 / out.height), n = out.width * out.height;
    assert(Math.abs(oa * cell - sa) <= 0.5 * n * cell, `源 ${sa}，出 ${oa * cell}`);
  });
  it("nearest = 每格中心落到的那个源像素", () => {
    const src = noise(9, 6, 5), out = develop(src, recipeFor(src, 4, "nearest")).image;
    for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) eq(at(out, x, y).join(), at(src, Math.floor(((x + 0.5) * 9) / out.width), Math.floor(((y + 0.5) * 6) / out.height)).join(), `(${x},${y})`);
  });
  it("说明：大小、源图大小、有没有透明", () => {
    const opaque = img(4, 4, () => [1, 2, 3, 255]), n = develop(opaque, recipeFor(opaque, 2)).notes;
    eq(JSON.stringify(n), JSON.stringify({ width: 2, height: 2, source_width: 4, source_height: 4, has_alpha: false }), "不透明");
    const src = noise(4, 4, 6); assert(develop(src, recipeFor(src, null)).notes.has_alpha, "有透明");
  });
  it("配方和像素对不上 = 抛", () => { const src = noise(4, 4, 7); let threw = false; try { develop(src, recipeFor(noise(5, 4, 7), null)); } catch { threw = true; } assert(threw, "没抛"); });
});

describe("导入模块：一次导入的四个口", () => {
  const bytes = new Uint8Array([1, 2, 3]);
  it("打开 → 改配方 → 预览 → 确定；配方 JSON 来回不变", async () => {
    const src = noise(40, 20, 8), got: string[] = [];
    const im = await openImageImport({ bytes, name: "photo.png", mimeType: "image/png" }, async (b, m) => { got.push(`${b.length} ${m}`); return src; });
    eq(got.join(), "3 image/png", "解码的口收到字节和类型");
    eq(JSON.stringify(im.recipe()), JSON.stringify({ source: { name: "photo.png", width: 40, height: 20 }, output: { longest_edge: null, sampling: "area" } }), "开出来的配方");
    const p = im.preview(10); eq(`${p.image.width}x${p.image.height}`, "10x5", "预览缩到给的最长边");
    im.setOutput({ longest_edge: 20 });
    eq(`${im.preview(30).image.width}`, "20", "预览不比配方大");
    const c = im.confirm();
    eq(`${c.image.width}x${c.image.height}`, "20x10", "确定 = 照配方");
    eq(JSON.stringify(JSON.parse(JSON.stringify(c.recipe))), JSON.stringify(c.recipe), "配方是 JSON");
    eq(c.image.data.join(), develop(src, c.recipe).image.data.join(), "确定的像素 = 纯函数照配方算的");
  });
  it("配方不对 = 抛、配方不变", () => {
    const im = openFromBitmap(noise(4, 4, 9), "x"), before = JSON.stringify(im.recipe());
    throwsCode(() => im.setOutput({ longest_edge: 0 }), "recipeNotRight");
    throwsCode(() => im.setOutput({ longest_edge: 2.5 }), "recipeNotRight");
    throwsCode(() => im.setOutput({ sampling: "bicubic" as "area" }), "recipeNotRight");
    eq(JSON.stringify(im.recipe()), before, "配方没变");
  });
  it("解不了、解出来的不是位图 = 抛", async () => {
    const codeOf = async (f: () => Promise<unknown>) => { try { await f(); return "没抛"; } catch (e) { return e instanceof ImageImportError ? e.code : String(e); } };
    eq(await codeOf(() => openImageImport({ bytes, name: "a" }, async () => { throw new Error("bad"); })), "decodeFailed", "解不了");
    eq(await codeOf(() => openImageImport({ bytes, name: "a" }, async () => ({ width: 2, height: 2, data: new Uint8ClampedArray(3) }))), "notABitmap", "字节数不对");
  });
  it("close 之后都抛", () => {
    const im = openFromBitmap(noise(4, 4, 10), "x"); im.close();
    throwsCode(() => im.recipe(), "closed"); throwsCode(() => im.confirm(), "closed"); throwsCode(() => im.preview(2), "closed"); throwsCode(() => im.setOutput({}), "closed");
  });
});
