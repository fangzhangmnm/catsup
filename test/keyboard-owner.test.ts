// test/keyboard-owner.test.ts —— 一下键、一下按下归谁（输入模块施工单第 27、28 刀；golden《输入模块的定义》第八节）。created 2026-12-17 by Claude Opus 5.5。
//   对着真的 attachInput、输入闸造状态问（假的 window、document、画布，够监听和派事件就行），不开浏览器。
//   2026-11-05 的 test/input-gate.test.ts 的规则（Esc 给谁、吞不吞、不会漏注销）并在最后一组。
import { describe, it, eq, assert } from "./runner.mjs";
import { PLAIN_SCREEN } from "./plain-screen.ts";
import { ALL_LAYERS, DOCUMENT, GLOBAL, FREEFORM, PAINT, GESTURE, PICK, WINDOW_LAYERS, REFERENCE_WINDOW, chordsOf, resolveWindowKey } from "../src/controller/keymap.ts";
import { DOCUMENT_KEY_CHORDS, SHARED_KEY_CHORDS } from "../src/controller/key-names.ts";
import { CAPTURE_SLIPS, attachInput, createInputGate, returnedToBrowser, type CaptureKind, type InputGate, type InputReceiver, type WindowKeyAnswer } from "../src/user-space/input-abstraction/index.ts";
const fs = (await import("node:fs" as string)) as { readFileSync(p: string, e: "utf8"): string; readdirSync(p: string, o: { recursive: true }): string[] };

// ---------- 假的网页 ----------
type Listener = { type: string; fn: (e: FakeEvent) => void; capture: boolean };
class Node_ {
  readonly on: Listener[] = [];
  focused = false;
  readonly name: string; readonly parent: Node_ | null; readonly tagName: string;
  constructor(name: string, parent: Node_ | null, tagName = "DIV") { this.name = name; this.parent = parent; this.tagName = tagName; }
  readonly type = "text"; readonly isContentEditable = false;
  addEventListener(type: string, fn: (e: FakeEvent) => void, o?: boolean | { capture?: boolean }): void { this.on.push({ type, fn, capture: typeof o === "object" ? !!o.capture : !!o }); }
  removeEventListener(type: string, fn: (e: FakeEvent) => void): void { const i = this.on.findIndex((l) => l.type === type && l.fn === fn); if (i >= 0) this.on.splice(i, 1); }
  path(): Node_[] { const out: Node_[] = []; for (let n: Node_ | null = this; n; n = n.parent) out.push(n); return out; }
  closest(sel: string): Node_ | null { const parts = sel.split(",").map((s) => s.trim()); return this.path().find((n) => parts.some((p) => p === n.name || p.toUpperCase() === n.tagName)) ?? null; }
  blur(): void { page.active = page.body; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; }
  setPointerCapture(): void {}
  get ownerDocument(): Node_ { return page.doc; }
}
class FakeEvent {
  defaultPrevented = false; stopped = false;
  readonly type: string; readonly target: Node_; [k: string]: unknown;
  constructor(type: string, target: Node_, more: object) { this.type = type; this.target = target; Object.assign(this, more); }
  preventDefault(): void { this.defaultPrevented = true; }
  stopPropagation(): void { this.stopped = true; }
  stopImmediatePropagation(): void { this.stopped = true; }
  composedPath(): Node_[] { return this.target.path(); }
}
const page = (() => {
  const win = new Node_("window", null) as Node_ & Record<string, unknown>, doc = new Node_("document", win) as Node_ & Record<string, unknown>, body = new Node_("body", doc);
  const p = { win, doc, body, active: body };
  Object.defineProperty(doc, "activeElement", { get: () => p.active }); doc.body = body; doc.hasFocus = () => true;
  win.document = doc; win.setTimeout = setTimeout;
  return p;
})();
/** 派一下事件：先从外往里（捕获），再从里往外；停了就停。交回那个事件。 */
function fire(type: string, target: Node_, more: object): FakeEvent {
  const ev = new FakeEvent(type, target, more), path = target.path();
  for (const [nodes, capture] of [[[...path].reverse(), true], [path, false]] as const)
    for (const n of nodes) { for (const l of [...n.on]) if (l.type === type && l.capture === capture) { l.fn(ev); if (ev.stopped) return ev; } }
  return ev;
}

