export interface TreeListCell {
    readonly id: string;
    readonly icon: string;
    readonly label: string;
}
export interface TreeListRow {
    readonly id: string;
    readonly depth: number;
    readonly label: string;
    /** 没起名：淡色等宽。 */
    readonly unnamed?: boolean;
    readonly icon?: string;
    /** 小三角；没有孩子 = null。 */
    readonly caret: "open" | "closed" | null;
    /** 样子的记号：selected / here / hidden / band / fresh（刚出现的：闪一下、滚到看得见）。不认识的不画。 */
    readonly marks: readonly string[];
    /** 「×N」那颗钮：n = 几份、open = 摊开着。 */
    readonly count?: {
        readonly n: number;
        readonly open: boolean;
    };
    readonly cells: readonly TreeListCell[];
    readonly rename: boolean;
    readonly drag: boolean;
}
export interface TreeListInput {
    readonly rows: readonly TreeListRow[];
    /** 拖的时候落点最浅到第几层。 */
    readonly minDragDepth: number;
}
export interface TreeListCallbacks {
    tap(row: string, how: {
        readonly clicks: number;
        readonly shift: boolean;
        readonly ctrl: boolean;
    }): void;
    expand(row: string, open: boolean): void;
    count(row: string): void;
    cell(row: string, cell: string): void;
    rename(row: string, name: string): void;
    /** 拖到了 parent 那一行底下、before 那一行前面（null = 排最后）。 */
    drop(row: string, parent: string, before: string | null): void;
}
export interface TreeList {
    set(input: TreeListInput): void;
    close(): void;
}
/** 装进 host（一个会被这里清空、重画的元素）。scroller = 行多了由谁滚（缺 = host）。 */
export declare function mountTreeList(host: HTMLElement, cb: TreeListCallbacks, opts?: {
    readonly scroller?: HTMLElement;
}): TreeList;
