// src/app/ui/window-placement.ts —— 一扇窗第一次打开摆在哪：不落在已经开着的窗上。纯函数，不碰 DOM。
// created 2026-12-10 by Claude Fable 5.2（窗口系统整理；user 12-10：「有时候窗口的相互防遮挡会行为比较奇怪」——
//   物件设置窗口和视图设置窗口第一次打开落在同一个位置，后开的整个盖住先开的）。
// 只管「人还没摆过」的那一次；人拖过的窗照拖到的位置，不再挪。
// 规则（照先后试，第一个不和别的窗相交的就用）：
//   ① 想要的位置（先钳进视口）；
//   ② 往左挪到相交的那几扇窗的左边、留一条缝；③ 往右挪到它们的右边；④ 往下挪到它们的下面；
//   ⑤ 都放不下：从想要的位置起往右下错开（cascade），每次错开一个标题栏的高度，直到左上角不和别的窗的左上角叠在一起——每扇窗的标题栏都露着、点得到。

export interface WindowRect { readonly left: number; readonly top: number; readonly w: number; readonly h: number }
/** 窗和窗之间留的缝（CSS px）。 */
export const WINDOW_GAP = 8;
/** 错开的步长（CSS px）：一个标题栏的高度。 */
export const CASCADE_STEP = 32;

const meets = (a: WindowRect, b: WindowRect): boolean => a.left < b.left + b.w && b.left < a.left + a.w && a.top < b.top + b.h && b.top < a.top + a.h;

export function firstOpenSpot(want: WindowRect, others: readonly WindowRect[], viewport: { readonly w: number; readonly h: number }): { left: number; top: number } {
  const fit = (left: number, top: number): WindowRect => ({ left: Math.max(0, Math.min(viewport.w - want.w, left)), top: Math.max(0, Math.min(viewport.h - want.h, top)), w: want.w, h: want.h });
  const start = fit(want.left, want.top);
  const hit = (r: WindowRect): WindowRect[] => others.filter((o) => meets(r, o));
  const at = (r: WindowRect): { left: number; top: number } => ({ left: r.left, top: r.top });
  if (!hit(start).length) return at(start);
  const moves: readonly ((h: readonly WindowRect[], r: WindowRect) => WindowRect)[] = [
    (h, r) => ({ ...r, left: Math.min(...h.map((o) => o.left)) - WINDOW_GAP - r.w }),        // ② 左边
    (h, r) => ({ ...r, left: Math.max(...h.map((o) => o.left + o.w)) + WINDOW_GAP }),        // ③ 右边
    (h, r) => ({ ...r, top: Math.max(...h.map((o) => o.top + o.h)) + WINDOW_GAP }),          // ④ 下面
  ];
  const inside = (r: WindowRect): boolean => r.left >= 0 && r.top >= 0 && r.left + r.w <= viewport.w && r.top + r.h <= viewport.h;
  for (const move of moves) {
    let r = start;
    for (let i = 0; i < others.length; i++) {
      r = move(hit(r), r);
      if (!inside(r)) break;
      if (!hit(r).length) return at(r);
    }
  }
  const stacked = (r: WindowRect): boolean => others.some((o) => Math.abs(o.left - r.left) < CASCADE_STEP && Math.abs(o.top - r.top) < CASCADE_STEP);
  let r = start;
  for (let i = 1; i <= others.length && stacked(r); i++) r = fit(start.left + i * CASCADE_STEP, start.top + i * CASCADE_STEP);
  return at(r);
}