// ---------- 一套装好的输入模块 ----------
interface Rig {
  readonly gate: InputGate; readonly canvas: Node_; readonly got: string[]; captured: CaptureKind | null;
  press(chord: string): FakeEvent; release(chord: string): FakeEvent;
  hover(n: Node_): void; down(n: Node_, device?: string): FakeEvent; el(name: string, tag?: string, parent?: Node_): Node_;
}
const codeOf = (k: string): string => (/^[a-z]$/.test(k) ? `Key${k.toUpperCase()}` : /^[0-9]$/.test(k) ? `Digit${k}` : k === "`" ? "Backquote" : k === "numpadplus" ? "NumpadAdd" : k === "numpadminus" ? "NumpadSubtract" : k);
const KEYS: Readonly<Record<string, string>> = { space: " ", confirm: "Enter", cancel: "Escape", delete: "Delete", backspace: "Backspace", tab: "Tab", arrowleft: "ArrowLeft", arrowright: "ArrowRight" };
const keyOf = (chord: string) => {
  const plus = chord.endsWith("++"), parts = (plus ? chord.slice(0, -2) : chord).split("+"), name = plus ? "+" : parts.pop()!, m = new Set(parts);
  const key = KEYS[name] ?? (/^f\d+$/.test(name) ? name.toUpperCase() : name);
  return { key, code: codeOf(name), shiftKey: m.has("shift"), ctrlKey: m.has("ctrl"), altKey: m.has("alt"), metaKey: false, repeat: false, isComposing: false, keyCode: 0, timeStamp: 0 };
};
function withRig(fn: (r: Rig) => void): void {
  const g = globalThis as unknown as Record<string, unknown>, was = { window: g.window, document: g.document };
  g.window = page.win; g.document = page.doc; page.active = page.body;
  const canvas = new Node_("canvas", page.body, "CANVAS"), gate = createInputGate(), got: string[] = [];
  const log = (what: string) => (): void => { got.push(what); };
  const r: Rig = {
    gate, canvas, got, captured: null,
    press: (c) => fire("keydown", page.active, keyOf(c)), release: (c) => fire("keyup", page.active, keyOf(c)),
    hover: (n) => { fire("pointermove", n, P("mouse")); }, down: (n, device = "mouse") => fire("pointerdown", n, P(device)),
    el: (name, tag, parent) => new Node_(name, parent ?? page.body, tag),
  };
  const P = (device: string) => ({ pointerId: 1, pointerType: device, button: 0, clientX: 10, clientY: 10, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, pressure: 0.5, timeStamp: 0 });
  const receiver: InputReceiver = {
    key: (e) => { got.push(`${e.kind === "up" ? "up" : "key"}:${e.name ?? e.key}`); }, documentKey: (k) => { got.push(`doc:${k}`); },
    confirm: log("confirm"), cancel: log("cancel"), pointer: (e) => { got.push(`pointer:${e.kind}`); }, cursor: log("cursor"),
    pressAnywhere: (e) => { got.push("press"); return gate.menus.press(e.where) && e.onViewport; }, rightClick: log("rightClick"), look: log("look"), wheel: log("wheel"),
    gestureInProgress: () => r.captured === "gesture", captured: () => r.captured, phonology: () => ({ penLight: "press" }) as never, viewport: () => ({ pf: null, vp: { w: 800, h: 600 } }) as never,
  };
  const input = attachInput(canvas as never, page.win as never, receiver, { screen: PLAIN_SCREEN, gate });
  try { fn(r); } finally { input.dispose(); g.window = was.window; g.document = was.document; }
  eq(page.win.on.length + page.doc.on.length + canvas.on.length, 0, "拆干净了");
}
/** 开一层菜单：地盘 = el，打开它的 = opener（没有 = 钉在主视口上）。 */
const addMenu = (r: Rig, name: string, opener?: Node_, more: { back?: () => boolean } = {}): { el: Node_; open: boolean; close(): void } => {
  const m = { el: r.el(name), open: true, close: () => t.close() };
  const has = (n: Node_) => (w: unknown): boolean => Array.isArray(w) && w.includes(n);
  const t = r.gate.menus.open({ label: name, contains: has(m.el), ...(opener ? { from: opener.path(), onOpener: has(opener) } : {}), onClose: () => { assert(m.open, "只收一次"); m.open = false; }, ...more });
  return m;
};
const addWindow = (r: Rig, name: string, key?: (chord: string) => WindowKeyAnswer): { el: Node_; lit: boolean; open: boolean } => {
  const w = { el: r.el(name), lit: false, open: true };
  r.gate.window({ label: name, up: () => w.open, contains: (where) => Array.isArray(where) && where.includes(w.el), light: (on) => { w.lit = on; }, ...(key ? { key: (e) => key(e.name ?? e.key) } : {}) });
  return w;
};
/** 键表里出现过的每一个键，加上确定、取消、容器的键。 */
const EVERY_KEY = [...new Set([...ALL_LAYERS.flatMap((L) => L.bindings.flatMap((b) => chordsOf(b.chord))).filter((c) => c !== "*"), "confirm", "cancel", "f5", "f11", "f12", "ctrl+shift+r", "shift", "7", "q"])];
const only = (r: Rig): string => { const s = r.got.join(","); r.got.length = 0; return s; };

