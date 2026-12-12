// 屏幕上的修饰键（工具栏上的 Shift 钮，2026-12-11）。created 2026-12-11 by Claude Opus 5.5。
//   ① 硬件驱动层的那一份：按住才算（不是按一下锁住）；两处按着 = 都松开才算松开；松开、按下各报一次。
//   ② 按着 Shift 按下 = 交给「选」不再只限鼠标（立场表 selectsFirst；笔、手指以前没有 Shift 走不到这一格）。
//   各把工具这一刻 Shift 是什么意思在 tool-base.test.ts「⑯」。
import { describe, it, eq } from "./runner.mjs";
import { OnScreenKeys, hasTouchScreen } from "../src/user-space/input-abstraction/index.ts";
import { selectsFirst } from "../src/controller/stance.ts";

describe("屏幕上的修饰键（2026-12-11）", () => {
  it("① 按住才算：按下 = 按着、松开 = 松开；两处按着要都松开；没按着的松开不报", () => {
    const k = new OnScreenKeys(), log: string[] = [];
    k.listen((key, down) => log.push(`${key}${down ? "↓" : "↑"}`));
    eq(k.held().shift, false, "开始没按着");
    k.press("shift"); eq(k.held().shift, true, "按下 = 按着");
    k.press("shift"); eq(log.join(" "), ["shift↓"].join(" "), "第二处按下不再报");
    k.release("shift"); eq(k.held().shift, true, "还有一处按着");
    k.release("shift"); eq(k.held().shift, false, "都松开了");
    k.release("shift"); eq(log.join(" "), ["shift↓", "shift↑"].join(" "), "没按着的松开不报");
    k.press("shift"); k.releaseAll(); eq(k.held().shift, false, "失焦全部松开");
    eq(log.join(" "), ["shift↓", "shift↑", "shift↓", "shift↑"].join(" "), "全部松开也报一次");
  });
  it("② 按着 Shift / Ctrl 按下 = 交给「选」，哪种设备都一样；按在抓不到的地方照旧只给鼠标", () => {
    const none = { shift: false, ctrl: false }, shift = { shift: true, ctrl: false };
    for (const d of ["mouse", "pen", "finger"] as const) eq(selectsFirst(d, false, shift), true, `${d} + Shift`);
    eq(selectsFirst("pen", false, none), false, "笔不按 Shift = 先问工具");
    eq(selectsFirst("pen", true, none), false, "笔按在抓不到的地方 = 先问工具（UX30 照旧）");
    eq(selectsFirst("mouse", true, none), true, "鼠标按在抓不到的地方 = 选");
  });
  it("③ 「…」钮（2026-12-11 晚）：点一下报一次，不改按着的修饰键；拆掉之后不再报", () => {
    const k = new OnScreenKeys(), log: string[] = [];
    const off = k.listenTap((key) => log.push(key));
    k.tap("menu"); k.tap("menu");
    eq(log.join(" "), "menu menu", "点两下报两次");
    eq(k.held().shift, false, "不碰修饰键");
    off(); k.tap("menu");
    eq(log.length, 2, "拆掉之后不报");
  });
  it("④ 有没有触屏 = 报的触点数 > 0（屏幕上的钮只在触屏设备上给）", () => {
    eq(hasTouchScreen({ maxTouchPoints: 5 }), true, "iPad");
    eq(hasTouchScreen({ maxTouchPoints: 0 }), false, "台式机");
    eq(hasTouchScreen({}), false, "不报 = 没有");
  });
});
