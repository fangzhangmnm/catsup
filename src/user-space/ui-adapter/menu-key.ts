// src/user-space/ui-adapter/menu-key.ts —— 顶栏的右键钮（右键的昵称【...】）：排在「层级 · 物体 · 模式」后面。
// created 2026-12-12 by Claude Opus 5.5（绘制工单第 19 刀；user 12-12「右键搬到物体和模式右边，所以顺序正好是层次（文件里面所有的东西），物体（当前的东西），
//   物体编辑模式，右键（共同关注的子集）」）。原来在 ☰ 下面那一行（on-screen-keys.ts，2026-12-11）。
// 点了交给 tapKey（壳接到输入模块，交成右键音位），不经交互内核的 act；哪把工具里都有意思，给了 tapKey 就常露。
// 给不给 tapKey 由壳照「这台设备有没有触屏」定（user 12-11「这个和shift都是只有触屏的时候才会有的」），这里不认设备。没给 = 不摆。
import { uiText } from "../../controller/ui-language.ts";
import { mountOnScreenKeyRow } from "../../app/ui/on-screen-key-row.ts";
import type { AdapterPart } from "./part.ts";

const MENU = "menu";

/** after = 钮插在谁后面（左上那一排的工作台下拉）。 */
export function menuKeyPart(after: HTMLElement, tapKey?: (key: "menu") => void): AdapterPart {
  if (!tapKey) return { sync() {}, close() {} };
  const host = document.createElement("span"); host.className = "hud-menu-key";
  after.after(host);
  const row = mountOnScreenKeyRow(host, { latch: () => {}, tap: (id) => { if (id === MENU) tapKey("menu"); } });
  row.set({ tap: { id: MENU, label: uiText("右键", "Right click"), icon: "more", title: "点一下 = 右键（在最后点过的地方弹菜单；手势里和右键一样）" } });
  return { sync() {}, close() { row.close(); host.remove(); } };
}
