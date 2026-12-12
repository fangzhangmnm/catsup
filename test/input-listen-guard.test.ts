// test/input-listen-guard.test.ts —— 输入模块的第二层守卫（输入模块施工单第 19 刀）。created 2026-12-11 by Claude Opus 5.5。
//   第一层 = test/input-module-entry-guard.test.ts（import：两个目录以外只从 input-abstraction/index.ts 取）。
//   这一层管监听：从 src/app/boot.ts 走得到的代码里，src/user-space/input-devices/、src/user-space/input-abstraction/ 以外
//   不许在 window、document、画布上听指针、键盘、滚轮、右键（user 2026-12-11：「输入模块以外，从 boot.ts 能走到的代码，不许在 window、document、画布上听指针、键盘、滚轮、右键。
//   在自己的界面元素上听可以，输入框里的回车、Esc 也可以」）。界面元素在自己身上听、输入框听自己的键，监听挂在那个元素上，不归这条管。
//   原来 interaction-ui-interface.test.ts 里「键盘只在输入抽象层听」（只扫 boot.ts、ui-adapter/、interaction/ 里的 keydown 字样）并进了这一条。
//   怎么认：顺着相对路径的 import 从 boot.ts 走；去掉注释之后找 addEventListener / on<事件> =，看挂在谁身上。
//   挂在谁身上只看字面：window、self、globalThis、document（和它的 body、documentElement）、ownerDocument、defaultView、不写对象的 addEventListener（= window）、名字里带 canvas 的。
//   换了个变量名转手的（比如把 window 当参数递进去）认不出来——那是在输入模块里才该有的写法（attachInput 收 window）。
//   第三方的字节（vendor/）不看；内部库（@internal/*，经包名 import）不在这个仓里，不看。
import { describe, it, assert } from "./runner.mjs";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; existsSync(p: string): boolean };
const path = (await import("node:path" as string)) as { posix: { normalize(p: string): string; join(...p: string[]): string; dirname(p: string): string } };

const ENTRY = "src/app/boot.ts";
const INPUT_MODULE = ["src/user-space/input-devices/", "src/user-space/input-abstraction/"];
/** 输入的事件：指针（含老的 mouse、touch）、键盘、滚轮、右键、点。 */
const INPUT_EVENT = /^(pointer\w+|gotpointercapture|lostpointercapture|mouse\w+|touch\w+|key(down|up|press)|wheel|mousewheel|contextmenu|click|dblclick|auxclick)$/;
/** 整页的对象和画布。 */
const PAGE_TARGET = /^(window|self|globalThis|document|document\.body|document\.documentElement|[\w$.]*\.ownerDocument|[\w$.]*\.defaultView|[\w$]*[cC]anvas[\w$]*)$/;

/** 从 boot.ts 顺着相对 import 走得到的文件（第三方的 vendor/ 不算）。 */
function reachable(): string[] {
  const seen = new Set<string>(), queue = [ENTRY];
  while (queue.length) {
    const f = queue.pop()!;
    if (seen.has(f) || !fs.existsSync(f)) continue;
    seen.add(f);
    for (const m of fs.readFileSync(f, "utf8").matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g)) {
      const to = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]!));
      if (/\.(ts|mts|js|mjs)$/.test(to) && !/(^|\/)vendor\//.test(to)) queue.push(to);
    }
  }
  return [...seen];
}

/** 去掉注释（字符串里的 `://` 不当注释）。 */
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");

/** 一段代码里挂在整页、画布上的输入监听：「事件 @ 对象」。事件不是字面量的（循环里递的）也算，看不出是哪一种就当它是。 */
function pageInputListeners(src: string): string[] {
  const c = code(src), out: string[] = [];
  for (const m of c.matchAll(/addEventListener\(\s*(?:["'`](\w+)["'`]|([\w$.]+)\b(?!\s*:))/g)) {
    const type = m[1], before = c.slice(0, m.index);
    const dot = /\.\s*$/.test(before), target = dot ? (/([\w$]+(?:\([^()]*\))?(?:\s*\.\s*[\w$]+)*)\s*\.\s*$/.exec(before)?.[1] ?? "?").replace(/\s+/g, "") : "window";
    if (!dot && /[\w$]$/.test(before)) continue;   // removeEventListener 之类的别的名字里撞上的
    if (type !== undefined && !INPUT_EVENT.test(type)) continue;
    if (PAGE_TARGET.test(target)) out.push(`${type ?? m[2]} @ ${target}`);
  }
  for (const m of c.matchAll(/\b([\w$.]+)\s*\.\s*on(\w+)\s*=(?!=)/g)) if (INPUT_EVENT.test(m[2]!) && PAGE_TARGET.test(m[1]!)) out.push(`${m[2]} @ ${m[1]}`);
  return out;
}

describe("输入模块的第二层守卫：监听", () => {
  it("认得出：挂在整页、画布上的认、挂在自己元素上的不认", () => {
    const hit = (s: string): number => pageInputListeners(s).length;
    assert(hit(`window.addEventListener("keydown", f, true);`) === 1, "window");
    assert(hit(`addEventListener("wheel", f);`) === 1, "不写对象 = window");
    assert(hit(`document.addEventListener("pointerdown", f);`) === 1 && hit(`document.body.addEventListener("click", f);`) === 1, "document");
    assert(hit(`canvas.addEventListener("contextmenu", f);`) === 1 && hit(`window.onkeydown = f;`) === 1, "画布、on<事件>");
    assert(hit(`for (const t of T) window.addEventListener(t, f);`) === 1, "事件不是字面量");
    assert(hit(`btn.addEventListener("click", f); inp.addEventListener("keydown", f); window.addEventListener("resize", f); x.removeEventListener("keydown", f);`) === 0, "自己的元素、不是输入的事件");
    assert(hit(`type B = { addEventListener(t: string, cb: () => void): void };`) === 0, "类型里的声明不算");
    assert(hit(`// window.addEventListener("keydown", f)\n/* document.addEventListener("click", f) */`) === 0, "注释里的不算");
  });
  it("从 src/app/boot.ts 走得到的代码里，输入模块以外不在 window、document、画布上听指针、键盘、滚轮、右键", () => {
    const files = reachable();
    assert(files.length > 100 && files.includes("src/user-space/ui-adapter/index.ts"), `从 boot.ts 只走到了 ${files.length} 个文件`);
    const bad: string[] = [];
    for (const f of files) {
      if (INPUT_MODULE.some((d) => f.startsWith(d))) continue;
      for (const l of pageInputListeners(fs.readFileSync(f, "utf8"))) bad.push(`${f}：${l}`);
    }
    assert(bad.length === 0, `这些地方在整页、画布上听输入（输入只在 src/user-space/input-devices/ 听，经 attachInput 交出去；要看不拿走 = attachInput 的 watch；点外面关菜单 = 开着的菜单的名册）：\n${bad.join("\n")}`);
  });
});
