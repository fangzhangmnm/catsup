// src/app/ui/line-break.ts —— 界面小部件「断行」：一串东西放不进一行时在哪里断（user 2026-12-03「好好的做一个深模块窄接口管一下断行，特别是xyz排比的时候」）。
// created 2026-12-03 by Claude Opus 5.5。
// 规矩只在这里（调用的人只说「哪几样是一组」，不管怎么断）：
//   ① 只在组和组之间断：同一个 group 名字、连着的几样是一组（X Y Z 一组、XY YZ ZX 一组）；glue: "prev" = 和前一样黏在一起（条末尾的「…」不单独掉下去）。
//   ② 先求最少的行数，再在这个行数里让各行一样长（最长的那一行尽量短）——所以不会出现「第一行满满、第二行孤零零一颗」。
//   ③ 一组本身比一行还宽 = 它单独一行（不在组里面断）。
// 两层：breakLines 只做算术（宽度进、每行从第几样到第几样出；node 里能跑）；layoutLines 量 DOM、把元素分进一行一行的 div。
// 宽度变了要重排 = 调用的人在窗口变大小时再叫一次 layoutLines（这里不挂监听，免得收不干净）。

export interface BreakItem {
  /** 这一样的宽（像素）。 */
  readonly width: number;
  /** 连着的、同名的几样是一组，组里面不断。 */
  readonly group?: string;
  /** 和前一样黏在一起（不在它前面断）。 */
  readonly glue?: "prev";
}

/** 每一行 = [从第几样, 到第几样)（左闭右开）。gap = 同一行里两样之间的空。 */
export function breakLines(items: readonly BreakItem[], maxWidth: number, gap: number): readonly (readonly [number, number])[] {
  if (!items.length) return [];
  // 先并成不能拆的「块」
  const units: { from: number; to: number; w: number }[] = [];
  items.forEach((it, i) => {
    const last = units[units.length - 1], prev = items[i - 1];
    const joins = last && (it.glue === "prev" || (it.group !== undefined && prev?.group === it.group));
    if (joins) { last.to = i + 1; last.w += gap + it.width; } else units.push({ from: i, to: i + 1, w: it.width });
  });
  const n = units.length;
  const span = (a: number, b: number): number => { let w = 0; for (let k = a; k < b; k++) w += units[k]!.w + (k > a ? gap : 0); return w; };
  // 最少几行（贪心：能放就放；一块本身就超宽 = 单独一行）
  let lines = 0;
  for (let a = 0; a < n; ) { let b = a + 1; while (b < n && span(a, b + 1) <= maxWidth) b++; lines++; a = b; }
  // 在这个行数里让最长的一行尽量短（n 不大，直接 DP：best[k][i] = 前 i 块分成 k 行时最长那一行的最小值）
  const INF = Infinity, best: number[][] = Array.from({ length: lines + 1 }, () => new Array<number>(n + 1).fill(INF)), cut: number[][] = Array.from({ length: lines + 1 }, () => new Array<number>(n + 1).fill(-1));
  best[0]![0] = 0;
  for (let k = 1; k <= lines; k++) for (let i = 1; i <= n; i++) for (let j = k - 1; j < i; j++) {
    const w = span(j, i);
    if (w > maxWidth && i - j > 1) continue;   // 超宽只许是一块单独一行
    const v = Math.max(best[k - 1]![j]!, w);
    if (v < best[k]![i]!) { best[k]![i] = v; cut[k]![i] = j; }
  }
  const out: [number, number][] = [];
  for (let k = lines, i = n; k > 0; k--) { const j = cut[k]![i]!; out.unshift([units[j]!.from, units[i - 1]!.to]); i = j; }
  return out;
}

/** 一块东西最多能有多宽（像素）：临时把它拉满（宽 = 100vw，照样受它自己的 max-width 管）、量完还原。
 *  一块跟着内容缩的东西（右下角的工具仪表盘）此刻的宽不是「一行最多多宽」——拿此刻的宽来断，会越断越窄（user 2026-12-03「小窗不应该那么高，还是尽量宽而不是高」）。 */
export function maxWidthOf(el: HTMLElement): number {
  const keep = el.style.width;
  el.style.width = "100vw";
  const w = el.getBoundingClientRect().width;
  el.style.width = keep;
  return w;
}
export interface LineItem {
  readonly el: HTMLElement;
  readonly group?: string;
  readonly glue?: "prev";
}
/**
 * 把 items 摆进 host：一行一个 div.line（样子归调用的人的样式：对齐、行距）。maxWidth = 一行最多多宽（像素）；gap = 同一行里两样之间的空（和样式里的 gap 写成同一个数）。
 * host 要已经在页面上（要量宽度）。
 */
export function layoutLines(host: HTMLElement, items: readonly LineItem[], maxWidth: number, gap: number): void {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;display:flex;white-space:nowrap;left:0;top:0";
  probe.className = "line";
  host.replaceChildren(probe);
  for (const it of items) probe.appendChild(it.el);
  const widths = items.map((it) => it.el.getBoundingClientRect().width);
  probe.remove();
  host.replaceChildren(...rowsOf(items, widths, maxWidth, gap).map(([a, b]) => { const line = document.createElement("div"); line.className = "line"; for (let i = a; i < b; i++) line.appendChild(items[i]!.el); return line; }));
}
const rowsOf = (items: readonly LineItem[], widths: readonly number[], maxWidth: number, gap: number) =>
  breakLines(items.map((it, i) => ({ width: widths[i]!, ...(it.group ? { group: it.group } : {}), ...(it.glue ? { glue: it.glue } : {}) })), Math.max(1, maxWidth), gap);
/** 已经用 layoutLines 摆好的 items 现在还断在原来的地方吗（里面的字变了、宽度变了之后问）。原地量，不挪任何元素；断的地方变了才要再叫 layoutLines（它会挪元素）。 */
export function linesStillFit(host: HTMLElement, items: readonly LineItem[], maxWidth: number, gap: number): boolean {
  const rows = rowsOf(items, items.map((it) => it.el.getBoundingClientRect().width), maxWidth, gap), lines = [...host.children];
  return rows.length === lines.length && rows.every(([a, b], k) => lines[k]!.children.length === b - a && lines[k]!.firstElementChild === items[a]!.el);
}
