// 加载时在内存里改 region-search.ts，不动源码。Claude Fable 5.2 · Claude Code · 2026-12-26。
// PATCH=count 只数分叉（行为不变）；PATCH=path 另把沿路的共面检查改成对着已经走过的整条路。
// PATCH=handover：岔口上，回程能到的整片网放不进一张平面时，原版就开始一条一条枚举路。这里改成：走过的路自己（至少四个点）定得出平面，
//   就把这张平面交给按角度走区的那一段，这条路不再往下分叉。数交了几次（globalThis.__handover）。
import { registerHooks } from "node:module";
const mode = process.env.PATCH ?? "count";
function patch(src) {
  const swap = (old, text) => { if (!src.includes(old)) throw new Error("探针：源码里找不到 " + old); src = src.replace(old, text); };
  swap(`} else if (++forks > 4096) {`, `} else if ((globalThis.__forks = (globalThis.__forks ?? 0) + 1, ++forks > 4096)) {`);
  if (mode === "handover") {
    swap(`} else if ((globalThis.__forks = (globalThis.__forks ?? 0) + 1, ++forks > 4096)) {`,
      `} else if ((() => { const own = path.length >= 4 ? fit(path.map((v) => r.position(v))) : undefined; if (!own) return false; tryPlane(own); globalThis.__handover = (globalThis.__handover ?? 0) + 1; return true; })()) {
            choices = [];
          } else if ((globalThis.__forks = (globalThis.__forks ?? 0) + 1, ++forks > 4096)) {`);
  }
  if (mode === "path") {
    src = `import { crossGrid as __cross, dotGrid as __dot } from "../../utilities/exact-math/plane-basis.ts";\n` + src;
    // 走过的路里取三个尽量散开的点：A、离 A 最远的、离这两点连线最远的。任何四个圈上的点都得放得进同一对平行板，所以只会排掉不可能的。
    swap(`const allowed = (q: number) => !used.has(q) && fits(q) && (!d || withTurn(d, q));`,
      `const __pts = path.map((v) => r.position(v));
      const __sub = (x: Grid, y: Grid): [bigint, bigint, bigint] => [BigInt(x[0] - y[0]), BigInt(x[1] - y[1]), BigInt(x[2] - y[2])];
      let __far = __pts[0], __d = 0n;
      for (const x of __pts) { const w = __sub(x, A), m = __dot(w, w); if (m > __d) { __d = m; __far = x; } }
      let __off = __pts[0], __o = 0n;
      for (const x of __pts) { const w = __cross(__sub(__far, A), __sub(x, A)), m = __dot(w, w); if (m > __o) { __o = m; __off = x; } }
      const __spread = (q: number) => !__o || maySharePlane(A, __far, __off, r.position(q));
      const allowed = (q: number) => !used.has(q) && fits(q) && (!d || withTurn(d, q)) && __spread(q);`);
  }
  return src;
}
registerHooks({
  load(url, context, nextLoad) {
    const out = nextLoad(url, context);
    if (!url.endsWith("/src/systems/planar-brep/region-search.ts")) return out;
    return { ...out, source: patch(String(out.source)) };
  },
});