// ---------- 超然的面 ----------
/** 新程序里超然的面的名单（第 27 刀开头归的类）：盖满视野的一律照超然的面办。root = 登记的地盘，null = 没写（图库）。 */
const FACES: Readonly<Record<string, string | null>> = {
  图库: null,                      // #galleryFull，图库页（含回收站、它自己的菜单）
  处理中: "#busyOverlay",          // 忙碌
  面板: "#sheet",                  // 所有对话框共用的一张：确认、改名、问口令、几选一、同步冲突、还原出厂的两步、一串行的清单
  同步闸门: "#syncGate",           // 登录、核对网盘
  使用手册: "#helpSheet",
  调试日志: "#debugLog",
};
/** 页面里盖满视野、只有老程序用的两张。 */
const OLD_ONLY = ["paintColorSheet", "matSheet"];

describe("超然的面开着：编辑器不通电", () => {
  it("开着名单上的每一种面时，每一个键、每一下按下、挪动、右键、滚轮都到不了交互内核；关了就回来", () => {
    for (const [label, root] of Object.entries(FACES)) withRig((r) => {
      const st = { on: true }, face = r.el(root ?? "#galleryFull"), win = addWindow(r, "大纲", () => "taken");
      r.gate.face({ label, rank: 100, up: () => st.on, ...(root ? { root } : {}) });
      for (const where of [face, r.canvas, win.el]) {
        for (const k of EVERY_KEY) { r.press(k); r.release(k); }
        r.hover(where); r.down(where); r.down(where, "touch"); r.down(where, "pen");
        fire("contextmenu", where, { clientX: 5, clientY: 5 }); fire("wheel", where, { deltaY: 100, deltaMode: 0, clientX: 5, clientY: 5 });
      }
      eq(only(r), "", `「${label}」开着时漏进来的`);
      assert(!win.lit, `「${label}」开着时没有一扇窗亮着`);
      st.on = false; r.hover(r.canvas); r.got.length = 0;
      r.press("g"); eq(only(r), "key:g", "面关了，键回到主视口");
    });
  });
  it("面开着时，开在面上面的菜单照样能点外面关掉", () => {
    withRig((r) => { r.gate.face({ label: "图库", rank: 30, up: () => true }); const m = addMenu(r, "菜单", r.el("钮", "BUTTON")); r.down(r.canvas); assert(!m.open, "收了"); eq(only(r), "", "交互内核不知道这一下"); });
  });
  it("手势进行中面开了：按着的抬起照样交（不卡在半路）", () => withRig((r) => {
    const st = { on: false };
    r.gate.face({ label: "同步闸门", rank: 450, root: "#syncGate", up: () => st.on });
    r.press("shift"); r.down(r.canvas); r.got.length = 0;
    st.on = true;
    r.release("shift"); assert(only(r).startsWith("up:"), "按下交过的，抬起也交");
    fire("pointerup", r.canvas, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 10, clientY: 10, pressure: 0, timeStamp: 1 });
    assert(only(r).includes("pointer:"), "指针的抬起也交");
  }));
  it("面底下的打字的框留着焦点也收不到字；面自己的框收得到", () => withRig((r) => {
    const sheet = r.el("#sheet"), inside = r.el("in", "INPUT", sheet), below = r.el("below", "INPUT");
    r.gate.face({ label: "面板", rank: 500, root: "#sheet", up: () => true });
    page.active = below; assert(r.press("a").stopped, "底下的框：吞掉");
    page.active = inside; const e = r.press("a"); assert(!e.stopped && !e.defaultPrevented, "面自己的框：照常打字");
  }));
  it("程序里登记的超然的面和名单一字不差；页面里盖满视野的元素都登记了", () => {
    const files = fs.readdirSync("src", { recursive: true }).map((f) => `src/${f.replace(/\\/g, "/")}`).filter((f) => f.endsWith(".ts") && !/^src\/app\/(main|vr|canvas-window|reference-host)\.ts$/.test(f));
    const found: Record<string, string | null> = {};
    for (const f of files) for (const m of fs.readFileSync(f, "utf8").matchAll(/inputGate\.face\(\{ label: "([^"]+)", rank: \d+,(?: root: "([^"]+)",)?/g)) found[m[1]!] = m[2] ?? null;
    eq(JSON.stringify(Object.entries(found).sort()), JSON.stringify(Object.entries(FACES).sort()), "加了、拿掉了一种面 = 改上面的名单");
    const html = fs.readFileSync("index.html", "utf8");
    const full = [...html.matchAll(/<div id="([^"]+)" class="(?:sheet-backdrop|sync-gate|busy-overlay|gallery-full)"/g)].map((m) => m[1]!);
    assert(full.length >= 6, "找得到那几张");
    const known = new Set([...Object.values(FACES).filter((x) => x !== null).map((x) => x!.slice(1)), "galleryFull", ...OLD_ONLY]);
    eq(full.filter((id) => !known.has(id)).join(), "", "盖满视野却没登记成超然的面");
  });
});

