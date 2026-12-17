import type { ApiCall } from "../../../systems/api/index.ts";
import type { OptionValue } from "../../../controller/tool-options.ts";
import { type InteractionActionItem, type InteractionField, type ListAction, type ListDisplay, type ListMark, type ListRow, type ListStatus } from "../ui-interface.ts";
import type { InteractionList } from "./list.ts";
/** 行尾的状态能改的一样（眼睛、锁、锁定选择）。[开, 关] 的「开」= 藏起、锁上、锁定选择这一边。 */
export interface HierarchySwitch {
    readonly id: string;
    /** 「…」里那一项的图标（点了会变成什么样）[开, 关]。 */
    readonly icon: readonly [string, string];
    /** 这一步叫什么 [开, 关]；也是「…」里的字。 */
    readonly step: readonly [string, string];
    /** 做完说什么 [开, 关]，后面接名字。 */
    readonly did: readonly [string, string];
    /** 页头「点状态改哪一样」那一颗：图标、悬停的话。 */
    readonly mode: {
        readonly icon: string;
        readonly label: string;
    };
    /** Alt+点 = 只显示这一个（眼睛）。 */
    readonly solo?: true;
    /** 「…」里也有这一项。 */
    readonly inMenu?: true;
}
/** 那一页交的一行。R = 那一页自己认的这一行是谁，这里原样交回。 */
export interface HierarchyNode<R> {
    readonly id: string;
    readonly ref: R;
    /** 这一行说的是哪样东西（它的身份；同一样东西的几行写同一个）。 */
    readonly thing: string;
    /** 名字、图标、「×N」、短字，照 ListRow 的意思。 */
    readonly row: Pick<ListRow, "label" | "unnamed" | "icon" | "count" | "tag">;
    /** fresh 不在这里写，这里自己标。 */
    readonly marks: readonly Exclude<ListMark, "fresh">[];
    /** 有没有孩子（没展开也要答）；children 只在展开着的时候问。 */
    readonly hasChildren: boolean;
    children(): readonly HierarchyNode<R>[];
    readonly rename: boolean;
    readonly drag: boolean;
    /** 在父亲的孩子里排第几、一共几个（照显示的先后，最上面 = 0）；读不出来 = null。自己不排的行（图层页读不了的节点）= 拖到它前面算第几个。 */
    readonly place: {
        readonly index: number;
        readonly count: number;
    } | null;
    /** 「…」里有没有上移、下移、移到最上、移到最下。 */
    readonly reorder: boolean;
    /** 行尾的状态（图标、角标；now = 现在是什么样，点了做什么由这里接着写）。没有 = 这一行没有状态，划过它不算。 */
    readonly status?: Omit<ListStatus, "label"> & {
        readonly now: string;
    };
    /** false = 这一行没有「Alt+点 = 只显示这一个」，Alt+点和平常点一样（图层页的背景）。 */
    readonly solo?: false;
    /** 「…」里这一页特有的项：menuTop 排在改名后面，menu 排在最后。 */
    readonly menuTop?: readonly InteractionActionItem[];
    readonly menu: readonly InteractionActionItem[];
    /** 这一行替哪几行站着（收着的「×N」）：里面有新出来的 = 这一行闪。 */
    readonly covers?: readonly string[];
    /** 抽屉里的几格；开着才问。 */
    drawer?(): readonly InteractionField[];
}
/** 这扇窗里哪些行开着，都是行的 id。那一页可以直接增删：expanded 只在 count、uncover、reparent 里改（改完这里写回去），drawers 哪里都行。 */
export interface HierarchyOpenRows {
    readonly expanded: Set<string>;
    readonly drawers: Set<string>;
}
export interface HierarchyControlPage<R> {
    /** 一页自己的：标题、开关、说明、搜索、命令钮、没有行时的话。 */
    frame(): Omit<ListDisplay, "pages" | "rows" | "statusModes" | "contextMenu">;
    /** 最上面一层的行；读不出来 = null。 */
    top(open: HierarchyOpenRows): readonly HierarchyNode<R>[] | null;
    /** 上游从上次问过以后变过没有（展开着哪些、here 不算，这里自己看）。订阅不到的页一直答 true：这里每次现排、和上次比。 */
    changed(): boolean;
    close(): void;
    /** 展开着哪些存在哪（层级 = 工作台的视图）。 */
    readonly expansion: {
        read(): readonly string[];
        write(rows: readonly string[]): void;
    };
    /** 整棵树的每一行 → 它的父亲那一行（最上面的 = null），不管展没展开：比出哪些是新出来的。读不出来 = null。 */
    everyRow(): ReadonlyMap<string, string | null> | null;
    /** 这一页现在说的是哪一样（图层页 = 现在这一层的定义）：换了 = 整页都是新的行，只记、不闪。不写 = 一直是同一样。 */
    subject?(): string;
    /** 现在在的那一行：换了 = 一路展开到它。 */
    here?(): string | null;
    /** 父亲都展开了，这一行还被别的盖着（合成一行的「×N」）= 在 open 里掀开。 */
    uncover?(row: string, open: HierarchyOpenRows): void;
    /** 说话用的：noun = 这一行的名字前面的词（「图层」；没有 = 空）；one = 一行叫什么（「这一份」）。 */
    readonly words: {
        noun(ref: R): string;
        readonly one: string;
    };
    readonly switches: readonly HierarchySwitch[];
    isOn(ref: R, id: string): boolean;
    /** 把这几行的这一样都改成 on。 */
    switchCalls(refs: readonly R[], id: string, on: boolean): readonly ApiCall[];
    /** 从 first 起手划过 ref：跟不跟着一起改（不跟的不算进「等 N 行」）。不写 = 都跟。 */
    follows?(first: R, ref: R): boolean;
    /** 开关做完说的那一句后面再接什么（图层页的背景：没画的地方变成什么）。不写 = 不接。 */
    switched?(ref: R, id: string, on: boolean): string;
    /** 同一个父亲底下、不是它的那些（只显示这一个的时候藏起的）。 */
    others(ref: R): readonly R[];
    renameCalls(ref: R, name: string): readonly ApiCall[];
    /** 在同一个父亲底下挪到第 to 个（先把它拿出来，再数到第 to 个的位置放进去）。 */
    moveCalls(ref: R, to: number): readonly ApiCall[];
    /** 能不能拖到 onto 下面（不能 = 为什么）。放进自己里面不用答。 */
    refuseDrop(ref: R, onto: R): string | null;
    /** 拖到 onto 那一行上（不是行间的缝）：放在里面的哪里由那一页定，本来就在它里面的也交过来。不写 = 照排到最后。 */
    dropOnto?(ref: R, onto: R, open: HierarchyOpenRows): void;
    /** 换父亲：放进 onto，排到现在的第 before 个前面（null = 最后）。 */
    reparent(ref: R, onto: R, before: number | null, open: HierarchyOpenRows): void;
    tap(ref: R, how: Extract<ListAction, {
        kind: "tap";
    }>, open: HierarchyOpenRows): void;
    /** 右键一行。不写 = 界面在那一行上弹它的「…」（ListDisplay.contextMenu），不经这里。 */
    context?(ref: R, row: string): void;
    /** 点了「×N」。 */
    count?(ref: R, open: HierarchyOpenRows): void;
    /** 点了「…」里这一页特有的一项。 */
    menu(ref: R, item: string, row: string, open: HierarchyOpenRows): void;
    option?(id: string): void;
    command?(id: string): void;
    /** 抽屉里改了一格。 */
    set?(key: string, value: OptionValue, open: HierarchyOpenRows): void;
    step(calls: readonly ApiCall[], label: string, o?: {
        readonly done?: string;
    }): boolean;
    say(text: string): void;
    refuse(text: string): void;
}
export declare function openHierarchyControl<R>(page: HierarchyControlPage<R>): InteractionList;
