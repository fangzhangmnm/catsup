// scripts/pull-pixel-sky.mjs —— 天空盒收货：从 Shader 实验室的 pixel-sky 某个标签取像素天进三维（src/minccino/paintshop/pixel-world/）。
// created 2026-12-15 by Claude Opus 5.5（user：「你可以专门做一个推送的经验书甚至脚本（不过代码会一直变，也许脚本不安全」）。
// 用法：node scripts/pull-pixel-sky.mjs pixel-sky-v<号>        （实验室仓默认在 ../20261026 Shader实验室，用 LAB=路径 改）
//
// 做的事，只有这两样（别的不碰）：
//   1. 实验室 pixel-sky/backdrop2d.js（2D 背景板的深模块，一个口 bake，纯 JS）原样拷来，只把 window 换成 globalThis（node 里也能跑）；
//   2. 重新生成 skies.ts = 三维用到的那几个天的数据（实验室 skies/<id>.js 里的 JSON 原样）；index.ts、skies.ts 文件头的标签号跟着换。
//   「用到的那几个」= src/minccino/paintshop/index.ts 里写着的 labSky("<实验室的 id>")，不写死名单：要加一个天 = 先在那里登记一项（环境表 environments.ts 再加一行用它），再跑这个脚本。
//
// 对不上就停（实验室和三维的代码都会变，脚本不硬套）：
//   · 换完还剩 window 字样 = 实验室的写法变了，停；看那一处、改下面的 swap。
//   · 用到的天实验室那个标签里没有 = 停（实验室改了名、删了，或者 environments.ts 写错）。
//   · 拷来的 backdrop2d.js 在 node 里跑不起来、PixelBackdrop.accepts 不收某个天、烘不出来 = 停。
//
// 收货的经验（2026-12-15 两次收货攒的）：
//   · 只从实验室的标签取（实验室可能正改到一半），实验室的取货指南 = 它那边 pixel-sky/PICKUP.md。
//   · 三维的配方 id 和实验室的 id 不一定一样（配方 pixel_y2k_silver_2d = 实验室 pixel_y2k_silver）；三维的名字、说明、网格色、选中色写在 environments.ts，这个脚本不改，天的样子变了（比如海岛的 Voronoi 换成碎光）记得顺手改那一行说明。
//   · 只收 2D 背景板（0.3.31 起实验室收成了一个文件 backdrop2d.js）；3D 是 legacy、研究用，三维里不放（user 12-15「3d全都变成legacy，不会主动用，但是真的值得继续研发」「三维里面3d拿掉」）。
//   · 收完：类型检查、npm test，构建、升补丁号、推开发版（天空盒是看得见的改动）；三维默认在 worktree 做、scripts/ship-main.sh 合回。
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LAB = process.env.LAB || (() => {   // 往上找有「20261026 Shader实验室」的那一层（在 .claude/worktrees/<名字> 里跑也找得到）
  for (let d = repo; d !== path.dirname(d); d = path.dirname(d)) { const p = path.join(d, "20261026 Shader实验室"); if (existsSync(p)) return p; }
  throw new Error("找不到 Shader 实验室的仓，用 LAB=路径 指一下");
})();
const tag = process.argv[2];
if (!/^pixel-sky-v\d+\.\d+\.\d+$/.test(tag || "")) { console.error("用法：node scripts/pull-pixel-sky.mjs pixel-sky-v<号>"); process.exit(1); }
const show = (p) => execFileSync("git", ["-C", LAB, "show", `${tag}:${p}`], { encoding: "utf8", maxBuffer: 64 << 20 });
const D = path.join(repo, "src/minccino/paintshop/pixel-world");
const stop = (msg) => { console.error("停：" + msg); process.exit(1); };

// 1. 四个 .js
const swap = (s) => s.replace(/\(typeof window !== "undefined" \? window : globalThis\)/g, "globalThis")
  .replace(/typeof window !== "undefined" \? window : globalThis/g, "globalThis").replace(/window\./g, "globalThis.");
