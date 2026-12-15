// test/look-partial-cells.test.ts —— 画风只记改了的参数（屏幕和画风工单第 50、60 件，2026-12-15，Claude Opus 5.5）：
// 写的时候只留和跟的那一份不一样的参数；读的时候叠回去；种类不同整格存；改回原值 = 回到跟随。
import { describe, it, eq } from "./runner.mjs";
import { fillTemplate, minimizeLook, mergeCell, diffCell, type StoredLook } from "../src/look/stored.ts";

const js = (v: unknown): string => JSON.stringify(v);

describe("画风只记改了的参数", () => {
  const base = { preset: "realistic" } as StoredLook;
  const full = fillTemplate(base).filled;
  const env = full.environment as { kind: "override"; sky: { exposure: number }; ground: unknown };
  const changed = minimizeLook({ ...base, environment: { ...env, sky: { ...env.sky, exposure: 1.7 } } } as StoredLook);

  it("改一个深层参数：文件里只留它", () => eq(js(changed.environment), js({ sky: { exposure: 1.7 } })));
  it("读回来叠上、没改的跟模板", () => {
    const e = fillTemplate(changed).filled.environment as { sky: { exposure: number }; ground: unknown };
    eq(e.sky.exposure, 1.7); eq(js(e.ground), js(env.ground));
  });
  it("改回原值 = 去掉这一格、回到跟随", () => eq(minimizeLook({ ...changed, environment: full.environment } as StoredLook).environment, undefined));
  it("种类换了 = 整格存", () => {
    const q = { kind: "quantized", bands: 3, soft: 0, ramp: 0, contrast: 1, shadow_tint: "#ffffff", azimuth_deg: 0, elevation_deg: 45 };
    eq(js(minimizeLook({ ...base, lighting: q } as unknown as StoredLook).lighting), js(q));
  });
  it("叠：深一层、种类不同不混、数组整个算", () => {
    eq(js(mergeCell({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 9 } })), js({ a: 1, b: { c: 2, d: 9 } }));
    eq(js(mergeCell({ kind: "x", a: 1 }, { kind: "y", b: 2 })), js({ kind: "y", b: 2 }));
    eq(js(diffCell([1, 2], [1, 3])), js([1, 2]));
  });
});
