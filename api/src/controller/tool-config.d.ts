import type { QuantityTag } from "./units.ts";
export type OptionScope = "session" | "device" | "doc";
export interface Modifiers {
    ctrl?: boolean;
    shift?: boolean;
}
/** 各种选项共有的两条露不露规矩（2026-10-30 从 number / bool 各自那条收到一处）。 */
interface OptionShown {
    /** 只在这几个工作台露（软边橡皮的「最大角度」只管硬表面：网格体的边是拓扑，标平滑不看角度；移动的「复制」自由建模的移动不认）。 */
    readonly modes?: readonly string[];
    /** 只在同一组里另一个选项取这几个值时才露（拉出的「锁比例」只给平的形状；手柄的「朝向」只在手柄开着时；bool 按 "true" / "false" 比）。 */
    readonly shownWhen?: {
        readonly key: string;
        readonly in: readonly string[];
    };
    /** 这个选项有自己的控件、不进工具条（画画的大小 / 浓度 = 左栏 dial 那两根竖滑条，1-7）。值、存法照旧在这张表里。 */
    readonly elsewhere?: boolean;
    /** 只在选区是这几种样子时露（user 11-28「让工具条跟着这一下要做的事换：选了面就露插入的开关，选了边或点就露倒角的选项」；Claude Opus 5.5）。
     *  选区的样子 = 现在这一层里选中的最高那种图元：有面 = face；没面有边 = edge；只有点 = point；什么都没选 = empty（selectionShape 算）。不写 = 不看选区。 */
    readonly forSelection?: readonly SelectionShape[];
}
/** 选区的样子（工具条按它挑露哪几格）。 */
export type SelectionShape = "face" | "edge" | "point" | "empty";
/** 现在这一层的选区是哪一种样子：有面 = face，没面有边 = edge，只有点 = point，都没有 = empty。 */
export declare const selectionShape: (sel: {
    readonly face: readonly number[];
    readonly edge: readonly number[];
    readonly point: readonly number[];
} | null) => SelectionShape;
export interface EnumOption extends OptionShown {
    readonly kind: "enum";
    readonly label: string;
    readonly values: readonly {
        readonly id: string;
        readonly label: string;
        readonly hint?: string;
    }[];
    readonly def: string;
    readonly scope: OptionScope;
    /** 按住修饰键时临时成为哪个值（ctrl / shift / ctrlShift）。 */
    readonly modifiers?: {
        readonly ctrl?: string;
        readonly shift?: string;
        readonly ctrlShift?: string;
    };
}
export interface NumberOption extends OptionShown {
    readonly kind: "number";
    readonly label: string;
    readonly def: number;
    readonly min: number;
    readonly max: number;
    readonly step: number;
    /** 显示单位（纯标注；值的量纲由选项自己定义——调参纪律） */
    readonly unit?: string;
    /** 这个数是一个物理量（值存 SI：米 / 米每秒）：显示、− +、打字都按用户选的单位（units.ts；2026-10-28 user「都单位和用户选择单位对齐」）。给了它 unit 就不看。 */
    readonly quantity?: QuantityTag;
    readonly scope: OptionScope;
}
export interface BoolOption extends OptionShown {
    readonly kind: "bool";
    readonly label: string;
    readonly def: boolean;
    readonly scope: OptionScope;
    /** 有图标 = 画成图标开关（label 当提示字；拾取 点 / 边 / 面，user 10-28 夜「最好换成icon」）。 */
    readonly icon?: string;
}
export type OptionDef = EnumOption | NumberOption | BoolOption;
export type OptionTable = Readonly<Record<string, Readonly<Record<string, OptionDef>>>>;
type ValueOf<D> = D extends EnumOption ? D["values"][number]["id"] : D extends NumberOption ? number : D extends BoolOption ? boolean : never;
/** 持久化接缝（device scope 用）：同步 get / set，与 app 的 device-kv 同形。 */
export interface OptionKv {
    get(key: string): string | null;
    set(key: string, v: string | null): void;
}
/** 一个工具当前的全部选项（给 UI 生成用）。 */
export interface OptionEntry {
    readonly key: string;
    readonly def: OptionDef;
    readonly value: string | number | boolean;
}
export declare class ToolConfig<T extends OptionTable> {
    private readonly values;
    private readonly subs;
    readonly table: T;
    private readonly kv;
    private readonly kvPrefix;
    /** node strip-types 不认参数属性，故显式赋值。 */
    constructor(table: T, kv?: OptionKv, kvPrefix?: string);
    private k;
    private kvKey;
    /** 当前值（合法性由 set 保证）。 */
    get<K extends keyof T & string, O extends keyof T[K] & string>(tool: K, key: O): ValueOf<T[K][O]>;
    /** 写值：非法值被拒（返回 false，不改）；合法则存 + 按 scope 落盘 + 通知订阅者。 */
    set<K extends keyof T & string, O extends keyof T[K] & string>(tool: K, key: O, value: ValueOf<T[K][O]> | string | number | boolean): boolean;
    /** 回默认（一个工具的全部选项）。 */
    reset(tool: keyof T & string): void;
    /** 按住修饰键时的有效值（只对带 modifiers 的 enum 有意义；其余原样）。 */
    effective<K extends keyof T & string, O extends keyof T[K] & string>(tool: K, key: O, mods: Modifiers): ValueOf<T[K][O]>;
    /** 一个工具的选项条目（声明顺序），没有选项 → []。 */
    entries(tool: string): OptionEntry[];
    /** 某个 enum 值的标签（UI / hint 用）。 */
    labelOf(tool: string, key: string, value: string): string;
    subscribe(fn: (tool: string, key: string) => void): () => void;
    private coerce;
}
/** 一个选项的值合不合法、合法的样子（老的 ToolConfig.coerce 原样搬出来）：enum 不在表里 → undefined；number 夹到 [min, max] 并按 step 量化；bool 认 true / false / "1" / "0"。 */
export declare function coerceOption(def: OptionDef, value: unknown): string | number | boolean | undefined;
export declare const TOOL_OPTIONS: {
    /** 新建（自由建模；纪元账本 FM182，user 10-27「然后能不能加一个新建的tool，就是拖动然后新建，可以马前炮和马后炮，如果你想用马前炮的尺寸就点击」）：
     *  新建什么 + 点一下时的尺寸（= 马前炮；拖 = 拖多大就多大）。尺寸 = 边长（立方体 / 平面）或直径（圆柱 / 圆锥 / 球），存米、按显示单位显示。马后炮（对齐 / 尺寸 / 段数）照右键新建那一套。 */
    readonly create: {
        readonly kind: {
            readonly kind: "enum";
            readonly label: "形状";
            readonly values: readonly [{
                readonly id: "circleLoop";
                readonly label: "圆圈（只有边）";
            }, {
                readonly id: "squareLoop";
                readonly label: "方框（只有边）";
            }, {
                readonly id: "box";
                readonly label: "立方体";
            }, {
                readonly id: "cylinder";
                readonly label: "圆柱";
            }, {
                readonly id: "cone";
                readonly label: "圆锥";
            }, {
                readonly id: "sphere";
                readonly label: "球";
            }, {
                readonly id: "plane";
                readonly label: "平面";
            }];
            readonly def: "circleLoop";
            readonly scope: "session";
        };
        readonly lockAspect: {
            readonly kind: "bool";
            readonly label: "锁比例";
            readonly def: false;
            readonly scope: "session";
            readonly shownWhen: {
                readonly key: "kind";
                readonly in: readonly ["circleLoop", "squareLoop", "plane"];
            };
        };
        readonly size: {
            readonly kind: "number";
            readonly label: "点一下的尺寸";
            readonly def: 1;
            readonly min: 0.01;
            readonly max: 10000;
            readonly step: 0.01;
            readonly quantity: {
                readonly q: "length";
            };
            readonly scope: "session";
        };
    };
    /** 插入（新页面「插入/倒角」那一格，id = offset；2026-11-28 Claude Opus 5.5，user「为新页面做，都接上」）：Blender 插入面板的几个开关，默认值同 Blender。宽度、抬高是拖出来 / 打出来的，落定后的小窗里改。 */
    readonly offset: {
        readonly individual: {
            readonly kind: "bool";
            readonly label: "各自";
            readonly def: false;
            readonly scope: "session";
            readonly forSelection: readonly SelectionShape[];
        };
        readonly even: {
            readonly kind: "bool";
            readonly label: "等宽";
            readonly def: true;
            readonly scope: "session";
            readonly forSelection: readonly SelectionShape[];
        };
        readonly relative: {
            readonly kind: "bool";
            readonly label: "按边长";
            readonly def: false;
            readonly scope: "session";
            readonly forSelection: readonly SelectionShape[];
        };
        readonly boundary: {
            readonly kind: "bool";
            readonly label: "破口也插";
            readonly def: true;
            readonly scope: "session";
            readonly shownWhen: {
                readonly key: "individual";
                readonly in: readonly ["false"];
            };
            readonly forSelection: readonly SelectionShape[];
        };
        readonly edgeRail: {
            readonly kind: "bool";
            readonly label: "沿边滑";
            readonly def: false;
            readonly scope: "session";
            readonly shownWhen: {
                readonly key: "individual";
                readonly in: readonly ["false"];
            };
            readonly forSelection: readonly SelectionShape[];
        };
        readonly bevelOffsetType: {
            readonly kind: "enum";
            readonly label: "量法";
            readonly values: readonly [{
                readonly id: "offset";
                readonly label: "偏移";
            }, {
                readonly id: "width";
                readonly label: "宽";
            }, {
                readonly id: "depth";
                readonly label: "深";
            }, {
                readonly id: "percent";
                readonly label: "百分比";
            }, {
                readonly id: "absolute";
                readonly label: "沿边";
            }];
            readonly def: "offset";
            readonly scope: "session";
            readonly forSelection: readonly SelectionShape[];
        };
        readonly bevelSegments: {
            readonly kind: "number";
            readonly label: "段数";
            readonly def: 1;
            readonly min: 1;
            readonly max: 1000;
            readonly step: 1;
            readonly scope: "session";
            readonly forSelection: readonly SelectionShape[];
        };
        readonly bevelProfile: {
            readonly kind: "number";
            readonly label: "形状";
            readonly def: 0.5;
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.05;
            readonly scope: "session";
            readonly forSelection: readonly SelectionShape[];
        };
        readonly bevelClamp: {
            readonly kind: "bool";
            readonly label: "夹住重叠";
            readonly def: false;
            readonly scope: "session";
            readonly forSelection: readonly SelectionShape[];
        };
        readonly bevelLoopSlide: {
            readonly kind: "bool";
            readonly label: "沿边滑";
            readonly def: true;
            readonly scope: "session";
            readonly forSelection: readonly ["edge"];
        };
        readonly bevelMiterOuter: {
            readonly kind: "enum";
            readonly label: "外斜接";
            readonly values: readonly [{
                readonly id: "sharp";
                readonly label: "尖";
            }, {
                readonly id: "patch";
                readonly label: "补块";
            }, {
                readonly id: "arc";
                readonly label: "圆弧";
            }];
            readonly def: "sharp";
            readonly scope: "session";
            readonly forSelection: readonly ["edge"];
        };
        readonly bevelMiterInner: {
            readonly kind: "enum";
            readonly label: "内斜接";
            readonly values: readonly [{
                readonly id: "sharp";
                readonly label: "尖";
            }, {
                readonly id: "arc";
                readonly label: "圆弧";
            }];
            readonly def: "sharp";
            readonly scope: "session";
            readonly forSelection: readonly ["edge"];
        };
        readonly bevelSpread: {
            readonly kind: "number";
            readonly label: "内弧摊开";
            readonly def: 0.1;
            readonly min: 0;
            readonly max: 10000;
            readonly step: 0.01;
            readonly quantity: {
                readonly q: "length";
            };
            readonly scope: "session";
            readonly shownWhen: {
                readonly key: "bevelMiterInner";
                readonly in: readonly ["arc"];
            };
            readonly forSelection: readonly ["edge"];
        };
        readonly bevelVmesh: {
            readonly kind: "enum";
            readonly label: "角上";
            readonly values: readonly [{
                readonly id: "adj";
                readonly label: "网格填充";
            }, {
                readonly id: "cutoff";
                readonly label: "截断";
            }];
            readonly def: "adj";
            readonly scope: "session";
            readonly forSelection: readonly SelectionShape[];
        };
        readonly bevelMarkSeam: {
            readonly kind: "bool";
            readonly label: "标接缝";
            readonly def: false;
            readonly scope: "session";
            readonly forSelection: readonly SelectionShape[];
        };
        readonly bevelMarkSharp: {
            readonly kind: "bool";
            readonly label: "标硬边";
            readonly def: false;
            readonly scope: "session";
            readonly forSelection: readonly SelectionShape[];
        };
    };
    /** 操纵手柄（自由建模的移动 / 旋转 / 缩放；user 10-29 夜「mesh模式移动的时候单击新图元或者单击选区的时候应该出现gizmos」「然后rotate scale也一样，单击选区可以弹gizmos，
     *  然后右下小窗也有弹gizmos的功能」；设计稿 ai-docs/20261027-gizmo-design.md）：开着 = 选区上挂这把工具那一家把手（移动 = 箭头 + 平面块、旋转 = 环、缩放 = 方块 + 平面块，
     *  中心 = 这把工具的默认做法；挤出 = 箭头 + 中心）；点第二下（选中以后再点它，不是双击）开、选到别的 / 点空处关，工具条上不露这个开关（v0.17.61）；几把工具共用一个值（变换工具的手柄一直挂着，不看它）。朝向 = 那几根轴朝哪（设计稿 §2 全家同一套词）。 */
    readonly handles: {
        readonly show: {
            readonly kind: "bool";
            readonly label: "手柄";
            readonly def: false;
            readonly scope: "session";
        };
        readonly orient: {
            readonly kind: "enum";
            readonly label: "朝向";
            readonly values: readonly [{
                readonly id: "object";
                readonly label: "物件";
                readonly hint: "这个网格体自己的轴（和 X / Y / Z 锁轴同一套）";
            }, {
                readonly id: "world";
                readonly label: "世界";
                readonly hint: "世界的 X / Y / Z";
            }, {
                readonly id: "normal";
                readonly label: "法向";
                readonly hint: "选中的面的法向 = Z（边 / 点 = 连着的面的平均）";
            }];
            readonly def: "object";
            readonly scope: "session";
        };
    };
};
export type CatsUpToolConfig = ToolConfig<typeof TOOL_OPTIONS>;
export type OptionValue = string | number | boolean;
/** 工作台 tool_options 那一格的值：工具 → 选项 → 值。只写着改过的那几把工具；写着的那把工具整行都明写（withOption 写的时候补齐）。 */
export type ToolOptionValues = Readonly<Record<string, Readonly<Record<string, OptionValue>>>>;
/** 这一格写得对不对：每把工具、每个选项都是表里有的，每个值都已经是合法的样子（coerceOption 交回的就是它自己）。不对 = 工作台读文件时整格回到起始值（不修）。 */
export declare function isToolOptionValues(v: unknown): v is ToolOptionValues;
/** 这把工具那一行现在的值（表里声明的顺序）：写着的照写着的，没写的 = 表里的默认。表里没有这把工具 = {}。 */
export declare function optionRow(tool: string, stored: ToolOptionValues): Record<string, OptionValue>;
/** 改一格：交回新的整份（这把工具那一行全部明写），别的工具原样；表里没有这个选项、值不合法 = null（不改）。 */
export declare function withOption(stored: ToolOptionValues, tool: string, key: string, value: unknown): ToolOptionValues | null;
/** 条上露哪几格（表里声明的顺序）：住别处的（elsewhere）不露、shownWhen 不满足的不露、modes 不含这个工作台的不露、forSelection 不含选区现在的样子的不露。 */
export declare function optionEntries(tool: string, row: Readonly<Record<string, OptionValue>>, mode: string, sel: SelectionShape): OptionEntry[];
export {};
