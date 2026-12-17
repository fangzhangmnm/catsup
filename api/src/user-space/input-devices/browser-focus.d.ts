export interface BrowserFocus {
    drop(): void; /** 正在打字的框放手，除非这一下就按在它里面（where = 这一下的 composedPath）。 */
    letGo(where: unknown): void;
    dispose(): void;
}
export interface BrowserFocusOpts {
    /** 这一刻不归这里管（面、菜单开着）。 */
    skip(): boolean;
}
export declare function attachBrowserFocus(win: Window, canvas: Element, opts: BrowserFocusOpts): BrowserFocus;
