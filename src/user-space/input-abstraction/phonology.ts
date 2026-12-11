// src/user-space/input-abstraction/phonology.ts —— 音系：这一刻交出去的音位怎么从输入设备模型里归出来（交互内核照手上的工具答）。
// created 2026-12-11 by Claude Opus 5.5（施工单 ai-docs/20261211-input-module-workorder.md 第 3 刀；图 = golden《输入模块的定义》第五节）。
// 原来是两个口（penPress()、longPressMenu()），说的都是这一件事，并成一个。
// 默认音系把笔的轻按、重按并成一个（user 12-11 tentative「给一张默认的音系（杨过默认把轻按、重按并成一个），要区分的工具自己声明」）。
// 工具自己声明 = ToolClass.phonology（src/user-space/tools/tool.ts），只写和默认不一样的格子；交互内核照手上那把工具答（施工单第 14 刀，2026-12-11）。
//
// 交出去的音位（golden 第六节）和代码里的名字：
//   悬停 = pointer kind "hover"；点选 = "press"（没拖成的那一下另报 "tap"）；拖 = "dragStart" / "drag"；松开 = "release"；
//   按住当中的又一下点选（笔的重按）= "repress"；右键 = rightClick()（手势里外都是这一个口，弹菜单还是问工具归交互内核；施工单第 16 刀）；
//   取消（Esc）= cancel()、确定（回车）= confirm()（confirm-cancel.ts，施工单第 15 刀）；键 = key()；视角 = look()（LookInput）；滚轮 = wheel()；多指轻点 = multiFingerTap()。
//   pointer kind "cancel" / "leave" 是这一下指针丢了、移出画布，不是音位「取消」。

export interface Phonology {
  /** 笔的轻按：「press」= 碰到就算点选（默认，轻重并成一个）；「hover」= 轻按是悬停、重按才算点选（刀、环切、面……）。 */
  readonly penLight: "press" | "hover";
  /** 笔、手指长按：「rightClick」= 认成右键，这一下余下的都归它（只在选择工具里）；「none」= 不认（别的工具里停住是在瞄准）。 */
  readonly longPress: "rightClick" | "none";
}
/** 默认音系。 */
export const DEFAULT_PHONOLOGY: Phonology = { penLight: "press", longPress: "none" };
