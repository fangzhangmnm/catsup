export interface MenuEntry {
    readonly label: string;
    /** 这一点落在这一层自己的地盘里吗（不含打开它的钮）。 */
    contains(where: unknown): boolean;
    /** 打开它的地方（一颗钮、上一层菜单的一行）的落点：键盘照它算归哪一块，上一层也照它认。没有 = 钉在主视口上。 */
    readonly from?: unknown;
    /** 这一点落在打开它的钮上吗：按在钮上不算外面，那颗钮自己再点一次 = 收。 */
    onOpener?(where: unknown): boolean;
    /** 还在吗（元素被别处删了 = 当它收了，不能因为一块不在了的菜单吞键盘）。没写 = 在。 */
    up?(): boolean;
    /** Esc 先收它里面的一层：true = 收了里面的，这一层留着。 */
    back?(): boolean;
    /** 收了（不管为什么，只叫一次）：拆掉画面。 */
    onClose(): void;
}
export interface MenuTicket {
    close(): void;
    isOpen(): boolean;
}
export interface MenuLayers {
    open(m: MenuEntry): MenuTicket;
    /** 有一层开着。 */
    up(): boolean;
    /** 这一点落在哪一层的地盘里吗（不含打开它的钮）。 */
    contains(where: unknown): boolean;
    /** 这一点落在菜单里：一路找回最外面那一层是从哪打开的；钉在主视口上的 = null。 */
    origin(where: unknown): unknown;
    /** 按了一下：落在外面的收掉；收了 = true。 */
    press(where: unknown): boolean;
    /** 收最上面一层；没有开着的 = false。 */
    escape(): boolean;
    closeAll(): void;
}
/** 菜单开着时留给菜单自己的键：挑一项用的，不配 Ctrl / Alt。 */
export declare const keptByMenu: (e: {
    readonly key: string;
    readonly mods: {
        readonly ctrl: boolean;
        readonly alt: boolean;
    };
}) => boolean;
export declare function createMenuLayers(): MenuLayers;
