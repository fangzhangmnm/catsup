// src/app/ui/open-menus.ts —— 开着的菜单的名册：网页上弹出来的菜单（弹出菜单、下拉层和子菜单、多级菜单、右键弹出的那一页）开着时登记一行，关了退名册。
// created 2026-12-11 by Claude Opus 5.5（输入模块施工单第 17 刀；user 12-11「点外面关菜单只留一处，归交互内核。设备层把每一下按下都报上来，带上落在哪里。
//   菜单开着时，这一下只关菜单、被吃掉。现在管这件事的五处都收掉」）。
//   以前每个菜单零件各自在 document 上挂一个 pointerdown，按在外面就关自己（四份）；现在零件只登记「我的地盘是哪几块、怎么关」，
//   「按下这一下要不要关菜单、吃不吃」由交互内核定（kernel.ts 的 pressAnywhere）。交互内核经 openMenusPort 问这里，不认识网页。
//   落点 = 那一下按下的 composedPath（设备层原样交上来、对交互内核不透明，只有这里看得懂）。

export interface OpenMenu {
  /** 这一下按下（composedPath）落在这个菜单的地盘里：菜单本身、打开它的那颗钮、从它开出来的下一层。 */
  contains(path: readonly EventTarget[]): boolean;
  /** 关掉（按在外面时交互内核叫）。 */
  close(): void;
}

const menus: OpenMenu[] = [];

/** 菜单开了：登记一行；返回退名册（关的时候叫，叫两次没事）。 */
export function registerOpenMenu(m: OpenMenu): () => void {
  menus.push(m);
  return () => { const i = menus.indexOf(m); if (i >= 0) menus.splice(i, 1); };
}

const pathOf = (where: unknown): readonly EventTarget[] => (Array.isArray(where) ? where as EventTarget[] : []);

/** 交互内核的口（InteractionKernelDeps.menus，形状照 kernel.ts 的 OpenMenusPort；这里不 import 交互内核）。 */
export const openMenusPort: { open(): boolean; inside(where: unknown): boolean; closeOutside(where: unknown): boolean } = {
  open: () => menus.length > 0,
  inside: (where) => { const path = pathOf(where); return menus.some((m) => m.contains(path)); },
  closeOutside(where) {
    const path = pathOf(where), outside = menus.filter((m) => !m.contains(path));
    for (const m of outside) m.close();   // 关的时候各自退名册
    return outside.length > 0;
  },
};
