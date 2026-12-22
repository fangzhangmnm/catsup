// 视线查询原型：results.jsonl → README 里的几张表（Markdown，打到标准输出）。Claude Opus 5.6 · 2026-12-21
import { readFileSync } from "node:fs";
const rows = readFileSync(new URL("./results.jsonl", import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l)), KINDS = ["aabb", "obb", "ends"];
const NAME = { house: "房子", house30: "房子转 30°", louver: "百叶窗", chaos: "杂乱", wall: "一面墙一万个洞", crowd: "拥挤" }, wan = (n) => (n / 10000).toFixed(0) + " 万";
const get = (s, n, k) => rows.find((r) => r.scene === s && r.size === n && r.kind === k), sizes = [...new Set(rows.map((r) => r.size))], scenes = [...new Set(rows.map((r) => r.scene))].filter((s) => s !== "crowd");
const f = (x) => (x >= 100 ? x.toFixed(0) : x.toFixed(1)), part = (x) => (x >= 0.1 ? "1/" + (1 / x).toFixed(1) : "1/" + (1 / x).toFixed(0));
const table = (head, body) => { console.log("| " + head.join(" | ") + " |\n|" + head.map(() => "---|").join("")); for (const r of body) console.log("| " + r.join(" | ") + " |"); console.log(); };
const each = (fn) => scenes.flatMap((s) => sizes.map((n) => [NAME[s], wan(n), ...fn(s, n)])), avg = (s, n, key) => KINDS.reduce((a, k) => a + get(s, n, k)[key], 0) / 3;
console.log("### 一次查询的时间（微秒，中位 / 最坏）和它是全扫的几分之一（中位）\n");
table(["场景", "面数", "全扫", "圈里有几样", ...KINDS.map((k) => k)], each((s, n) => [f(avg(s, n, "full")), `${f(get(s, n, "aabb").hits)} / ${get(s, n, "aabb").hitsWorst}`, ...KINDS.map((k) => { const w = get(s, n, k).ways.edges; return `${f(w.us)} / ${f(w.worst)}，${part(w.ratio)}`; })]));
console.log("### 走过的节点、交回的候选（中位 / 最坏）\n");
table(["场景", "面数", ...KINDS.flatMap((k) => [k + " 节点", k + " 候选"])], each((s, n) => KINDS.flatMap((k) => { const w = get(s, n, k).ways.edges; return [`${w.nodes} / ${w.nodesWorst}`, `${w.cand} / ${w.candWorst}`]; })));
console.log("### 建的时间（毫秒）和内存（MB）\n");
table(["场景", "面数", "边数", ...KINDS.map((k) => k)], each((s, n) => [get(s, n, "aabb").edges, ...KINDS.map((k) => { const r = get(s, n, k); return `${f(r.build)}，${(r.bytes / 1e6).toFixed(1)}`; })]));
console.log("### 三棵树各问一遍（each）、只要最近的 32 个（K），微秒，中位 / 最坏\n");
table(["场景", "面数", ...KINDS.map((k) => k + " each"), ...KINDS.map((k) => k + " K")], each((s, n) => [...KINDS.map((k) => { const w = get(s, n, k).ways.each; return `${f(w.us)} / ${f(w.worst)}`; }), ...KINDS.map((k) => { const w = get(s, n, k).ways.K; return `${f(w.us)} / ${f(w.worst)}`; })]));
console.log("### 拥挤：整个模型缩进圈里\n");
const W = { edges: "都不用", K: "K = 32", pixel: "一像素一团", "K+pixel": "两条一起" };
table(["面数", "全扫", "规则", ...KINDS.map((k) => k + " 微秒"), "全扫的几分之一（obb）", "节点（obb）", "候选（obb）", "交回几样（obb）"], sizes.flatMap((n) => Object.entries(W).map(([w, label]) => [wan(n), f(avg("crowd", n, "full")), label, ...KINDS.map((k) => { const v = get("crowd", n, k).ways[w]; return `${f(v.us)} / ${f(v.worst)}`; }), part(get("crowd", n, "obb").ways[w].ratio), ...["nodes", "cand", "back"].map((x) => { const v = get("crowd", n, "obb").ways[w]; return `${v[x]} / ${v[x + "Worst"]}`; })])));