// ---------- 浮窗、主视口 ----------
describe("键盘照指针在哪算", () => {
  it("指着浮窗：主视口的键一个都不到；标题栏亮；移回画面 = 回来", () => withRig((r) => {
    const w = addWindow(r, "大纲");
    r.hover(w.el); r.got.length = 0;
    assert(w.lit, "亮着");
    const docs = new Set(Object.values(DOCUMENT_KEY_CHORDS).flat() as string[]);
    for (const k of EVERY_KEY) if (!docs.has(k)) { r.press(k); r.release(k); eq(only(r), "", `${k} 漏到主视口`); }
    r.hover(r.canvas); r.got.length = 0;
    assert(!w.lit, "灭了");
    r.press("g"); eq(only(r), "key:g");
  }));
  it("窗有自己的键 = 交给它；要浏览器接着给事件的（粘贴）不拦默认行为，它做了的不再往下传", () => withRig((r) => {
    const asked: string[] = [], w = addWindow(r, "参考窗", (k) => { asked.push(k); return k === "paste" ? "browser" : k === " " ? "taken" : null; });
    r.hover(w.el); r.got.length = 0;
    assert(!r.press("ctrl+v").defaultPrevented, "粘贴放给浏览器");
    const sp = r.press("space"); assert(sp.defaultPrevented && sp.stopped, "空格做了");
    assert(r.press("g").defaultPrevented, "没有的键：没人做，也不给浏览器");
    eq(asked.join(), "paste, ,g"); eq(only(r), "");
  }));
  it("手指按了一下 = 没有指针，归主视口；指着的窗关了 = 归主视口；指针没事件 = 留在最后停的那一块", () => withRig((r) => {
    const w = addWindow(r, "参考窗");
    r.hover(w.el); r.got.length = 0; r.press("g"); r.press("g"); eq(only(r), "", "没再挪：还归它");
    r.down(w.el, "touch"); r.got.length = 0; r.press("g"); eq(only(r), "key:g", "手指");
    r.hover(w.el); w.open = false; r.got.length = 0; r.press("g"); eq(only(r), "key:g", "窗关了"); assert(!w.lit, "灭了");
  }));
  it("交互内核的输入捕获在：键归它，不看指着哪扇窗；手势开着指针经过窗不挪", () => withRig((r) => {
    const w = addWindow(r, "大纲", () => "taken");
    r.hover(r.canvas); r.captured = "gesture"; r.hover(w.el); r.got.length = 0;
    r.press("x"); r.press("confirm"); eq(only(r), "key:x,confirm"); assert(!w.lit, "没亮");
    r.captured = "popup"; r.hover(w.el); r.got.length = 0; r.press("cancel"); eq(only(r), "cancel", "右键页开着：Esc 关它");
  }));
  it("手势开着：滚轮在窗上面也归手势；没有手势 = 归那个元素自己", () => withRig((r) => {
    const w = addWindow(r, "大纲"), wheel = () => fire("wheel", w.el, { deltaY: 100, deltaMode: 0, clientX: 5, clientY: 5 });
    r.hover(r.canvas); r.got.length = 0;
    assert(!wheel().defaultPrevented); eq(only(r), "");
    r.captured = "gesture"; assert(wheel().defaultPrevented); assert(only(r).startsWith("wheel"), "归手势（滚完补一次悬停，照旧）");
  }));
});

