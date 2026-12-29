// src/user-space/interaction/rename-step.ts —— 「改名」这一步的规矩：两头的空白去掉；空的 = 不改、说一句；和现在一样 = 什么都不做；别的 = 一步、进撤销。只有这一份。
// created 2026-12-17 by Claude Opus 5.5（层次控件工单第 1 刀：从 asset-name.ts 的 renameAsset 里提出来，大纲窗的公共层和物件设置窗口共用）。不认识被改名的是什么。
import { uiText } from "../../controller/ui-language.ts";
import type { ApiCall } from "../../systems/api/index.ts";

/** now = 现在起的名字（没起 = null）；calls = 改成这个名字要跑什么。 */
export function renameStep(to: string, now: string | null, calls: (name: string) => readonly ApiCall[], d: { step(calls: readonly ApiCall[], label: string, o?: { readonly done?: string }): boolean; refuse(text: string): void }): void {
  const name = to.trim();
  if (name === "") { d.refuse("改名：名字是空的，没改"); return; }
  if (name === now) return;
  d.step(calls(name), uiText("改名", "Rename"), { done: `改名：「${name}」` });
}
