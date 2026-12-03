// src/deployment.ts —— 「装在哪」「被套在别人页面里没有」只在这里认一次。部署方式的叶子文件：零依赖，同家族别的仓同名同形（写歌仓 src/deployment.ts）。
// created 2026-12-02 by Claude Fable 5.2（上岸表第 132 件：存的时候要问「被套在别人页面里没有」，这个文件先立；开关表和别的在第 136 件）。edited 2026-12-02 by Claude Fable 5.2（第 136 件：开关表 = src/deployment-policy.ts；标记由 scripts/pack-site.mjs 烤）。
// 家族规则书 = 家族根 ai-docs/20261103-three-shapes-rulebook.md 第 1 节第 9 条、第 3 节：别处不许再看 location.protocol、window.top、烤进 index.html 的部署标记。
//   site  = 官网（catsup.weebpaint.com，/ 和 /dev/）
//   itch  = 整站交给 itch、被套在 itch 的页面里（index.html 里烤 <meta name="deployment" content="itch">）
//   local = 备用版：下载的文件夹双击 index.html（file: 协议；或者烤了 <meta name="deployment" content="local">）
// 认法：file: 协议 → local（优先于标记）；标记 itch → itch；标记 local → local；否则 site。

/** 打包脚本烤进 index.html 的标记（scripts/pack-site.mjs 照这个样子烤，守卫对着）。 */
export const deploymentMeta = (d: "itch" | "local"): string => `<meta name="deployment" content="${d}" />`;

export type Deployment = "site" | "itch" | "local";

/** 纯函数：协议 + 烤进来的标记 → 部署方式。 */
export function detectDeployment(protocol: string | undefined, marker: string | null | undefined): Deployment {
  if (protocol === "file:") return "local";
  if (marker === "itch") return "itch";
  if (marker === "local") return "local";
  return "site";
}

let memo: Deployment | null = null;
/** 这一页的部署方式（第一次问时认，之后不变）。没有 document / location 的环境（node 测试）= site。 */
export function deployment(): Deployment {
  if (memo) return memo;
  const g = globalThis as { location?: { protocol?: string }; document?: { querySelector?: (s: string) => { getAttribute(n: string): string | null } | null } };
  memo = detectDeployment(g.location?.protocol, g.document?.querySelector?.('meta[name="deployment"]')?.getAttribute("content"));
  return memo;
}

/** 被套在别人页面里（itch 的框、任何 iframe）。跨域读 top 抛异常 = 当作被套着。没有 window 的环境（node 测试）= 没被套着。 */
export function embedded(): boolean {
  const w = (globalThis as { window?: { self: unknown; top: unknown } }).window;
  if (!w) return false;
  try { return w.self !== w.top; } catch { return true; }
}
