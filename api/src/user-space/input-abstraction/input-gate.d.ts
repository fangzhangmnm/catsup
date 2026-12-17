import type { KeyEvt } from "../../controller/key-names.ts";
import { type MenuLayers } from "./menu-layers.ts";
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
    key(e: {
        readonly kind: "down" | "up";
        readonly key: string;
        readonly shift: boolean;
    }): void;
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
export declare function createInputGate(): InputGate;
/** 整页唯一的那一个。 */
export declare const inputGate: InputGate;
