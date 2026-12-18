// test/image-import-guard.test.ts —— 导入模块是另一个星球（导入工单第二节第 1 条、第一期第 2 刀）：
//   · src/image-import/ 只 import 自己文件夹里的文件（不认识三维的任何东西，以后整个提出来成家族的库）。
//   · 它不碰浏览器的全局（解码由 app 壳照口递；纯函数那一半 Node 里能跑）。
//   · 别处用它只从入口 index.ts 拿。
// created 2026-12-18 by Claude Opus 5.5。
import { describe, it, assert } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string, o?: { recursive: true }): string[] };

const DIR = "src/image-import";
const read = (p: string): string => fs.readFileSync(p, "utf8");
const importsOf = (p: string): string[] => [...read(p).matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!);
const own = fs.readdirSync(DIR).filter((f) => f.endsWith(".ts")).map((f) => `${DIR}/${f}`);
const code = (p: string): string => read(p).replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

describe("导入模块的边界", () => {
  it("只 import 自己文件夹里的文件", () => {
    const bad = own.flatMap((f) => importsOf(f).filter((i) => !/^\.\/[^/]+\.ts$/.test(i)).map((i) => `${f} → ${i}`));
    assert(bad.length === 0, `导入模块 import 了外面的东西：${bad.join("; ")}`);
  });
  it("不碰浏览器的全局", () => {
    const words = /\b(window|document|navigator|createImageBitmap|OffscreenCanvas|HTMLCanvasElement|HTMLImageElement|ImageData|Image|URL|Blob|fetch|localStorage|indexedDB)\b/;
    const bad = own.filter((f) => words.test(code(f)));
    assert(bad.length === 0, `这些文件碰了浏览器：${bad.join(", ")}`);
  });
  it("别处只从 index.ts 拿", () => {
    const bad = fs.readdirSync("src", { recursive: true }).map((f) => f.replace(/\\/g, "/")).filter((f) => f.endsWith(".ts") && !f.startsWith("image-import/") && !f.includes("vendor"))
      .flatMap((f) => importsOf(`src/${f}`).filter((i) => /image-import\/(?!index\.ts$)/.test(i)).map((i) => `src/${f} → ${i}`));
    assert(bad.length === 0, `绕过入口：${bad.join("; ")}`);
  });
});
