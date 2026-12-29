// test/model-exchange-guard.test.ts —— 模型进出的枢纽是另一个星球（模型进出工单）。created 2026-12-29 by Claude Code，照 test/image-import-guard.test.ts：
//   · src/model-exchange/ 只 import 自己文件夹里的文件和小工具库的三样：数学、切三角形、zip。不认识文档、几何类型、命令。
//   · 它不碰浏览器的全局（压缩解压照口递）。
//   · 别处用它只从入口 index.ts 拿。
import { describe, it, assert } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string, o?: { recursive: true }): string[] };

const DIR = "src/model-exchange";
const read = (p: string): string => fs.readFileSync(p, "utf8");
const importsOf = (p: string): string[] => [...read(p).matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!);
const own = fs.readdirSync(DIR, { recursive: true }).map((f) => f.replace(/\\/g, "/")).filter((f) => f.endsWith(".ts")).map((f) => `${DIR}/${f}`);
const code = (p: string): string => read(p).replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

describe("模型进出的枢纽的边界", () => {
  it("只 import 自己文件夹里的文件，和小工具库的数学、切三角形、zip", () => {
    const bad = own.flatMap((f) => importsOf(f).filter((i) => !(/^\.\.?\/(formats\/)?[^/]+\.ts$/.test(i) || /^(\.\.\/)+utilities\/(exact-math|geometry|binary-layout)\/index\.ts$/.test(i))).map((i) => `${f} → ${i}`));
    assert(bad.length === 0, `模型进出的枢纽 import 了外面的东西：${bad.join("; ")}`);
  });
  it("不碰浏览器的全局", () => {
    const words = /\b(window|document|navigator|createImageBitmap|OffscreenCanvas|HTMLCanvasElement|HTMLImageElement|ImageData|Image|URL|Blob|fetch|localStorage|indexedDB)\b/;
    const bad = own.filter((f) => words.test(code(f)));
    assert(bad.length === 0, `这些文件碰了浏览器：${bad.join(", ")}`);
  });
  it("别处只从 index.ts 拿", () => {
    const bad = fs.readdirSync("src", { recursive: true }).map((f) => f.replace(/\\/g, "/")).filter((f) => f.endsWith(".ts") && !f.startsWith("model-exchange/") && !f.includes("vendor"))
      .flatMap((f) => importsOf(`src/${f}`).filter((i) => /model-exchange\/(?!index\.ts$)/.test(i)).map((i) => `src/${f} → ${i}`));
    assert(bad.length === 0, `绕过入口：${bad.join("; ")}`);
  });
});
