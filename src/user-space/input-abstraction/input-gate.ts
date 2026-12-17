// src/user-space/input-abstraction/input-gate.ts —— 输入闸：键盘、指针现在归谁，只有这一处答（golden《输入模块的定义》第八节）。
// created 2026-11-05 by Claude Opus 5.5（user 11-05「应该有一个全局的窄接口，架在输入之前……以后给vr铺路」；设计 = ai-docs/20261105-input-gate-design.md）。
// 2026-12-17（Claude Opus 5.5，输入模块施工单第 27 刀）：从 src/controller/ 搬进输入模块，整页的那一个实例也住这里（原来的 src/app/input-dom.ts 没了）。
//   · 加了浮窗的名册和「指着哪扇浮窗，还是主视口」；参考窗那种「只拿走键盘的面」没有了，它是一扇浮窗。
//   · 「此刻不许改模型」那一半（hold / held）拿掉了：新程序没接过，锁只管文件、不在内存里拦（user 2026-12-02）。
//
// 三类东西各登记各的：
//   ① 超然的面（face：图库、对话框、闸门、忙碌、手册……）：开着时主视口和浮窗都不通电，文档的键也不听。
//   ② 菜单（menus，menu-layers.ts；第 29 刀）：输入捕获的一种，只拿走键盘。开着哪几层、什么时候收都在那里。
//   ③ 浮窗（window）：指着它 = 键归它。窗由窗口系统（src/app/ui/float-host.ts）统一登记，加一扇窗不用想这件事。
//   ④ 编辑器块（block；第 30 刀，2026-12-17）：浮窗里最后按下的那一块先拿它声明的键，管到指针离开这扇窗、按在块外面。预制块由它们的宿主统一登记（src/app/ui/keyed-block.ts），写块的人不用想。
// 主视口不登记：没指着任何浮窗、或者没有指针 = 归它。别的输入捕获（手势、打字的框、填参数的弹窗）见 capture-slips.ts。
// 全部是**声明式**的：闸手里没有「开了 / 关了」的账，每次现问 up()。漏一次释放 = 键盘永远死掉，声明式没有这种失败。
// 无头：不认识 DOM、头显、键表。root、落点 where 都不透明，「在不在里面」归登记的人。
import type { KeyEvt } from "../../controller/key-names.ts";
import { createMenuLayers, type MenuLayers } from "./menu-layers.ts";

/** 菜单盖在哪一层（对齐 styles.css 的 --z-menu）：图库之上，对话框、闸门之下。 */
const MENU_RANK = 300;
export type Source = "key" | "pointer" | "wheel" | "touch" | "xr";

export interface FaceEntry {
  /** 给人和黑匣子看的名字。 */
  readonly label: string;
  /** 谁在上面（对齐 styles.css 的 z 序）：决定 Esc 先给谁。 */
  readonly rank: number;
  /** 现在开着吗。每次都现问，所以不会过期。 */
  up(): boolean;
  /** 这个面的地盘：写了 = 键盘路由可以吞地盘外面的键；没写 = 不吞，只是不放进编辑器（图库：菜单带和通知都在它自己的 DOM 外面）。 */
  readonly root?: unknown;
  /** 接 Esc：true = 接了。没有这一项或返回 false = 这次不接（超然的面照样把 Esc 吞掉，不许穿到下面）。 */
  esc?(): boolean;
}
/** 一扇浮窗对一下键的回答：taken = 我做了；browser = 归我，而且要浏览器接着给事件（粘贴）；null = 我没有这个键（没人做，也不给主视口）。 */
export type WindowKeyAnswer = "taken" | "browser" | null;
export interface WindowEntry {
  readonly label: string;
  /** 现在露着吗。 */
  up(): boolean;
  /** 这一点落在窗里吗（where 不透明；网页上 = 那一下的 composedPath）。 */
  contains(where: unknown): boolean;
  /** 键盘归了它 / 不归它了：标题栏亮、灭。 */
  light?(on: boolean): void;
  /** 窗自己的键表。没写 = 没有自己的键。 */
  key?(e: KeyEvt, repeat: boolean): WindowKeyAnswer;
}

/** 一个编辑器块要的键。keys = KeyboardEvent.key 的写法；按着 Ctrl / Alt 的不算。送过 down 的一定再送一次 up。 */
export interface BlockKeys {
  readonly keys: readonly string[];
  key(e: { readonly kind: "down" | "up"; readonly key: string; readonly shift: boolean }): void;
}
export interface BlockEntry {
  /** 这一点落在块里吗（where 同 WindowEntry）。 */
  contains(where: unknown): boolean;
  /** 现在要哪些键；undefined = 不要（没有键的块、只读的时候）。每次现问。 */
  keyboard(): BlockKeys | undefined;
  /** 键先归它 / 不归它了。 */
  light?(on: boolean): void;
}

