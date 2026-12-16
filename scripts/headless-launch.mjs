// scripts/headless-launch.mjs —— 无头浏览器怎么启动，只在这里写：有显卡就用显卡，没有才用处理器软件渲染。created 2026-12-16 by Claude Opus 5.5
// 起因：所有脚本各自写死软件渲染（SwiftShader），一个浏览器的画图进程吃近 3 个核，几个会话一起拍就把 16 个核占满。user 12-16：「必须软渲染这个规矩也许有毒，应该sunset」。
//   同样拍四张（小红帽），处理器时间 90 秒 → 8 秒；画面有细小差别（边缘几个像素），所以前后对图的两批要用同一种。
// 这台机器（WSL，Radeon 780M）：显卡走 /dev/dxg，Mesa 的 d3d12 驱动。哪个 --use-angle 拿得到真显卡变过（2026-11-12 是 gl，2026-12-16 是 gl-egl），
//   而且拿不到时不报错、悄悄退回软件渲染，所以开了页面之后叫一次 reportRenderer，把显卡名打出来。
// 用法：chromium.launch(LAUNCH)；要多给参数 = launchWith(["--js-flags=…"])；环境变量 SOFT_GL=1 = 强制软件渲染（要和以前软件渲染的图逐像素比时用）。
import { existsSync } from "node:fs";

const WSL_GPU = existsSync("/dev/dxg") && !process.env.SOFT_GL;
export const launchWith = (extra = []) => WSL_GPU
  ? { headless: true, args: ["--use-gl=angle", "--use-angle=gl-egl", "--ignore-gpu-blocklist", ...extra],
    env: { ...process.env, GALLIUM_DRIVER: "d3d12", LD_LIBRARY_PATH: ["/usr/lib/wsl/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":") } }
  : { headless: true, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", ...extra] };
export const LAUNCH = launchWith();

/** 打出这个页面真正用的是哪块显卡；想用显卡却拿到了软件渲染 = 明说。 */
export async function reportRenderer(page) {
  const name = await page.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"), e = g?.getExtension("WEBGL_debug_renderer_info");
    const n = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : "读不到"; g?.getExtension("WEBGL_lose_context")?.loseContext(); return n; });
  const soft = /SwiftShader|llvmpipe/i.test(name);
  console.log(`显卡：${name}${soft && WSL_GPU ? "（想用显卡，拿到的是软件渲染：会慢、会占满处理器，看 scripts/headless-launch.mjs 文件头）" : ""}`);
  return name;
}
