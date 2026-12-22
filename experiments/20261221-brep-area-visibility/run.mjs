// GPT-6（小版本、变体未知）· Codex · 2026-12-21
import { fixture, measure } from "./bench.mjs";
for (const [n, copies, options] of [
  [32, 0, { baseline: true }],
  [100, 0, { baseline: true }],
  [100, 0, { useLasso: true, baseline: true }],
  [100, 1024, {}],
  [316, 0, {}],
]) console.log(JSON.stringify(measure(fixture(n, copies), options)));
