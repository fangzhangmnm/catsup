# 绘制工单第 7 刀探路：一笔的引擎的显卡版、画画内核和 three 共用显卡画面

> created 2026-12-09 by Claude Fable 5.2。结论 = `ai-docs/20261209-paint-7-stroke-engine-findings.md`。

- `gpu-tip-coverage.ts`：一笔的引擎的显卡版（和小库 `src/utilities/tip-coverage/` 逐位一样）；外加对照用的小数的写法。
- `page.ts`：无头浏览器里跑的四段（显卡版对拍、小数的写法对照、内核建在浏览器的显卡接口上、内核和 three 共用显卡画面）。
- `run.mjs`：打包、起本地小服务、开无头浏览器、打结果。`node experiments/20261209-paint-7-stroke-engine/run.mjs <输出文件夹>`。

无头浏览器用的是软件模拟的显卡（SwiftShader）。第一次上真机验时把 `run.mjs` 里开浏览器的那一行换成有显卡的。