export interface InputGate {
  /** 超然的面进名册，返回退名册。 */
  face(f: FaceEntry): () => void;
  /** 浮窗进名册，返回退名册。 */
  window(w: WindowEntry): () => void;
  /** 编辑器块进名册，返回退名册（按着的键补一次抬起）。 */
  block(b: BlockEntry): () => void;
  /** 有超然的面开着：编辑器不通电。 */
  faceUp(): boolean;
  /** 开着的菜单。 */
  readonly menus: MenuLayers;
  /** 这一下能不能进编辑器。 */
  admits(source: Source): boolean;
  /** 这一下要不要在门口吞掉。inside = 宿主判断目标在不在这个面的地盘里；where = 目标的落点（菜单照它认）。 */
  blocks(source: Source, inside: (root: unknown) => boolean, where?: unknown): boolean;
  /** 把 Esc 交给最上面肯接的那个：handled = 接了；blocked = 超然的面不接，吞掉；none = 没人管，照常往下走。 */
  escape(): "handled" | "blocked" | "none";
  /** 指针挪到了哪（输入模块报；没有指针、最近一下是手指 = null）。 */
  point(where: unknown): void;
  /** 键盘归哪扇浮窗；null = 主视口（有超然的面开着时也是 null，那时谁都不通电）。 */
  keyboardWindow(): WindowEntry | null;
  /** 按了一下（point 之后报）：键盘归着的那扇窗里，按中的块先拿键；按在块外面 = 谁都不先拿。交回按没按在一块上（不管在不在窗里、要不要键）。 */
  press(where: unknown): boolean;
  /** 一下按下给不给编辑器块：它声明了这个键 = 收下，交回 true。 */
  blockKeyDown(e: KeyEvt): boolean;
  /** 一下抬起：按下是块收的 = 送给收按下的那一块，交回 true。 */
  blockKeyUp(code: string): boolean;
  /** 窗口失焦，抬起收不到了：按着的都补上。 */
  releaseBlockKeys(): void;
}

export function createInputGate(): InputGate {
  const faces: FaceEntry[] = [], windows: WindowEntry[] = [], blocks: BlockEntry[] = [], menus = createMenuLayers();
  let armed: { readonly block: BlockEntry; readonly window: WindowEntry } | null = null;
  /** 块收着、还没抬起的键：code → 收按下的那一份（块换了里面的零件，抬起照样回到原来那一份）。 */
  const held = new Map<string, { readonly keys: BlockKeys; readonly key: string }>();
  const release = (code: string): boolean => {
    const h = held.get(code);
    if (!h) return false;
    held.delete(code); h.keys.key({ kind: "up", key: h.key, shift: false });
    return true;
  };
  const releaseAll = (): void => { for (const code of [...held.keys()]) release(code); };
  const arm = (next: typeof armed): void => {
    if (next?.block === armed?.block && next?.window === armed?.window) return;
    const was = armed; armed = next;
    releaseAll(); was?.block.light?.(false); next?.block.light?.(true);
  };
  let place: unknown = null, lit: WindowEntry | null = null;
  const upFaces = (): FaceEntry[] => faces.filter((f) => f.up());   // 名册按 rank 从高到低排好（face() 里插入），每次现问
  const isGuardedFace = (f: FaceEntry): boolean => f.root !== undefined;
  const removeFrom = <T>(list: T[], x: T): void => { const i = list.indexOf(x); if (i >= 0) list.splice(i, 1); };
  const faceUp = (): boolean => faces.some((f) => f.up());
  const pointed = (): WindowEntry | null => (place === null || faceUp() ? null : windows.find((w) => w.up() && w.contains(place)) ?? null);
  const relight = (): WindowEntry | null => {
    const w = pointed();
    if (armed && armed.window !== w) arm(null);   // 指针离开了那扇窗、窗关了、面开了
    if (w !== lit) { const was = lit; lit = w; was?.light?.(false); w?.light?.(true); }
    return w;
  };
  return {
    face(f) {
      const at = faces.findIndex((x) => x.rank < f.rank);
      if (at < 0) faces.push(f); else faces.splice(at, 0, f);
      return () => removeFrom(faces, f);
    },
    window(w) {
      windows.push(w);
      return () => { removeFrom(windows, w); relight(); };
    },
    block(b) {
      blocks.push(b);
      return () => { removeFrom(blocks, b); if (armed?.block === b) arm(null); };
    },
    faceUp,
    menus,
    admits(source) {
      return !faceUp() && (source !== "key" || !menus.up());
    },
    blocks(source, inside, where) {
      const up = upFaces();
      if (up.some((f) => f.root !== undefined && inside(f.root)) || menus.contains(where)) return false;
      return up.some(isGuardedFace) || (source === "key" && menus.up());
    },
    escape() {
      let asked = false;   // 菜单问过了没有
      for (const f of upFaces()) {
        if (!asked && f.rank < MENU_RANK) { asked = true; if (menus.escape()) return "handled"; }
        if (f.esc?.()) return "handled";
        if (isGuardedFace(f)) return "blocked";
      }
      return !asked && menus.escape() ? "handled" : "none";
    },
    point(where) {   // 指到菜单上 = 归打开它的那一块（窗里的下拉 = 那扇窗）；钉在主视口上的 = 不挪
      const from = menus.contains(where) ? menus.origin(where) : where;
      if (from !== null || where === null) place = from;
      relight();
    },
    keyboardWindow: relight,
    press(where) {
      const w = relight(), b = blocks.find((x) => x.contains(where));
      arm(b?.keyboard() && w?.contains(where) ? { block: b, window: w } : null);
      return b !== undefined;
    },
    blockKeyDown(e) {
      if (!relight() || !armed || e.ctrl || e.alt) return false;
      const keys = armed.block.keyboard();
      if (!keys?.keys.includes(e.key)) return false;
      held.set(e.code, { keys, key: e.key });
      keys.key({ kind: "down", key: e.key, shift: e.shift });
      return true;
    },
    blockKeyUp: release,
    releaseBlockKeys: releaseAll,
  };
}

/** 整页唯一的那一个。 */
export const inputGate: InputGate = createInputGate();
