// GPT-6（小版本、变体未知）· Codex · 2026-12-21
// 生成单文件，便于在 iPad 浏览器测同一实现。无外部资源，不上传结果。
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const dir = fileURLToPath(new URL(".", import.meta.url));
const code = execFileSync(process.argv[2] ?? "./tools/esbuild/esbuild",
  ["--bundle","--format=iife","--minify","--target=safari16","--log-level=error"], {
    input: `
    import { fixture, drag, stats } from ${JSON.stringify(dir+"bench.mjs")};
    import { build, query } from ${JSON.stringify(dir+"visibility.mjs")};
    const pause = () => new Promise(done => requestAnimationFrame(done));
    const show = value => output.textContent += value + "\\n";
    const output = document.querySelector("pre"), button = document.querySelector("button");
    const format = n => (n / 1048576).toFixed(3);
    async function run(n, copies, lasso) {
      show("\\n" + (lasso ? "凹套索" : "矩形") + " · " + n*n + " 面 · " + (copies+2) + " 份摆放");
      await pause();
      const { world, cam, screen, vp } = fixture(n,copies);
      const areas = drag(vp,40,lasso);
      const t = performance.now(), im = build(world, cam, screen);
      show("建图 " + (performance.now()-t).toFixed(2) + " ms");
      show("拖动保留 " + format(im.retained) + " MiB，建图另用 " + format(im.scratch) +
        " MiB，每次标记 " + im.next + " B");
      for (const rule of ["window", "crossing"]) {
        const times = [], intervals = [];
        let count = 0, prev = await pause();
        for (const area of areas) {
          const start = performance.now();
          count += query(im,area,rule,k => k===0)[0]?.[1].length ?? 0;
          times.push(performance.now()-start);
          const tick = await pause();
          intervals.push(tick-prev); prev = tick;
        }
        show((rule === "window" ? "整面" : "碰到") + "　查询 " + stats(times).join(" / ") +
          "　帧距 " + stats(intervals).join(" / ") + "　累计 " + count);
      }
    }
    button.onclick = async () => {
      button.disabled = true;
      output.textContent = "";
      try {
        await run(100,0,false);
        await run(100,0,true);
        await run(100,1024,false);
        show("\\n完成");
      } catch (e) { show(String(e)); }
      finally { button.disabled = false; }
    };
    `, encoding:"utf8",
  });
console.log(`<!doctype html>
<!-- GPT-6（小版本、变体未知）· Codex · 2026-12-21 -->
<html lang="zh-Hans"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>CatsUp · BRep 第 20 刀</title>
<style>
body{max-width:44rem;margin:auto;padding:2rem 1rem;font:16px/1.6 system-ui;color:#183248;background:#f2f6f8}
h1{font-size:1.55rem}button{background:#056451;color:white;border:0;border-radius:.6rem;padding:.8rem 1.6rem;font:inherit}
button:disabled{opacity:.55}pre{white-space:pre-wrap;font:14px/1.7 ui-monospace,monospace}
</style>
<h1>CatsUp · 框选与套索的面可见性</h1>
<p>第 20 刀实验，2026-12-21。固定 744 × 1133 个指针格。每档连续 40 帧，请保持页面在前台。结果仅留在本页。</p>
<button>开始测量</button>
<p>成对数字为中位数和第 95 百分位，单位 ms。查询只算面，帧距含浏览器等待。内存只统计算法显式分配的类型数组。累计为各帧命中数之和。</p>
<pre></pre><script>${code}</script></html>`);