// ---------- 编辑器块（第 30 刀） ----------
describe("浮窗里最后按下的编辑器块先拿它声明的键", () => {
  type Block = { el: Node_; got: string[]; lit: boolean; keys: string[] | null; off(): void };
  const addBlock = (r: Rig, name: string, parent: Node_, keys: string[] | null): Block => {
    const b: Block = { el: r.el(name, "DIV", parent), got: [], lit: false, keys, off: () => {} };
    b.off = r.gate.block({ contains: (where) => Array.isArray(where) && where.includes(b.el), light: (on) => { b.lit = on; },
      keyboard: () => (b.keys ? { keys: b.keys, key: (e) => { b.got.push(`${e.kind}:${e.shift ? "shift+" : ""}${e.key}`); } } : undefined) });
    return b;
  };
  const took = (b: Block): string => { const s = b.got.join(","); b.got.length = 0; return s; };
  it("没按过 = 归窗；按过 = 声明的归块、没声明的归窗；按另一块、按在块外面 = 换人、放手", () => withRig((r) => {
    const w = addWindow(r, "视图设置", (k) => { r.got.push(`win:${k}`); return "taken"; }), a = addBlock(r, "曲线", w.el, ["ArrowLeft", "Delete"]), b = addBlock(r, "滑条", w.el, ["ArrowLeft"]);
    r.hover(w.el); r.got.length = 0;
    r.press("arrowleft"); r.release("arrowleft"); eq(took(a), ""); eq(only(r), "win:ArrowLeft");
    r.down(a.el); r.got.length = 0; assert(a.lit);
    assert(r.press("delete").stopped); r.release("delete"); eq(took(a), "down:Delete,up:Delete"); eq(only(r), "", "窗、主视口都没看到");
    r.press("shift+arrowleft"); r.release("shift+arrowleft"); eq(took(a), "down:shift+ArrowLeft,up:ArrowLeft");
    r.press("ctrl+arrowleft"); r.press("g"); eq(took(a), "", "按着 Ctrl 的、没声明的不归它"); eq(only(r), "win:ArrowLeft,win:g");
    r.down(b.el); assert(!a.lit && b.lit); r.press("arrowleft"); eq(took(a), ""); eq(took(b), "down:ArrowLeft");
    r.down(w.el); eq(took(b), "up:ArrowLeft", "按着的补一次抬起"); assert(!b.lit);
  }));
  it("指针离开这扇窗 = 放手，回来也不算，要再按一下；窗关了、面开了、块没了、只读了同样", () => withRig((r) => {
    const w = addWindow(r, "物件设置"), a = addBlock(r, "滑条", w.el, ["ArrowLeft"]), st = { on: false };
    r.gate.face({ label: "图库", rank: 30, up: () => st.on });
    const arm = (): void => { r.hover(w.el); r.down(a.el); r.press("arrowleft"); eq(took(a), "down:ArrowLeft"); }, gone = (why: string): void => { r.press("arrowleft"); assert(!took(a).includes("down"), why); };
    arm(); r.hover(r.canvas); eq(took(a), "up:ArrowLeft"); r.hover(w.el); gone("离开过");
    arm(); w.open = false; gone("窗关了"); w.open = true;
    arm(); st.on = true; gone("面开着"); st.on = false;
    arm(); a.keys = null; gone("只读了"); a.keys = ["ArrowLeft"];
    arm(); fire("blur", page.win, {}); eq(took(a), "up:ArrowLeft", "窗口失焦补抬起"); r.press("arrowleft"); eq(took(a), "down:ArrowLeft", "还是它的");
    a.off(); eq(took(a), "up:ArrowLeft"); gone("退了名册");
  }));
  it("弹窗里的块、正按着方向键改的一格照样归块；手势、右键页开着、正在打字 = 不归块", () => withRig((r) => {
    const w = addWindow(r, "弹窗"), a = addBlock(r, "滑条", w.el, ["ArrowLeft"]);
    r.hover(w.el); r.down(a.el);
    for (const k of ["dialog", "field"] as const) { r.captured = k; r.press("arrowleft"); eq(took(a), "down:ArrowLeft", k); }
    r.captured = "dialog"; r.got.length = 0; r.press("confirm"); eq(only(r), "confirm", "回车照旧是弹窗的确定");
    for (const k of ["gesture", "popup"] as const) { r.captured = k; r.press("arrowleft"); eq(took(a), "", k); }
    r.captured = null; a.keys = ["ArrowLeft", "Delete"]; const m = addMenu(r, "下拉", r.el("钮", "BUTTON", w.el)); r.press("arrowleft"); r.press("delete"); eq(took(a), "", "菜单"); m.close();
    r.captured = null; page.active = r.el("in", "INPUT", w.el); assert(!r.press("arrowleft").defaultPrevented); eq(took(a), "", "框里挪光标");
  }));
  it("手指按的、常驻的条上的块不拿键；按在一块上 = 别处打字的框放手，按在框自己里面不放", () => withRig((r) => {
    const w = addWindow(r, "大纲"), a = addBlock(r, "滑条", w.el, ["ArrowLeft"]), bar = addBlock(r, "条上的", page.body, ["ArrowLeft"]);
    r.down(a.el, "touch"); r.got.length = 0; r.press("arrowleft"); eq(took(a), ""); eq(only(r), "key:ArrowLeft");
    r.hover(bar.el); r.down(bar.el); r.got.length = 0; r.press("arrowleft"); eq(took(bar), ""); eq(only(r), "key:ArrowLeft");
    const box = r.el("in", "INPUT", a.el);
    page.active = box; r.down(box); assert(page.active === box); r.down(bar.el, "touch"); assert(page.active === page.body);
  }));
  it("界面小部件不自己在元素上听键盘（打字的框、面板除外）；零件库的编辑器都写明键由宿主送", () => {
    const own = new Set(["sheets.ts", "field-controls/number-face.ts", "field-controls/text.ts"]);
    const files = fs.readdirSync("src/app/ui", { recursive: true }).map((f) => f.replace(/\\/g, "/")).filter((f) => f.endsWith(".ts"));
    eq(files.filter((f) => !own.has(f) && /addEventListener\("key(down|up)"|\.tabIndex = 0/.test(fs.readFileSync(`src/app/ui/${f}`, "utf8"))).join(), "");
    for (const f of files) { const s = fs.readFileSync(`src/app/ui/${f}`, "utf8"); eq((s.match(/= (?:mountSelectTree|mountCurveEditor|mountRampEditor|mount)\(\{/g) ?? []).length, (s.match(/keyboard: "host"/g) ?? []).length, f); }
  });
});

// ---------- 文档的键、统一的键、条子 ----------
describe("文档的键、条子", () => {
  const DOCS = Object.entries(DOCUMENT_KEY_CHORDS).flatMap(([n, cs]) => cs.map((c) => [n, c] as const));
  it("指着主视口、指着浮窗、手势里、右键页开着、菜单开着都听", () => {
    for (const [n, c] of DOCS) withRig((r) => {
      const w = addWindow(r, "参考窗", () => "taken"), btn = r.el("钮", "BUTTON");
      const ask = (what: string): void => { r.got.length = 0; const e = r.press(c); eq(only(r), `doc:${n}`, `${c}：${what}`); assert(e.defaultPrevented, "不给浏览器"); };
      r.hover(r.canvas); ask("主视口"); r.hover(w.el); ask("浮窗");
      for (const k of ["gesture", "popup"] as const) { r.captured = k; ask(k); }
      r.captured = null; addMenu(r, "菜单", btn); ask("菜单");
    });
  });
  it("打字的框：撤销、重做留给框，存、打开照样归文档；别的键都是框的", () => withRig((r) => {
    page.active = r.el("in", "INPUT");
    for (const [n, c] of DOCS) {
      const e = r.press(c), mine = n === "undo" || n === "redo";
      eq(only(r), mine ? "" : `doc:${n}`, c); eq(e.defaultPrevented, !mine, `${c} 给不给框`);
    }
    for (const k of ["a", "ctrl+a", "ctrl+c", "ctrl+v", "delete", "confirm", "cancel", "space"]) { const e = r.press(k); eq(only(r), "", k); assert(!e.defaultPrevented, k); }
  }));
  it("按在画布上 = 打字的框放手；按过一颗钮，焦点不留在钮上", () => withRig((r) => {
    page.active = r.el("in", "INPUT"); r.down(r.canvas); r.got.length = 0;
    r.press("g"); eq(only(r), "key:g", "键回到主视口");
    const b = r.el("b", "BUTTON"); r.down(b, "touch"); page.active = b;
    fire("pointerup", b, { pointerId: 1, pointerType: "touch", button: 0 }); assert(page.active === page.body, "钮上没留着");
  }));
  it("填参数的弹窗、拖着的一格字段：文档的键都递了条子；两指轻点过同一张表", () => {
    for (const k of ["dialog", "field"] as const) withRig((r) => { r.captured = k; for (const [, c] of DOCS) { r.press(c); assert(!only(r).includes("doc:"), `${k}：${c}`); } });
  });
  it("条子上只有文档的键；容器的键一张条子都要不走，谁拿着键盘都放给浏览器", () => {
    for (const [k, keys] of Object.entries(CAPTURE_SLIPS)) for (const d of keys) assert(d in DOCUMENT_KEY_CHORDS, `${k} 的条子上有 ${d}`);
    for (const c of ["f5", "f11", "f12", "ctrl+shift+r"]) for (const cap of [null, ...Object.keys(CAPTURE_SLIPS)] as (CaptureKind | null)[]) withRig((r) => {
      const w = addWindow(r, "参考窗", () => "taken"); r.hover(w.el); r.got.length = 0;
      if (cap === "text") page.active = r.el("in", "INPUT"); else if (cap !== "menu") r.captured = cap;
      assert(!r.press(c).defaultPrevented, `${c} 在 ${cap} 里被拦了`); eq(only(r), "");
    });
  });
  it("统一的键换成名字交：两种按法是同一个名字，归拿着键盘的那一个", () => withRig((r) => {
    for (const [n, cs] of Object.entries(SHARED_KEY_CHORDS)) for (const c of cs) { r.press(c); eq(only(r), `key:${n}`, c); }
  }));
});

describe("同一条链上一个键只有一个主人", () => {
  const chordsIn = (layers: readonly { readonly bindings: readonly { readonly chord: string }[] }[]): Set<string> => new Set(layers.flatMap((L) => L.bindings.flatMap((b) => chordsOf(b.chord))).filter((c) => c !== "*"));
  // 链有几条：容器 → 文档 → 主视口；容器 → 文档 → 每一扇浮窗。浮窗和主视口不在一条链上（指着谁归谁），空格在两边各有各的意思不算撞。
  const inner = { 主视口: chordsIn([GLOBAL, FREEFORM, PAINT, GESTURE, PICK]), ...Object.fromEntries(WINDOW_LAYERS.map((L) => [L.id, chordsIn([L])])) };
  const doc = chordsIn([DOCUMENT]);
  it("文档的键不在主视口、任何一扇浮窗的键表里；容器的键不在任何一张里", () => {
    for (const [who, set] of Object.entries(inner)) {
      eq([...set].filter((c) => doc.has(c)).join(), "", `${who} 和文档撞了`);
      for (const c of [...set, ...doc]) { const k = keyOf(c); assert(!returnedToBrowser({ key: k.key, mods: { shift: k.shiftKey, ctrl: k.ctrlKey, alt: k.altKey } }), `${c} 是容器的键`); }
    }
  });
  it("统一的键在键表里只写名字，不另写和弦", () => {
    const named = new Set([...Object.values(SHARED_KEY_CHORDS), ...Object.values(DOCUMENT_KEY_CHORDS)].flat() as string[]);
    const bad = ALL_LAYERS.flatMap((L) => L.bindings.filter((b) => named.has(b.chord) && b.chord !== "delete").map((b) => `${L.id}：${b.chord}`));
    eq(bad.join(), "");
  });
  it("参考窗的键表：空格、左右键、粘贴", () => {
    const ask = (key: string, name?: "paste") => resolveWindowKey(REFERENCE_WINDOW, { key, code: key, shift: false, ctrl: false, alt: false, ...(name ? { name } : {}) });
    eq(ask(" "), "reference.play"); eq(ask("ArrowLeft"), "reference.prevFrame"); eq(ask("ArrowRight"), "reference.nextFrame"); eq(ask("v", "paste"), "reference.paste"); eq(ask("g"), null);
  });
});

// ---------- 菜单（第 29 刀） ----------
describe("菜单：开着哪几层、什么时候收", () => {
  it("只拿走键盘；Esc 先收它，下面的面不动（菜单盖在图库上：只关菜单）；盖在它上面的面先接", () => withRig((r) => {
    const st = { gallery: true, sheet: false }, g = r.gate;
    let m = addMenu(r, "菜单", r.el("钮"));
    assert(!g.admits("key") && g.admits("pointer") && g.admits("wheel"));
    g.face({ label: "图库", rank: 30, up: () => st.gallery, esc: () => { st.gallery = false; return true; } });
    g.face({ label: "面板", rank: 500, root: "#sheet", up: () => st.sheet, esc: () => { st.sheet = false; return true; } });
    r.press("cancel"); eq(`${m.open}/${st.gallery}`, "false/true"); r.press("cancel"); eq(st.gallery, false); eq(g.escape(), "none");
    m = addMenu(r, "菜单"); st.sheet = true; r.press("cancel"); eq(`${m.open}/${st.sheet}`, "true/false"); r.press("cancel"); assert(!m.open); eq(only(r), "", "交互内核一下都没收到");
  }));
  it("开一层 = 不是它上一层的都收；收一层 = 从它里面开出来的跟着收；Esc 一层一层收", () => withRig((r) => {
    const a = addMenu(r, "甲", r.el("钮甲")), a1 = addMenu(r, "甲一", r.el("行", "BUTTON", a.el));
    assert(a.open && a1.open, "从甲里面开的，甲留着");
    const a2 = addMenu(r, "甲二", r.el("行二", "BUTTON", a.el)), a21 = addMenu(r, "甲二一", r.el("行三", "BUTTON", a2.el));
    eq([a.open, a1.open, a2.open, a21.open].join(), "true,false,true,true");
    r.press("cancel"); eq([a.open, a2.open, a21.open].join(), "true,true,false");
    addMenu(r, "甲二二", r.el("行四", "BUTTON", a2.el)); a.close(); eq([a.open, a2.open, r.gate.menus.up()].join(), "false,false,false");
    const b = addMenu(r, "乙", r.el("钮乙")); addMenu(r, "右键页"); assert(!b.open, "右键页不是从乙里开的");
  }));
  it("按在外面 = 收掉这一下落在外面的；落在上一层里只收下一层；落在打开它的钮上不收；滚轮不收", () => withRig((r) => {
    const btn = r.el("钮"), a = addMenu(r, "甲", btn), row = r.el("行", "BUTTON", a.el);
    let k = addMenu(r, "下一层", row);
    r.down(k.el); r.down(row); assert(a.open && k.open);
    fire("wheel", r.canvas, { deltaY: 100, deltaMode: 0, clientX: 5, clientY: 5 }); assert(k.open, "滚轮");
    r.down(r.el("别的行", "BUTTON", a.el)); eq(`${a.open}/${k.open}`, "true/false");
    r.down(btn); assert(a.open, "钮自己管再点一次");
    k = addMenu(r, "下一层", row); r.got.length = 0; r.down(r.canvas); eq(`${a.open}/${k.open}`, "false/false");
    assert(!r.got.some((x) => x.startsWith("pointer:")), "落在画布上的这一下吃掉");
  }));
  it("快捷键照没有菜单时那样分；挑一项用的键留给菜单，没人要的键不落到菜单的钮上", () => withRig((r) => {
    const m = addMenu(r, "菜单", r.el("钮"));
    r.hover(r.canvas); r.got.length = 0;
    const g = r.press("g"); eq(only(r), "key:g", "交给交互内核，收不收由它照有没有动作定"); assert(g.stopped && g.defaultPrevented);
    for (const k of ["confirm", "tab", "ArrowDown"]) { page.active = r.el("项", "BUTTON", m.el); const e = r.press(k); assert(!e.stopped && !e.defaultPrevented, `${k} 归菜单`); page.active = page.body; }
    assert(r.press("confirm").stopped, "焦点不在菜单里：回车不往下漏"); eq(only(r), ""); assert(m.open);
  }));
  it("从窗里开出来的下拉：快捷键归那扇窗，指到下拉上也一样；窗做了 = 菜单收掉，没有这个键 = 什么都不发生", () => withRig((r) => {
    const w = addWindow(r, "视图设置", (k) => (k === " " ? "taken" : null)), btn = r.el("钮", "BUTTON", w.el);
    r.hover(w.el); const m = addMenu(r, "下拉", btn);
    r.hover(m.el); assert(w.lit, "还亮着"); r.got.length = 0;
    r.press("g"); eq(only(r), "", "不透到主视口"); assert(m.open);
    r.press("space"); assert(!m.open);
    addMenu(r, "右键页"); r.captured = "popup"; r.got.length = 0; r.press("g"); eq(only(r), "key:g", "右键页开着：归交互内核，不看指着哪扇窗");
  }));
  it("元素被别处删了 = 当它收了；里面还有一层 = Esc 先收里面的；拆画面抛了账上也不留", () => withRig((r) => {
    const M = r.gate.menus, st = { there: true, inner: true };
    M.open({ label: "甲", contains: () => false, up: () => st.there, onClose() {} }); assert(M.up()); st.there = false; assert(!M.up());
    const b = addMenu(r, "乙", undefined, { back: () => { const was = st.inner; st.inner = false; return was; } });
    r.press("cancel"); assert(b.open); r.press("cancel"); assert(!b.open);
    const t = M.open({ label: "丙", contains: () => false, onClose() { throw new Error("拆坏了"); } });
    let said = ""; try { t.close(); } catch (e) { said = (e as Error).message; } eq(said, "拆坏了"); assert(!M.up() && r.gate.admits("key"));
  }));
  it("网页上的菜单零件只经 menu-layer.ts 登记，不自己在 document、window 上听键和按下", () => {
    for (const f of ["popup-menu", "choice-layer", "nav-menu", "tree-select"]) { const t = fs.readFileSync(`src/app/ui/${f}.ts`, "utf8"); assert(t.includes('from "./menu-layer.ts"') && !/inputGate|(document|window)\.addEventListener/.test(t), f); }
    const users = fs.readdirSync("src", { recursive: true }).map((f) => `src/${f.replace(/\\/g, "/")}`).filter((f) => f.endsWith(".ts") && /\bmenus\.open\(/.test(fs.readFileSync(f, "utf8")));
    eq(users.sort().join(), "src/app/ui/menu-layer.ts,src/user-space/interaction/kernel.ts");
  });
});

// ---------- 输入闸自己 ----------
describe("输入闸：Esc、叠着的面", () => {
  it("超然的面不接 Esc（忙碌、没声明 Esc 值的闸门）= 吞掉，不穿到下面", () => {
    const g = createInputGate(); let lower = 0;
    g.face({ label: "处理中", rank: 700, root: "#busyOverlay", up: () => true }); g.face({ label: "面板", rank: 500, root: "#sheet", up: () => true, esc: () => { lower++; return true; } });
    eq(g.escape(), "blocked"); eq(lower, 0);
  });
  it("叠着的两张面：在哪一张里都放；面自己关了（直接 hidden）闸当场知道；退名册后不再算", () => {
    const g = createInputGate(), st = { on: true }, off = g.face({ label: "闸门", rank: 450, root: "#syncGate", up: () => st.on });
    g.face({ label: "面板", rank: 500, root: "#sheet", up: () => st.on });
    const at = (want: string) => (root: unknown): boolean => root === want;
    assert(!g.blocks("key", at("#syncGate")) && !g.blocks("key", at("#sheet")) && g.blocks("key", at("")));
    st.on = false; assert(g.admits("key")); off(); off(); st.on = true; assert(!g.blocks("key", at("#sheet")));
  });
});
