// src/workpiece-view/drawn.ts —— 实例化物体的表里一行画不画（第五十二刀；统筹 11-26：只写这一处，显示和吸附都用它，不当元婴的口）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。不 import 任何东西（照结构写的类型：表的读法里这三样）。
// 藏着（一路传下来）、找不到 = 不画；从它往上到根有一行的层眼睛关着 = 不画。绕回来的那一行自己照画（下面没有行）。锁不归它（锁是能不能改，不是画不画）。
// 以后「只看这一个」「按视口藏」这类往这里长。

/** 表的读法里要的这几样（照结构写，不 import）。 */
type Rows<I> = { hidden(id: I): boolean; missing(id: I): boolean; layer(id: I): string | null; parent(id: I): I | null };
/** 一行为什么不画：藏着（一路传下来）、或者从它往上到根有一行的层眼睛关着 = "hidden"；找不到 = "missing"；画 = null。
 *  眼睛往上一路都看（第五十三刀：以前的走法在层关着的那一行就不往下走，孩子自己换了层也一样不画——照旧）。 */
export function whyNotDrawn<I>(t: Rows<I>, id: I, eyeOpen: (layer: string) => boolean): "hidden" | "missing" | null {
  if (t.hidden(id)) return "hidden";
  for (let p: I | null = id; p !== null; p = t.parent(p)) { const l = t.layer(p); if (l !== null && !eyeOpen(l)) return "hidden"; }
  return t.missing(id) ? "missing" : null;
}
/** 一行画不画。t = 实例化物体的表（document.instances(root)）；eyeOpen = 这一层的眼睛开着吗（和显示同一个）。 */
export function drawn<I>(t: Rows<I>, id: I, eyeOpen: (layer: string) => boolean): boolean { return whyNotDrawn(t, id, eyeOpen) === null; }
