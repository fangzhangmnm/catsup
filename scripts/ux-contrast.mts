// scripts/ux-contrast.mts —— 对比度的建议单：每片画风 × 每个词，画风的函数答出来的颜色在背景上看不看得清。只出建议，不拦提交、不进常驻测试（接口工单第 10 刀）。
// created 2026-12-16 by Claude Opus 5.5。用法：node scripts/ux-contrast.mts [--all]（缺省照标记列；--all = 照画风一片一片列，看得清的也列）
// 怎么算：
//   · 对比度 = WCAG 的相对亮度比（1 = 一样亮，21 = 黑对白）。图形要看得清，WCAG 定的是 3；这里 < 1.5 记「看不见」，1.5–3 记「偏弱」。只比亮暗：同亮不同色的会记低，单子要人看。
//   · 照「自动」那一档答。单色的面板把两边都换成屏自己的两色（照 screen-pixel.ts 同一个算式）；画在屏幕之后的标记不过面板。
//   · 镶了边的不算（镶边就是为了在哪里都看得见）。
//   · 选中的边另外和没选中的边比一次：两样分不开也算看不清。
//   · 和面的对比度没算：面多亮要等画风给出那一样事实（LookFacts 里还没有）。天空盒里取的是画风的值里写的背景色，不是天真的颜色。
import { lookFacts, uxLookOf, type UxQuery, type UxWhich } from "../src/look/ux/index.ts";
import { SORRY } from "../src/look/ux/sorry.ts";
import { lookLeaves } from "../src/look/tree.ts";
import { resolveLook } from "../src/look/stored.ts";
import { editAids } from "../src/user-space/interaction/edit-aids.ts";
import { viewportOf } from "../src/minccino/screen-layout.ts";

type Rgb = readonly [number, number, number];
const rgb = (h: number): Rgb => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255], hex = (s: string): Rgb => rgb(parseInt(s.slice(1), 16));
const mix = (a: Rgb, b: Rgb, t: Rgb): Rgb => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t[i]!) as unknown as Rgb;
const lum = (c: Rgb): number => { const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
const ratio = (a: Rgb, b: Rgb): number => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const axis = (which: UxWhich): UxQuery => ({ word: "gizmo", primitive: "line", part: "shaft", which });
const ASK: readonly (readonly [string, UxQuery])[] = [
  ["选中的边", { word: "selected", primitive: "line" }], ["Active 的边", { word: "active", primitive: "line" }], ["选中的点", { word: "selected", primitive: "point" }],
  ["编辑线", { word: "edit_edge", primitive: "line" }], ["软边淡线", { word: "soft_edge", primitive: "line" }], ["没选中的点", { word: "edit_point", primitive: "point" }],
  ["预选", { word: "preselect", primitive: "line" }], ["拾取高亮", { word: "pick", primitive: "line" }], ["将删", { word: "remove", primitive: "line" }],
  ["选中的部件的外框", { word: "selection_box", primitive: "line" }], ["打开的组件的外框", { word: "layer_box", primitive: "line" }],
  ["把手 X", axis("x")], ["把手 Y", axis("y")], ["把手 Z", axis("z")], ["把手 单轴", axis("single")], ["把手 等比", axis("uniform")], ["把手 视线环", { word: "gizmo", primitive: "line", part: "ring", which: "view" }],
  ["吸附 端点", { word: "snap", primitive: "point", which: "endpoint" }], ["吸附 在边上", { word: "snap", primitive: "point", which: "on_edge" }], ["吸附 在面上", { word: "snap", primitive: "point", which: "on_face" }], ["吸附 推断", { word: "snap", primitive: "point", which: "inferred" }],
];
const all = process.argv.includes("--all");
const byMark = new Map<string, { look: string; r: number }[]>();
let bad = 0, weak = 0, excused = 0;
for (const s of SORRY) if (!lookLeaves().some((l) => l.id === s.look)) console.log(`sorry 里的画风「${s.look}」不在入口树里`);
for (const leaf of lookLeaves()) {
  const look = resolveLook(leaf.look).look, facts = lookFacts(look), ux = uxLookOf(facts, { selection: null }, editAids({ mode: "freeform", overlays: true, xray: false })), P = look.pixel, panel = look.screen.panel;
  const cell = P.mode === "fixed" ? viewportOf(P.width / (P.height * P.pixel_aspect)).h / P.height : P.pixel_size;   // 一个渲染像素多少个手感像素（铺满的照 800 高的窗口）
  const shown = (c: Rgb, kept: boolean): Rgb => {   // kept = 量化之后画上去的，留得住颜色
    if (panel.kind !== "reflective_mono" && panel.kind !== "emissive_mono") return c;
    const on = hex(panel.on), dot = hex(panel.dot ?? panel.off), y = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], em = panel.kind === "emissive_mono";
    if (!kept) return mix(on, dot, [y, y, y]);
    const flip = 1 - Math.max(...c) - Math.min(...c), t = em ? (c.map((v) => Math.min(1, Math.max(0, v + flip))) as unknown as Rgb) : c;
    return em ? mix(dot, on, t) : mix(on, dot, t);
  };
  const of = (q: UxQuery): { c: Rgb; rim: boolean } => { const a = ux.answer({ ...q, feel_per_render_pixel: cell }), c = rgb(a.color); return { c: a.pass === "after_screen" ? c : shown(c, a.pass === "after_quantize"), rim: !!a.rim }; };
  const back = shown(rgb(facts.background), false), lines: string[] = [];
  const note = (name: string, word: UxQuery["word"], r: number): void => {
    if (r >= 3 && !all) return;
    if (SORRY.some((s) => s.look === leaf.id && s.word === word)) { excused++; return; }
    if (r < 1.5) bad++; else if (r < 3) weak++;
    if (r < 3) byMark.set(name, [...(byMark.get(name) ?? []), { look: leaf.name, r }]);
    lines.push(`    ${r < 1.5 ? "看不见" : r < 3 ? "偏弱  " : "      "} ${r.toFixed(1).padStart(4)}  ${name}`);
  };
  for (const [name, q] of ASK) { const m = of(q); if (!m.rim) note(name, q.word, ratio(m.c, back)); }
  note("选中的边，对没选中的边", "selected", ratio(of(ASK[0]![1]).c, of(ASK[3]![1]).c));
  if (all && lines.length) console.log(`${leaf.name}（${leaf.id}）\n${lines.join("\n")}`);
}
if (!all) for (const [name, hits] of [...byMark].sort((a, b) => Math.min(...a[1].map((h) => h.r)) - Math.min(...b[1].map((h) => h.r)))) {
  const show = (from: number, to: number): string => hits.filter((h) => h.r >= from && h.r < to).sort((a, b) => a.r - b.r).map((h) => `${h.look} ${h.r.toFixed(1)}`).join("、");
  console.log(`${name}${show(0, 1.5) ? `\n    看不见：${show(0, 1.5)}` : ""}${show(1.5, 3) ? `\n    偏弱：  ${show(1.5, 3)}` : ""}`);
}
console.log(`\n看不见 ${bad} 处，偏弱 ${weak} 处，写了 sorry 的 ${excused} 处。只是建议；哪一样是有意的 = 在 src/look/ux/sorry.ts 写一行。`);
