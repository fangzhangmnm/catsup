// src/user-space/input-abstraction/input-gate.ts —— 输入闸：键盘、指针现在归谁，只有这一处答（golden《输入模块的定义》第八节）。
// created 2026-11-05 by Claude Opus 5.5（user 11-05「应该有一个全局的窄接口，架在输入之前……以后给vr铺路」；设计 = ai-docs/20261105-input-gate-design.md）。
// 2026-12-17（Claude Opus 5.5，输入模块施工单第 27 刀）：从 src/controller/ 搬进输入模块，整页的那一个实例也住这里（原来的 src/app/input-dom.ts 没了）。
//   · 加了浮窗的名册和「指着哪扇浮窗，还是主视口」；参考窗那种「只拿走键盘的面」没有了，它是一扇浮窗。
//   · 「此刻不许改模型」那一半（hold / held）拿掉了：新程序没接过，锁只管文件、不在内存里拦（user 2026-12-02）。
//
// 三类东西各登记各的：
//   ① 超然的面（face，kind = "face"：图库、对话框、闸门、忙碌、手册……）：开着时主视口和浮窗都不通电，文档的键也不听。
//   ② 菜单（face，kind = "menu"）：输入捕获的一种，只拿走键盘。第 29 刀改成菜单和弹窗的深模块。
//   ③ 浮窗（window）：指着它 = 键归它。窗由窗口系统（src/app/ui/float-host.ts）统一登记，加一扇窗不用想这件事。
// 主视口不登记：没指着任何浮窗、或者没有指针 = 归它。别的输入捕获（手势、打字的框、填参数的弹窗）见 capture-slips.ts。
// 全部是**声明式**的：闸手里没有「开了 / 关了」的账，每次现问 up()。漏一次释放 = 键盘永远死掉，声明式没有这种失败。
// 无头：不认识 DOM、头显、键表。root、落点 where 都不透明，「在不在里面」归登记的人。
import type { KeyEvt } from "../../controller/key-names.ts";

export type FaceKind = "face" | "menu";
export type Source = "key" | "pointer" | "wheel" | "touch" | "xr";

export interface FaceEntry {
  readonly kind: FaceKind;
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

export interface InputGate {
  /** 面、菜单进名册，返回退名册。 */
  face(f: FaceEntry): () => void;
  /** 浮窗进名册，返回退名册。 */
  window(w: WindowEntry): () => void;
  /** 有超然的面开着：编辑器不通电。 */
  faceUp(): boolean;
  /** 有菜单开着：键盘归它。 */
  menuUp(): boolean;
  /** 这一下能不能进编辑器。 */
  admits(source: Source): boolean;
  /** 这一下要不要在门口吞掉。inside = 宿主判断目标在不在这块地盘里。 */
  blocks(source: Source, inside: (root: unknown) => boolean): boolean;
  /** 把 Esc 交给最上面肯接的那个：handled = 接了；blocked = 超然的面不接，吞掉；none = 没人管，照常往下走。 */
  escape(): "handled" | "blocked" | "none";
  /** 指针挪到了哪（输入模块报；没有指针、最近一下是手指 = null）。 */
  point(where: unknown): void;
  /** 键盘归哪扇浮窗；null = 主视口（有超然的面开着时也是 null，那时谁都不通电）。 */
  keyboardWindow(): WindowEntry | null;
}

export function createInputGate(): InputGate {
  const faces: FaceEntry[] = [], windows: WindowEntry[] = [];
  let place: unknown = null, lit: WindowEntry | null = null;
  const upFaces = (): FaceEntry[] => faces.filter((f) => f.up());   // 名册按 rank 从高到低排好（face() 里插入），每次现问
  const isGuardedFace = (f: FaceEntry): boolean => f.kind === "face" && f.root !== undefined;
  const removeFrom = <T>(list: T[], x: T): void => { const i = list.indexOf(x); if (i >= 0) list.splice(i, 1); };
  const faceUp = (): boolean => faces.some((f) => f.kind === "face" && f.up());
  const pointed = (): WindowEntry | null => (place === null || faceUp() ? null : windows.find((w) => w.up() && w.contains(place)) ?? null);
  const relight = (): WindowEntry | null => {
    const w = pointed();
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
    faceUp,
    menuUp: () => faces.some((f) => f.kind === "menu" && f.up()),
    admits(source) {
      const up = upFaces();
      return up.length === 0 || (source !== "key" && !up.some((f) => f.kind === "face"));
    },
    blocks(source, inside) {
      const up = upFaces();
      if (up.length === 0) return false;
      if (up.some((f) => f.root !== undefined && inside(f.root))) return false;
      if (up.some(isGuardedFace)) return true;
      return source === "key" && up.some((f) => f.kind === "menu");
    },
    escape() {
      for (const f of upFaces()) {
        if (f.esc?.()) return "handled";
        if (isGuardedFace(f)) return "blocked";
      }
      return "none";
    },
    point(where) { place = where; relight(); },
    keyboardWindow: relight,
  };
}

/** 整页唯一的那一个。 */
export const inputGate: InputGate = createInputGate();
