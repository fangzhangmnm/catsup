// src/workpiece-view/drawn.ts —— 实例化物体的表里一行画不画（第五十二刀；统筹 11-26：只写这一处，显示和吸附都用它，不当元婴的口）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。不 import 任何东西（照结构写的类型：表的读法里这三样）。
// 藏着（一路传下来）、找不到 = 不画；有层而那一层的眼睛关着 = 不画。绕回来的那一行自己照画（下面没有行）。锁不归它（锁是能不能改，不是画不画）。
// 以后「只看这一个」「按视口藏」这类往这里长。

/** 一行画不画。t = 实例化物体的表（document.instances(root)）；eyeOpen = 这一层的眼睛开着吗（和显示同一个）。 */
export function drawn<I>(t: { hidden(id: I): boolean; missing(id: I): boolean; layer(id: I): string | null }, id: I, eyeOpen: (layer: string) => boolean): boolean {
  if (t.hidden(id) || t.missing(id)) return false;
  const l = t.layer(id);
  return l === null || eyeOpen(l);
}