for (const f of ["backdrop2d", "soft-sky"]) {
  const js = swap(show(`pixel-sky/${f}.js`));   // soft-sky.js（2026-12-16）= 柔的天，走显卡；也挂在 globalThis 上
  if (/\bwindow\b/.test(js)) stop(`${f}.js 换完还有 window：${js.split("\n").filter((l) => /\bwindow\b/.test(l)).join(" / ")}`);
  writeFileSync(path.join(D, `${f}.js`), js);
}
// 2. 用到的天
const PAINTSHOP = path.join(repo, "src/minccino/paintshop/index.ts"), psSrc = readFileSync(PAINTSHOP, "utf8");
const ids = [...new Set([...psSrc.matchAll(/labSky\("([a-z0-9_]+)"\)/g)].map((m) => m[1]))];
if (!ids.length) stop("paintshop/index.ts 里没找到 labSky(\"…\")——写法变了，看一眼再改这个脚本");
const skies = {};
const files = execFileSync("git", ["-C", LAB, "ls-tree", "--name-only", tag, "pixel-sky/skies/"], { encoding: "utf8" }).split("\n").filter((f) => f.endsWith(".js")), has = (f) => files.includes(f);
globalThis.PixelSky = { sky: (id, o) => { skies[id] = o; } };
for (const id of ids) {
  if (skies[id]) continue;   // 一个文件里登记好几个天的（pale_blood.js），前面已经带出来了
  const src = has(`pixel-sky/skies/${id}.js`) ? show(`pixel-sky/skies/${id}.js`) : files.map(show).find((t) => t.includes(`"${id}"`));
  if (!src) stop(`实验室 ${tag} 里没有哪个 skies/*.js 登记了 ${id}`);
  new Function(src)();
  if (!skies[id]) stop(`skies/${id}.js 没登记 ${id}`);
}
const skPath = path.join(D, "skies.ts"), old = readFileSync(skPath, "utf8"), cut = old.indexOf("export const LAB_SKIES");
if (cut < 0) stop("skies.ts 里没找到 export const LAB_SKIES");
const retag = (s) => s.replace(/pixel-sky-v\d+\.\d+\.\d+/g, tag);
writeFileSync(skPath, retag(old.slice(0, cut)) + "export const LAB_SKIES: Readonly<Record<string, object>> = " + JSON.stringify(Object.fromEntries(ids.map((id) => [id, skies[id]])), null, 1) + ";\n");
const ix = path.join(D, "index.ts"); writeFileSync(ix, retag(readFileSync(ix, "utf8"))); writeFileSync(PAINTSHOP, retag(psSrc));
// 3. 在 node 里跑一遍拷来的 backdrop2d.js：每个天都收、烘得出一张小全景
await import(pathToFileURL(path.join(D, "backdrop2d.js")).href);
await import(pathToFileURL(path.join(D, "soft-sky.js")).href);
const B = globalThis.PixelBackdrop, F = globalThis.SoftSky; if (!B) stop("backdrop2d.js 没挂上 PixelBackdrop"); if (!F) stop("soft-sky.js 没挂上 SoftSky");
for (const id of ids) { if (F.accepts(skies[id])) { const q = F.prepare(skies[id], { w: 256, h: 128, fovY: Math.PI / 4 }); if (!q.fs.startsWith("#version 300 es\n")) stop(`${id} 的 shader 开头不是版本号那一行（env-sky.ts 要去掉它）`); console.log(`  ${id}（柔的天）`); continue; }
  if (!B.accepts(skies[id])) stop(`PixelBackdrop 不收 ${id}`); const px = B.bake(JSON.parse(JSON.stringify(skies[id])), { w: 256, h: 128 }); if (px.length !== 256 * 128 * 4) stop(`${id} 烘出来的大小不对`); console.log(`  ${id}`); }
console.log(`收了 ${tag}：${ids.length} 个天、backdrop2d.js → ${path.relative(repo, D)}/`);
