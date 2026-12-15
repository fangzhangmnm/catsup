// test/look-partial-cells.test.ts —— 画风只记改了的参数（屏幕和画风工单第 50 件，2026-12-15，Claude Opus 5.5）：
// 写的时候只留和跟的那一份不一样的参数；读的时候叠回去；种类不同整格存；改回原值 = 回到跟随。
import { fillTemplate, minimizeLook, mergeCell, diffCell, type StoredLook } from "../src/look/stored.ts";

let fails = 0;
const eq = (a: unknown, b: unknown, what: string): void => { if (JSON.stringify(a) !== JSON.stringify(b)) { fails++; console.error("FAIL", what, JSON.stringify(a), "≠", JSON.stringify(b)); } };

const base = { preset: "realistic" } as StoredLook;
const full = fillTemplate(base).filled;
// 1. 改环境里天的曝光：文件里只留这一个参数
const env = full.environment as { kind: "override"; sky: { exposure: number } };
const changed = minimizeLook({ ...base, environment: { ...env, sky: { ...env.sky, exposure: 1.7 } } } as StoredLook);
eq(changed.environment, { sky: { exposure: 1.7 } }, "只留改了的参数");
eq((fillTemplate(changed).filled.environment as { sky: { exposure: number } }).sky.exposure, 1.7, "读回来叠上");
eq((fillTemplate(changed).filled.environment as { ground: unknown }).ground, (full.environment as { ground: unknown }).ground, "没改的跟模板");
// 2. 改回原值：这一格去掉
eq(minimizeLook({ ...changed, environment: full.environment } as StoredLook).environment, undefined, "改回原值 = 回到跟随");
// 3. 种类不同：整格存
const q = { kind: "quantized", bands: 3, soft: 0, ramp: 0, contrast: 1, shadow_tint: "#ffffff", azimuth_deg: 0, elevation_deg: 45 };
eq(minimizeLook({ ...base, lighting: q } as unknown as StoredLook).lighting, q, "种类换了 = 整格");
// 4. 叠的规矩本身
eq(mergeCell({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 9 } }), { a: 1, b: { c: 2, d: 9 } }, "叠：深一层");
eq(mergeCell({ kind: "x", a: 1 }, { kind: "y", b: 2 }), { kind: "y", b: 2 }, "叠：种类不同不混");
eq(diffCell([1, 2], [1, 3]), [1, 2], "数组整个算一个值");
if (fails) { console.error(`${fails} 处不对`); process.exit(1); } else console.log("look-partial-cells ok");
