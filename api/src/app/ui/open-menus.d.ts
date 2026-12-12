export interface OpenMenu {
    /** 这一下按下（composedPath）落在这个菜单的地盘里：菜单本身、打开它的那颗钮、从它开出来的下一层。 */
    contains(path: readonly EventTarget[]): boolean;
    /** 关掉（按在外面时交互内核叫）。 */
    close(): void;
}
/** 菜单开了：登记一行；返回退名册（关的时候叫，叫两次没事）。 */
export declare function registerOpenMenu(m: OpenMenu): () => void;
/** 交互内核的口（InteractionKernelDeps.menus，形状照 kernel.ts 的 OpenMenusPort；这里不 import 交互内核）。 */
export declare const openMenusPort: {
    open(): boolean;
    inside(where: unknown): boolean;
    closeOutside(where: unknown): boolean;
};
