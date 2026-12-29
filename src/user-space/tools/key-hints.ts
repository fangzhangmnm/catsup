// src/user-space/tools/key-hints.ts —— 提示行上「按什么做什么」那一排怎么拼（UX 表第 6 件，2026-11-30）。
// created 2026-11-30 by Claude Opus 5.5。手势基座讨论收束第 5 条（user 11-30「非常需要，然后 blender 的那个显示按键的插件我们也默认做」）：
//   状态栏提示跟着光标下面是什么变、显示按键。手势基座图第六节：提示行由底座照这一刻的工具和光标下的东西给。
// 纯函数：底座递「这一刻是什么样」进来，这里交回一排 KeyHint；不读文档、不认识哪一把工具。
//   · 没在手势里：工具的表里光标下那一行（点 / 边 / 面 / 别的部件 / 什么都没有）+ any 那一行 + 全局的「右键 = 菜单」。
//   · 拖着：松手（笔 = 抬笔）落定；这一下手势自己的几格；工具读了锁 = 「X Y Z 锁轴」；问了吸不吸 = 「按住 Ctrl 这一下吸附反过来」；收打数 = 「打数」；Esc 取消。
//   · 等着（多步手势的下一下 / 键盘起手）：键盘起手 = 点一下落定；多步 = 再点最后那个点或回车完成、笔抬起全部落定（点一下做什么工具自己说）；其余同上。
//   · Esc 取消；手势没有自己的右键时鼠标的右键也是取消（有自己的右键 = 工具在自己那几格里说右键做什么）。
// 规矩本身在底座（base.ts 文件头「全局规则」）；这里只照着说，改了规矩两处一起改。
import { uiText } from "../../controller/ui-language.ts";
import type { Device } from "../input-abstraction/index.ts";
import type { KeyHint, ToolKeys, Under } from "./tool.ts";

export interface KeyHintInput {
  readonly device: Device;
  /** 没在手势里时：光标下是什么、手上那把工具的表。 */
  readonly under: Under;
  readonly toolKeys: ToolKeys | undefined;
  /** 在手势里时这一下的样子；没在手势里 = null。 */
  readonly gesture: null | {
    readonly phase: "drag" | "wait";
    readonly keyed: boolean;
    readonly own: readonly KeyHint[];
    /** 这一下工具读过锁 / 问过吸不吸 / 收不收打数 / 有没有自己的右键。 */
    readonly usesLock: boolean;
    readonly usesSnap: boolean;
    readonly typed: boolean;
    /** 打数认份数（ToolGesture.typedRepeats）。 */
    readonly repeats?: boolean;
    readonly secondary: boolean;
  };
}

export function composeKeys(s: KeyHintInput): readonly KeyHint[] {
  const mouse = s.device === "mouse", pen = s.device === "pen";
  const g = s.gesture;
  if (!g) {
    const out = [...(s.toolKeys?.[s.under] ?? []), ...(s.toolKeys?.any ?? [])];
    if (mouse) out.push({ keys: uiText("右键", "Right click"), does: uiText("菜单", "Menu") });
    return out.filter((k) => mouse || !/右键/.test(k.keys));
  }
  const out: KeyHint[] = [];
  if (g.phase === "drag") out.push({ keys: pen ? uiText("抬笔", "Lift pen") : uiText("松手", "Release"), does: uiText("落定", "Confirm") });
  else if (g.keyed) out.push({ keys: uiText("点", "Click"), does: uiText("落定", "Confirm") });
  else {
    out.push(...g.own, { keys: uiText("再点最后那个点 / 回车", "Click last point / Enter"), does: uiText("完成", "Finish") });   // 「点」这一下做什么（下一个刀点 / 落定）由工具在自己那几格里说，排在前面
    if (pen) out.push({ keys: uiText("抬笔", "Lift pen"), does: uiText("全部落定", "Confirm all") });
  }
  if (g.phase === "drag" || g.keyed) out.push(...g.own);
  if (g.usesLock) out.push({ keys: "X Y Z", does: uiText("锁轴（Shift = 锁面）", "Lock axis (Shift for plane)") });
  if (g.usesSnap && !pen) out.push({ keys: uiText("按住 Ctrl", "Hold Ctrl"), does: uiText("这一下吸附反过来", "Toggle snapping") });
  if (g.typed) out.push({ keys: uiText("打数", "Type"), does: g.repeats ? uiText("照数做（量 /N、量 *N = 分成 N 份 / 重复 N 次）", "Value (/N divides, *N repeats)") : uiText("照数做", "Set value") });
  out.push({ keys: mouse && !g.secondary ? uiText("Esc / 右键", "Esc / Right click") : "Esc", does: uiText("取消", "Cancel") });
  return out.filter((k) => mouse || !/右键/.test(k.keys));
}
