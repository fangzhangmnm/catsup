// 每个分叉记一笔：路有多长、路本身还放不放得进一张平面、回程能到几个点、有几个选择。配 forks.ts 用。Claude Fable 5.2 · Claude Code · 2026-12-26。
import { registerHooks } from "node:module";
function patch(src) {
  const swap = (old, text) => { if (!src.includes(old)) throw new Error("找不到 " + old); src = src.replace(old, text); };
  // 每个分叉记：路有多长、路本身还放不放得进一张平面、回程能到的点有几个、有几个选择
  swap(`} else if (++forks > 4096) {`, `} else if (((globalThis.__log ??= []).push([path.length, fit(path.map((v) => r.position(v))) ? 1 : 0, back.size, choices.length, path.join()]), ++forks > 4096)) {`);
  return src;
}
registerHooks({ load(url, context, nextLoad) { const out = nextLoad(url, context); return url.endsWith("/src/systems/planar-brep/region-search.ts") ? { ...out, source: patch(String(out.source)) } : out; } });
