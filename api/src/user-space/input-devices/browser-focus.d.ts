export interface BrowserFocus {
    drop(): void;
    dispose(): void;
}
export interface BrowserFocusOpts {
    /** 这一刻不归这里管（面、菜单开着）。 */
    skip(): boolean;
    /** 按过它之后焦点可以留着的（过渡，见递的人）。 */
    keeps?(el: Element): boolean;
}
export declare function attachBrowserFocus(win: Window, canvas: Element, opts: BrowserFocusOpts): BrowserFocus;
