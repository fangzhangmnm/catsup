// experiments/20261215-pixel-sky/page.mjs —— 把 run.mjs 出的图拼成一页（给 user 看迭代用的 artifact）。
// created 2026-12-15 by Claude Opus 5.5（user 12-15「我们迭代是不是你给我artifact更新好一点」）。
// 用法：node experiments/20261215-pixel-sky/page.mjs <图所在的文件夹> <第几轮> <这一轮改了什么（一段话）> → 写 <文件夹>/sky.html
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { ENV_RECIPES } from "../../src/minccino/paintshop/index.ts";

const [dir, round, note] = process.argv.slice(2);
const ids = Object.keys(ENV_RECIPES).filter((k) => ENV_RECIPES[k].pixel);
const img = (f) => existsSync(path.join(dir, f)) ? `data:image/png;base64,${readFileSync(path.join(dir, f)).toString("base64")}` : "";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const sections = ids.map((id) => `
<section>
  <h2>${esc(ENV_RECIPES[id].name)} <small>${id}</small></h2>
  <figure><img src="${img(`${id}-pano.png`)}" alt="${esc(ENV_RECIPES[id].name)} 全景"><figcaption>全景（烘出来的原样，横 360°、竖 180°）</figcaption></figure>
  <figure><img class="views" src="${img(`${id}-views.png`)}" alt="${esc(ENV_RECIPES[id].name)} 八个视角"><figcaption>GBA 屏（240×160、视野 45°）上的八个视角，每格放大 3 倍；灰线是 z = 0 的参考网格</figcaption></figure>
</section>`).join("\n");
const html = `<title>像素天空盒</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
/* 一列大图从上往下看；图是主角，字只做说明 */
:root { --bg:#eef1f5; --fg:#1b1e24; --muted:#5a616c; --line:#d5dae2; --card:#ffffff; --accent:#3d6fd8;
  --sans: "Inter", system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; --mono: ui-monospace, Menlo, monospace; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg:#14171c; --fg:#e6e9ef; --muted:#a0a8b4; --line:#2a2f37; --card:#1b1f26; --accent:#8fb0ff; color-scheme:dark } }
:root[data-theme="dark"] { --bg:#14171c; --fg:#e6e9ef; --muted:#a0a8b4; --line:#2a2f37; --card:#1b1f26; --accent:#8fb0ff; color-scheme:dark }
body { background:var(--bg); color:var(--fg); font-family:var(--sans); padding-block:24px 56px; padding-left:max(16px, env(safe-area-inset-left,0px)); padding-right:max(16px, env(safe-area-inset-right,0px)); }
main { max-width:1240px; margin:0 auto; display:grid; gap:36px; }
header { display:grid; gap:8px; }
header h1 { font-size:22px; margin:0; text-wrap:balance; }
header .round { font:12px var(--mono); color:var(--accent); letter-spacing:.04em; }
header p { margin:0; color:var(--muted); line-height:1.65; max-width:72ch; }
section { display:grid; gap:14px; }
section h2 { font-size:17px; margin:0; display:flex; gap:10px; align-items:baseline; flex-wrap:wrap; }
section h2 small { font:12px var(--mono); color:var(--muted); font-weight:400; }
figure { margin:0; display:grid; gap:6px; }
figure img { width:100%; height:auto; display:block; image-rendering:pixelated; border:1px solid var(--line); border-radius:4px; background:#000; }
figcaption { font-size:12.5px; color:var(--muted); }
</style>
<main>
<header>
  <span class="round">第 ${esc(round)} 轮</span>
  <h1>像素天空盒</h1>
  <p>${esc(note)}</p>
</header>
${sections}
</main>
`;
writeFileSync(path.join(dir, "sky.html"), html);
console.log(`写好 ${path.join(dir, "sky.html")}（${(html.length / 1024).toFixed(0)} KB）`);
