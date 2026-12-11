// 守卫：键盘归画布时放回浏览器的白名单（src/user-space/input-abstraction/hardware-driver/keyboard-input-router.ts 的 returnedToBrowser）不许和键表（src/controller/keymap.ts）撞。
// created 2026-12-02 by Claude Opus 5.5。起因：v0.19.168 把 Ctrl+R 放进白名单，Ctrl+R 是环切，按下去页面刷新、模型没了。
// user 12-02：「结构上补一条守卫测试：白名单里的键不许和键表里的键撞」。往白名单加键、往键表加键，撞了就红。
import { describe, it, assert } from "./runner.mjs";
import { ALL_LAYERS } from "../src/controller/keymap.ts";
import { returnedToBrowser } from "../src/user-space/input-abstraction/hardware-driver/keyboard-input-router.ts";

/** 键表的和弦（ctrl+ / alt+ / shift+ 前缀 + 名字）→ 白名单问的那一下。功能键的名字在键表里是小写（f5），浏览器给的是 F5。 */
function chordToKey(chord: string): { key: string; mods: { shift: boolean; ctrl: boolean; alt: boolean } } {
  const plusKey = chord.endsWith("++") || chord === "+";   // 键本身是「+」（ctrl+shift++）
  const parts = (plusKey ? chord.slice(0, -1) : chord).split("+"), name = plusKey ? "+" : parts[parts.length - 1]!, mods = new Set(parts.slice(0, plusKey ? undefined : -1).filter(Boolean));
  const key = /^f\d+$/.test(name) ? name.toUpperCase() : name;
  return { key, mods: { shift: mods.has("shift"), ctrl: mods.has("ctrl"), alt: mods.has("alt") } };
}

describe("白名单和键表不撞", () => {
  it("键表里每一层的每一个和弦都不放回浏览器", () => {
    for (const layer of ALL_LAYERS) for (const b of layer.bindings) {
      if (b.chord === "*") continue;   // 打数那一层的通配，不是一个键
      assert(!returnedToBrowser(chordToKey(b.chord)), `${b.chord}（${layer.id}：${b.label}）在放回浏览器的白名单里，按下去会被浏览器拿走`);
    }
  });
});
