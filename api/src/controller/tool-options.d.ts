import type { QuantityTag } from "./units.ts";
export type OptionScope = "session" | "device" | "doc";
export interface Modifiers {
    ctrl?: boolean;
    shift?: boolean;
}
/** 一个选项露不露要看的上下文（绘制工单第 19 刀，2026-12-12）：交互内核每一刻算一份，声明里的 when 写「这一格取哪几个值时露」。
 *  加一种按上下文的条件 = 这里多一格、交互内核算它（optionContext 那一处），声明照旧只写值。 */
export interface OptionContext {
    /** 现在的工作台（模式）。 */
    readonly mode: string;
    /** 这一层选区的样子（selectionShape 算）。 */
    readonly selection: SelectionShape;
    /** 这一层（正在编辑的那一层）的 image_mapping 里有没有带 image 的项。 */
    readonly layerHasImage: boolean;
}
/** 看上下文的露不露：写了的每一格都要满足（这一格的值在列出的几个里）；不写 = 不看那一格。 */
export type OptionWhen = {
    readonly [K in keyof OptionContext]?: readonly OptionContext[K][];
};
/** 一个选项常驻在哪（绘制工单第 19 刀，2026-12-12；原来的 onBar、elsewhere 并进来）：
 *  quick = 快捷按键面板（左上）；fader = 推子组（左栏右边的竖推子，只许数值的选项）；bar = 工具仪表盘的条上。
 *  不写 = 只在「…」里。「…」里永远全有（不在条上的都在，快捷按键面板、推子组上的也在）。马后炮的参数也用 bar：标了 = 折叠时也露（一个都没标 = 露第一个）。 */
export type OptionPinned = "quick" | "fader" | "bar";
/** 各种选项共有的露不露、摆在哪的规矩（2026-10-30 从 number / bool 各自那条收到一处）。P = 这一种选项能常驻在哪（推子只给数值的）。 */
interface OptionShown<P extends OptionPinned = "quick" | "bar"> {
    /** 只在同一组里另一个选项取这几个值时才露（拉出的「锁比例」只给平的形状；手柄的「朝向」只在手柄开着时；bool 按 "true" / "false" 比）。 */
    readonly shownWhen?: {
        readonly key: string;
        readonly in: readonly string[];
    };
    /** 看上下文才露（原来的 modes、forSelection 并进来，2026-12-12）：
     *  mode = 只在这几个工作台露（软边橡皮的「最大角度」只管硬表面；移动的「复制」自由建模的移动不认）；
     *  selection = 只在选区是这几种样子时露（user 11-28「让工具条跟着这一下要做的事换：选了面就露插入的开关，选了边或点就露倒角的选项」）；
     *  layerHasImage = 只在这一层有 / 没有画时露。 */
    readonly when?: OptionWhen;
    /** 常驻在哪（见 OptionPinned）。 */
    readonly pinned?: P;
    /** 几把工具共用一个值（2026-11-28 Claude Opus 5.5；Blender 的工具设置那一类：软选择是移动 / 旋转 / 缩放共用的，以后的变换中心、吸附同理）：
     *  值不存在这把工具那一行，存在名字叫 share 的那一行（工作台 tool_options 里和工具并列的一行）；读写只经下面那几个纯函数，工具和工具条不用知道。
     *  同一个 share 里同名的选项在每把工具的表里要写成一样（守卫 test/tool-config.test.ts）。 */
    readonly share?: string;
    /** 这个选项在配置组里的键名（存进文件的名字；2026-12-11 改名施工，用语规范 F05：配置组的字段不重复组名、一律 snake_case）。不写 = 和表里的键一样。
     *  表里的键是一把工具平铺的一行里的名字（几组共用的选项和工具自己的选项并排，所以带着组名）；存的时候照这一格。 */
    readonly stored?: string;
    /** 「…」里归哪一节（节的名字就是小标题；UX 表第 43 件，user 12-02「工具可以声明顺序和分组」）：不写 = 不分节。先后 = 在表里写的先后；同一节写散了也排在一起，排在它第一次出现的地方。 */
    readonly section?: string;
    /** 合租一个盒子（UX 表第 86 件，2026-12-03；user「这三个我建议合租一个盒子」「那个吸铁石点开才是选项」）：同一个名字的几格是一盒；条上只露第一个上条的那一格（总开关），
     *  点它 = 开关，点它右下角的小三角 / 长按 / 右键 = 弹出这一盒的其余几格（只放数量固定、带图标的开关；数量不定的几选一用下拉、不进盒子，
     *  user 12-03「能用下拉的为什么非要弄一大堆按钮」「特别是数量不确定的」）；盒子里的格不进「…」。只管样子，值照旧各是各的（field-strip.ts）。 */
    readonly box?: string;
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
    /** icon = 这一档的图标（声明点名 control: icon_select 时画在钮面和弹出的格子上）。 */
    readonly values: readonly {
        readonly id: string;
        readonly label: string;
        readonly hint?: string;
        readonly icon?: string;
        /** 下拉里的小标题：同一个 group 的几档挨着放、前面一行标题（2026-12-10，视图设置的像素、屏幕）。 */ readonly group?: string;
        /** 在哪一级一级的分类下面，从第一级起的一串名字（2026-12-16，UI 预制件工单第 7 刀）；不写 = 不在分类里。只有 category_list 照它排：第一级 = 一页，再往下 = 能展开的分类。 */ readonly category?: readonly string[];
        /** 这一档还没做：界面上灰着、选不了，写的是为什么（user 2026-12-03「先露着，灰色，提醒我们这个没做」）；值不合法（coerceOption 不收）。 */ readonly disabled?: string;
    }[];
    readonly def: string;
    readonly scope: OptionScope;
    /** 点名用哪一块预制块（UI 预制件工单第 1 刀，2026-12-16）。不写 = 下拉；icon_select = 只露图标的下拉（每一档都要有图标，名字进提示；2026-12-02 UX 表第 43 件）；
     *  category_list = 一直铺着的分类列表（几档各写 category），点一项就生效，给要连着试的几选一用。 */
    readonly control?: {
        readonly name: "select" | "icon_select" | "category_list";
    };
    /** 按住修饰键时临时成为哪个值（ctrl / shift / ctrlShift）。 */
    readonly modifiers?: {
        readonly ctrl?: string;
        readonly shift?: string;
        readonly ctrlShift?: string;
    };
}
export interface NumberOption extends OptionShown<OptionPinned> {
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
    /** 拿着这把工具（常驻、借着、手势里）时滚轮改的就是这一格（2026-12-02，Claude Opus 5.5；照 Blender 环切切之前滚轮改几刀）：往上一格 = + step，夹在 min..max；
     *  PageUp / PageDown 同。规矩在交互内核（src/user-space/interaction/kernel.ts 的滚轮那一段）；一把工具最多一格写它。手势外改 = 常驻，手势里改 = 只管这一下。 */
    readonly wheel?: true;
    /** 点名用哪一块预制块（UI 预制件工单第 1 刀，2026-12-16；表 = src/app/ui/field-control.ts）。不写 = 数值默认的那一块（步进：− 值 +）。
     *  slider = 一根横滑条（滑条 · 点了能打字的数值 · 归零）（2026-12-15，user：「对，以及图层的透明度也应该用滑块，一起改」）；拖着的时候值一直交，落在 step 上。
     *  colors = 轨道从左到右的颜色（等距）：让人看得出往哪边拖变成什么；不写 = 从 0（或者最小值）填到现在的值。 */
    readonly control?: {
        readonly name: "stepper";
    } | {
        readonly name: "slider";
        readonly colors?: readonly string[];
    };
}
export interface BoolOption extends OptionShown {
    readonly kind: "bool";
    readonly label: string;
    readonly def: boolean;
    readonly scope: OptionScope;
    /** 有图标 = 画成图标开关（label 当提示字；拾取 点 / 边 / 面，user 10-28 夜「最好换成icon」）。 */
    readonly icon?: string;
}
/** 颜色的选项（绘制工单第 24 刀，2026-12-12）：值 = "#rrggbb"（sRGB，每个通道 8 位，小写）。界面上的控件 = 一块色块，点了 = 取色面板指着这一格（取色面板 = 界面零件库的色轮）。 */
export interface ColorOption extends OptionShown {
    readonly kind: "color";
    readonly label: string;
    readonly def: string;
    readonly scope: OptionScope;
}
/** 一条曲线（绘制工单第 76 刀，2026-12-15）：值 = 一串字，写法和读法在 ./curve-ramp-values.ts。界面上 = 一块曲线编辑器，比一行高。accent = 曲线的颜色（CSS；不写 = 强调色）。 */
export interface CurveOption extends OptionShown {
    readonly kind: "curve";
    readonly label: string;
    readonly def: string;
    readonly scope: OptionScope;
    readonly accent?: string;
}
/** 一条色带（同一刀）：值 = 一串字，写法同上。界面上 = 一块色带编辑器，下面一行是点着的那个色标的颜色（取色面板指得到）。 */
export interface RampOption extends OptionShown {
    readonly kind: "ramp";
    readonly label: string;
    readonly def: string;
    readonly scope: OptionScope;
}
export type OptionDef = EnumOption | NumberOption | BoolOption | ColorOption | CurveOption | RampOption;
/** 文字的字段（2026-12-07，user：「加文字字段可以」）：一行字。物件设置窗口的名字用。不是工具选项：不进配置、不在 OptionDef 里，
 *  所以配置的表、查值的函数都不认识它；界面上和别的字段用同一个控件（src/app/ui/field-control.ts）。 */
export interface TextOption {
    readonly kind: "text";
    readonly label: string;
    /** 空着时框里淡色的字。 */
    readonly placeholder?: string;
}
/** 色板（UI 预制件工单第 4 刀，2026-12-16）：一串颜色，各带名字和一小段字；值 = 一串字，写法和读法在 ./palette-value.ts。只给人看，没有哪一块预制块改它。
 *  和文字一样不是工具选项：不进配置、不在 OptionDef 里。 */
export interface PaletteOption {
    readonly kind: "palette";
    readonly label: string;
}
/** 界面上的一格的声明：工具选项的几种，加文字、色板。 */
export type FieldDef = OptionDef | TextOption | PaletteOption;
export type OptionTable = Readonly<Record<string, Readonly<Record<string, OptionDef>>>>;
type ValueOf<D> = D extends EnumOption ? D["values"][number]["id"] : D extends NumberOption ? number : D extends BoolOption ? boolean : D extends ColorOption ? string : never;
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
/** 锁轴的八档（图标库 axis-lock-*）：**只用来披露**——手势里按了 X / Y / Z、拖了哪个把手，工具仪表盘上只读地亮出这一格（交互内核 toolConfig 拼）。
 *  不是哪把工具的选项、不进配置（2026-12-03 晚 user「gizmos模式的左栏复制不应该带，因为有gizmos」：复制那一行拿掉了；定轴移动、定轴旋转做的时候再有能点的锁轴，UX 表第 48 件）。 */
export declare const AXIS_LOCK_DISCLOSURE: {
    readonly kind: "enum";
    readonly label: string;
    readonly control: {
        readonly name: "icon_select";
    };
    readonly values: readonly [{
        readonly id: "none";
        readonly label: string;
        readonly icon: "axis-lock-none";
    }, {
        readonly id: "x";
        readonly label: "X";
        readonly icon: "axis-lock-x";
    }, {
        readonly id: "y";
        readonly label: "Y";
        readonly icon: "axis-lock-y";
    }, {
        readonly id: "z";
        readonly label: "Z";
        readonly icon: "axis-lock-z";
    }, {
        readonly id: "xy";
        readonly label: "XY 面";
        readonly icon: "axis-lock-xy";
    }, {
        readonly id: "yz";
        readonly label: "YZ 面";
        readonly icon: "axis-lock-yz";
    }, {
        readonly id: "zx";
        readonly label: "ZX 面";
        readonly icon: "axis-lock-zx";
    }, {
        readonly id: "n";
        readonly label: string;
        readonly icon: "axis-lock-n";
    }];
    readonly def: "none";
    readonly scope: "session";
    readonly section: string;
    readonly pinned: "bar";
};
/** 改轴钮（UX 表第 76 件，2026-12-03；user「编辑轴需要一个单独好按的按钮」「先放仪表盘试一下吧」）：工具仪表盘条上单独一格，挨着朝向、变换中心。
 *  不是配置：值 = 底座这一刻是不是等着改轴；改它 = 交互内核转给底座（配置组写保留的 AXIS_EDIT_GROUP，同马后炮）。 */
export declare const AXIS_EDIT_TOGGLE: {
    readonly kind: "bool";
    readonly label: string;
    readonly def: false;
    readonly scope: "session";
    readonly icon: "axis-edit";
    readonly section: string;
    readonly pinned: "bar";
};
/** 一行选项里的拾取范围（PICK 那三个开关）：这把工具没有这三个开关 = null（不限）；全关 = 当全开 = null。 */
export declare function pickKindsOf(row: Readonly<Record<string, OptionValue>>): {
    points: boolean;
    edges: boolean;
    faces: boolean;
} | null;
export declare const TOOL_OPTIONS: {
    /** 新建（自由建模；纪元账本 FM182，user 10-27「然后能不能加一个新建的tool，就是拖动然后新建，可以马前炮和马后炮，如果你想用马前炮的尺寸就点击」）：
     *  新建什么 + 点一下时的尺寸（= 马前炮；拖 = 拖多大就多大）。尺寸 = 边长（立方体 / 平面）或直径（圆柱 / 圆锥 / 球），存米、按显示单位显示。马后炮（对齐 / 尺寸 / 段数）照右键新建那一套。 */
    readonly create: {
        readonly kind: {
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "circle_loop";
                readonly label: "圆圈（只有边）";
            }, {
                readonly id: "square_loop";
                readonly label: "方框（只有边）";
            }, {
                readonly id: "box";
                readonly label: string;
            }, {
                readonly id: "cylinder";
                readonly label: string;
            }, {
                readonly id: "cone";
                readonly label: string;
            }, {
                readonly id: "sphere";
                readonly label: string;
            }, {
                readonly id: "plane";
                readonly label: string;
            }];
            readonly def: "circle_loop";
            readonly scope: "session";
        };
        readonly lockAspect: {
            readonly stored: "lock_aspect";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly shownWhen: {
                readonly key: "kind";
                readonly in: readonly ["circle_loop", "square_loop", "plane"];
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
    /** 插入（新页面「插入/倒角」那一格，id = inset；2026-11-28 Claude Opus 5.5，user「为新页面做，都接上」）：Blender 插入面板的几个开关，默认值同 Blender。宽度、抬高是拖出来 / 打出来的，落定后的小窗里改。 */
    readonly inset: {
        readonly lock: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-master";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGrid: {
            readonly stored: "to_grid";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-to-grid";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapLength: {
            readonly stored: "length";
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "session";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
        };
        readonly individual: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly even: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly relative: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly boundary: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly shownWhen: {
                readonly key: "individual";
                readonly in: readonly ["false"];
            };
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly edgeRail: {
            readonly stored: "edge_rail";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly shownWhen: {
                readonly key: "individual";
                readonly in: readonly ["false"];
            };
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly outset: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly shownWhen: {
                readonly key: "individual";
                readonly in: readonly ["false"];
            };
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly selectOuter: {
            readonly stored: "select_outer";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
    };
    /** 倒角（2026-12-03 和插入分家，Claude Opus 5.5；user 11-30「插入和倒角分家」、12-03「把左栏的倒角……按照模式工具的标准……做好」）：原来在插入那一行的 bevel* 那一套原样搬来
     *  （左栏的倒角、Ctrl+B / Ctrl+Shift+B 读的都是这一行）。只对边和点（选着面 = 倒它的边）。 */
    readonly bevel: {
        readonly bevelOffsetType: {
            readonly stored: "offset_type";
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "offset";
                readonly label: string;
            }, {
                readonly id: "width";
                readonly label: string;
            }, {
                readonly id: "depth";
                readonly label: string;
            }, {
                readonly id: "percent";
                readonly label: string;
            }, {
                readonly id: "absolute";
                readonly label: string;
            }];
            readonly def: "offset";
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly bevelSegments: {
            readonly stored: "segments";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 1;
            readonly max: 1000;
            readonly step: 1;
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly bevelProfile: {
            readonly stored: "profile";
            readonly kind: "number";
            readonly label: string;
            readonly def: 0.5;
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.05;
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly bevelClamp: {
            readonly stored: "clamp";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly bevelLoopSlide: {
            readonly stored: "loop_slide";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly ["edge"];
            };
            readonly section: string;
        };
        readonly bevelMiterOuter: {
            readonly stored: "miter_outer";
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "sharp";
                readonly label: string;
            }, {
                readonly id: "patch";
                readonly label: string;
            }, {
                readonly id: "arc";
                readonly label: string;
            }];
            readonly def: "sharp";
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly ["edge"];
            };
            readonly section: string;
        };
        readonly bevelMiterInner: {
            readonly stored: "miter_inner";
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "sharp";
                readonly label: string;
            }, {
                readonly id: "arc";
                readonly label: string;
            }];
            readonly def: "sharp";
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly ["edge"];
            };
            readonly section: string;
        };
        readonly bevelSpread: {
            readonly stored: "spread";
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
            readonly when: {
                readonly selection: readonly ["edge"];
            };
            readonly section: string;
        };
        readonly bevelVmesh: {
            readonly stored: "vmesh";
            readonly kind: "enum";
            readonly label: "角上";
            readonly values: readonly [{
                readonly id: "adj";
                readonly label: string;
            }, {
                readonly id: "cutoff";
                readonly label: string;
            }];
            readonly def: "adj";
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly bevelMarkSeam: {
            readonly stored: "mark_seam";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
        readonly bevelMarkSharp: {
            readonly stored: "mark_sharp";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly selection: readonly SelectionShape[];
            };
            readonly section: string;
        };
    };
    /** 环切（2026-12-02 Claude Opus 5.5；user 12-02「环切的时候鼠标滚轮是不是应该可以调整段数」）：切几刀。切之前（悬停、Ctrl+R 借着）滚轮 / PageUp / PageDown 改，
     *  照 Blender 环切的第一步；切完小窗里还能改。范围同小窗。 */
    /** 复制（2026-12-02）：拾取范围那一组（和挤出一样共用）；2026-12-03 加对齐那一节（锁轴、吸附）。 */
    readonly copy: {
        readonly lock: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-master";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGeometry: {
            readonly stored: "to_geometry";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "snap-to-geometry";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGrid: {
            readonly stored: "to_grid";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-to-grid";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapLength: {
            readonly stored: "length";
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "session";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
        };
        readonly orient: {
            readonly stored: "orientation";
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "axes";
                readonly label: string;
                readonly hint: "坐标架工具定的那一套轴";
                readonly icon: "orient-axes";
                readonly disabled: "坐标架工具还没做";
            }, {
                readonly id: "object";
                readonly label: string;
                readonly hint: "这一层自己的轴；只选着一个部件 = 这个部件自己的轴";
                readonly icon: "orient-object";
            }, {
                readonly id: "world";
                readonly label: string;
                readonly hint: "世界的 X / Y / Z";
                readonly icon: "orient-world";
            }, {
                readonly id: "normal";
                readonly label: string;
                readonly hint: "选中的面的法向 = Z（边 / 点 = 连着的面的平均）";
                readonly icon: "orient-normal";
            }, {
                readonly id: "custom";
                readonly label: string;
                readonly hint: "改过的轴：只管这一次变换，落定就回到原来那一档";
                readonly icon: "orient-custom";
                readonly disabled: "按改轴（Ctrl + .）改过轴才有；点别的档 = 丢掉改过的";
            }];
            readonly def: "object";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pivot: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "object";
                readonly label: string;
                readonly hint: string;
                readonly icon: "pivot-object";
            }, {
                readonly id: "center";
                readonly label: string;
                readonly hint: "选中的东西的包围盒的中心（包围盒照朝向的轴量）；只选着一个部件 = 这个部件的原点";
                readonly icon: "pivot-center";
            }, {
                readonly id: "bottom";
                readonly label: string;
                readonly hint: "包围盒最低那一面的中心：缩放时底不动、往地上摆时拿底去对";
                readonly icon: "pivot-bottom";
            }, {
                readonly id: "custom";
                readonly label: string;
                readonly hint: "改过的变换中心：只管这一次变换，落定就回到原来那一档";
                readonly icon: "pivot-custom";
                readonly disabled: "按改轴（Ctrl + .）改过中心才有；点别的档 = 丢掉改过的";
            }];
            readonly def: "center";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickVerts: {
            readonly stored: "points";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-vertex";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickEdges: {
            readonly stored: "edges";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-edge";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickFaces: {
            readonly stored: "faces";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-face";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
    };
    /** 刀：落点吸到光标下的点和边是常驻的（user 2026-12-03 晚「刀必须吸到点和边」），没有「吸到几何」那一格；吸附开着、勾了取整 = 边上的刀点从近的那一头量、取吸附长度的整数倍（UX 表第 86 件）。 */
    readonly knife: {
        readonly lock: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-master";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGrid: {
            readonly stored: "to_grid";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-to-grid";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapLength: {
            readonly stored: "length";
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "session";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
        };
    };
    readonly loop_cut: {
        readonly cuts: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 1;
            readonly max: 64;
            readonly step: 1;
            readonly scope: "session";
            readonly wheel: true;
        };
    };
    /** 桥接（2026-12-16 Claude Opus 5.5；user「现在开始做工具吧」）：连上时在桥上切几刀、切出来怎么弯；缺省同 Blender。扭转、三圈以上怎么连只对那一次有意思，只在马后炮里。马后炮也照这几格的声明。 */
    readonly bridge: {
        readonly cuts: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 0;
            readonly min: 0;
            readonly max: 64;
            readonly step: 1;
            readonly scope: "session";
            readonly pinned: "bar";
            readonly wheel: true;
        };
        readonly interpolation: {
            readonly kind: "enum";
            readonly label: "中间怎么弯";
            readonly values: readonly [{
                readonly id: "linear";
                readonly label: string;
            }, {
                readonly id: "path";
                readonly label: "沿路径";
            }, {
                readonly id: "surface";
                readonly label: "顺着两头的面";
            }];
            readonly def: "path";
            readonly scope: "session";
            readonly section: "切了几刀之后";
        };
        readonly smoothness: {
            readonly kind: "number";
            readonly label: "弯多少";
            readonly def: 1;
            readonly min: 0;
            readonly max: 1000;
            readonly step: 0.1;
            readonly scope: "session";
            readonly section: "切了几刀之后";
        };
        readonly profile_factor: {
            readonly kind: "number";
            readonly label: "中间胀缩";
            readonly def: 0;
            readonly min: -1000;
            readonly max: 1000;
            readonly step: 0.1;
            readonly scope: "session";
            readonly section: "切了几刀之后";
        };
        readonly profile_shape: {
            readonly kind: "enum";
            readonly label: "胀缩的形状";
            readonly values: readonly [{
                readonly id: "smooth";
                readonly label: string;
            }, {
                readonly id: "sphere";
                readonly label: string;
            }, {
                readonly id: "root";
                readonly label: "平方根";
            }, {
                readonly id: "inverse_square";
                readonly label: string;
            }, {
                readonly id: "sharp";
                readonly label: string;
            }, {
                readonly id: "linear";
                readonly label: string;
            }];
            readonly def: "smooth";
            readonly scope: "session";
            readonly section: "切了几刀之后";
        };
    };
    /** 选择怎么合进已有选区。2026-10-28 收成两档（纪元账本 FM158；user「我觉得四个模式太麻烦了……就是两个模式，非shift模式是替换。shift模式是 拖动是加选，然后点击是xor」
     *  「12同意」）：替换 / 多选（= 按住 Shift：拖 = 加选、点 = 切换）；Ctrl 照旧减选；多选里点空处 = 清空；有笔 / 触屏的设备默认多选（平板多选高频、没有 Shift）。
     *  2026-11-28：「自动」= 照这一下的设备查立场表（鼠标替换、笔 / 手指多选），规矩在 controller/stance.ts，不在这里猜设备。 */
    readonly select: {
        readonly pickVerts: {
            readonly stored: "points";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-vertex";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickEdges: {
            readonly stored: "edges";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-edge";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickFaces: {
            readonly stored: "faces";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-face";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly mode: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "replace";
                readonly label: string;
                readonly hint: string;
                readonly icon: "selection-replace";
            }, {
                readonly id: "add";
                readonly label: string;
                readonly hint: "点 / 框到的加进选区";
                readonly icon: "selection-union";
            }, {
                readonly id: "subtract";
                readonly label: string;
                readonly hint: "点 / 框到的从选区里去掉";
                readonly icon: "selection-difference";
            }, {
                readonly id: "xor";
                readonly label: string;
                readonly hint: "点 / 框到的里面，选着的去掉、没选的加上";
                readonly icon: "selection-xor";
            }];
            readonly def: "replace";
            readonly scope: "session";
            readonly pinned: "bar";
        };
        /** 空处拖 = 框 / 套索（账本 UX5「套索要进 0.16」；2026-10-28 Claude Opus 5.5）：选择工具和自由建模的操作工具（没选区时空处拖）共用这一项（share）。布尔默认照 stance.ts BOOLEAN_DEFAULT（鼠标：框 = 替换、套索 = 加）。 */
        readonly drag: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "box";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-rectangle";
            }, {
                readonly id: "lasso";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-freehand";
            }, {
                readonly id: "circle";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-pen";
            }];
            readonly def: "box";
            readonly scope: "session";
            readonly share: "select_drag";
            readonly pinned: "bar";
        };
    };
    readonly move: {
        readonly drag: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "box";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-rectangle";
            }, {
                readonly id: "lasso";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-freehand";
            }, {
                readonly id: "circle";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-pen";
            }];
            readonly def: "box";
            readonly scope: "session";
            readonly share: "select_drag";
            readonly pinned: "bar";
        };
        readonly preserveUv: {
            readonly stored: "correct_face_attributes";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "preserve_uv";
            readonly when: {
                readonly layerHasImage: readonly [true];
            };
            readonly pinned: "bar";
        };
        /** 沿边滑（自由建模移动的一种模式；Blender G G；user 10-28 夜「5 做，快捷键同意，然后手势的话就是g的gizmos的一种模式」）：开着 = 移动时每个点只沿它连出去的边滑（不离开原来的面）。 */
        readonly slide: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
        };
        /** 移动的「复制」开关（DT14，user 2026-10-25「平板上想一下如何复制move，我觉得可以算到move的context menu里面可以开复制」）：开着 = 每次移动都是复制（锁住式，平板没有 Ctrl）；键盘 Ctrl / Alt 照旧临时复制。 */
        readonly copy: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["geometry", "verify", "object"];
            };
        };
        readonly lock: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-master";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGeometry: {
            readonly stored: "to_geometry";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "snap-to-geometry";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGrid: {
            readonly stored: "to_grid";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-to-grid";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapLength: {
            readonly stored: "length";
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "session";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
        };
        readonly orient: {
            readonly stored: "orientation";
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "axes";
                readonly label: string;
                readonly hint: "坐标架工具定的那一套轴";
                readonly icon: "orient-axes";
                readonly disabled: "坐标架工具还没做";
            }, {
                readonly id: "object";
                readonly label: string;
                readonly hint: "这一层自己的轴；只选着一个部件 = 这个部件自己的轴";
                readonly icon: "orient-object";
            }, {
                readonly id: "world";
                readonly label: string;
                readonly hint: "世界的 X / Y / Z";
                readonly icon: "orient-world";
            }, {
                readonly id: "normal";
                readonly label: string;
                readonly hint: "选中的面的法向 = Z（边 / 点 = 连着的面的平均）";
                readonly icon: "orient-normal";
            }, {
                readonly id: "custom";
                readonly label: string;
                readonly hint: "改过的轴：只管这一次变换，落定就回到原来那一档";
                readonly icon: "orient-custom";
                readonly disabled: "按改轴（Ctrl + .）改过轴才有；点别的档 = 丢掉改过的";
            }];
            readonly def: "object";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pivot: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "object";
                readonly label: string;
                readonly hint: string;
                readonly icon: "pivot-object";
            }, {
                readonly id: "center";
                readonly label: string;
                readonly hint: "选中的东西的包围盒的中心（包围盒照朝向的轴量）；只选着一个部件 = 这个部件的原点";
                readonly icon: "pivot-center";
            }, {
                readonly id: "bottom";
                readonly label: string;
                readonly hint: "包围盒最低那一面的中心：缩放时底不动、往地上摆时拿底去对";
                readonly icon: "pivot-bottom";
            }, {
                readonly id: "custom";
                readonly label: string;
                readonly hint: "改过的变换中心：只管这一次变换，落定就回到原来那一档";
                readonly icon: "pivot-custom";
                readonly disabled: "按改轴（Ctrl + .）改过中心才有；点别的档 = 丢掉改过的";
            }];
            readonly def: "center";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickVerts: {
            readonly stored: "points";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-vertex";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickEdges: {
            readonly stored: "edges";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-edge";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickFaces: {
            readonly stored: "faces";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-face";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly proportional: {
            readonly stored: "enabled";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
        };
        readonly proportionalSize: {
            readonly stored: "size";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 0.001;
            readonly max: 10000;
            readonly step: 0.001;
            readonly quantity: {
                readonly q: "length";
            };
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalFalloff: {
            readonly stored: "falloff";
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "smooth";
                readonly label: string;
            }, {
                readonly id: "sphere";
                readonly label: string;
            }, {
                readonly id: "root";
                readonly label: string;
            }, {
                readonly id: "inverse_square";
                readonly label: string;
            }, {
                readonly id: "sharp";
                readonly label: string;
            }, {
                readonly id: "linear";
                readonly label: string;
            }, {
                readonly id: "constant";
                readonly label: string;
            }, {
                readonly id: "random";
                readonly label: string;
            }];
            readonly def: "smooth";
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        /** 不透明度（2026-12-12，user：「O应该也吃透明度」；12-12 第 17 刀前置的讨论「软选择还是半径和不透明度，低的时候就是可以微调」）：
         *  软选择带动的点照衰减算出的系数再乘它（1 = 照衰减走，0.5 = 只走一半）；选中的点不受它管。常驻在推子组，0.01..1 跨两个十倍 = 对数刻度，低的时候档细。 */
        readonly proportionalOpacity: {
            readonly stored: "opacity";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 0.01;
            readonly max: 1;
            readonly step: 0.001;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalConnected: {
            readonly stored: "connected";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalProjected: {
            readonly stored: "projected";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
    };
    readonly rotate: {
        readonly drag: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "box";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-rectangle";
            }, {
                readonly id: "lasso";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-freehand";
            }, {
                readonly id: "circle";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-pen";
            }];
            readonly def: "box";
            readonly scope: "session";
            readonly share: "select_drag";
            readonly pinned: "bar";
        };
        readonly preserveUv: {
            readonly stored: "correct_face_attributes";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "preserve_uv";
            readonly when: {
                readonly layerHasImage: readonly [true];
            };
            readonly pinned: "bar";
        };
        /** 旋转的「复制」开关（同移动；按住 Ctrl 临时复制；user 2026-10-26「移动旋转也是ctrl复制开关吧」）。 */
        readonly copy: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["geometry", "verify", "object"];
            };
        };
        readonly lock: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-master";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGeometry: {
            readonly stored: "to_geometry";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "snap-to-geometry";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGrid: {
            readonly stored: "to_grid";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-to-grid";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapLength: {
            readonly stored: "length";
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "session";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
        };
        readonly orient: {
            readonly stored: "orientation";
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "axes";
                readonly label: string;
                readonly hint: "坐标架工具定的那一套轴";
                readonly icon: "orient-axes";
                readonly disabled: "坐标架工具还没做";
            }, {
                readonly id: "object";
                readonly label: string;
                readonly hint: "这一层自己的轴；只选着一个部件 = 这个部件自己的轴";
                readonly icon: "orient-object";
            }, {
                readonly id: "world";
                readonly label: string;
                readonly hint: "世界的 X / Y / Z";
                readonly icon: "orient-world";
            }, {
                readonly id: "normal";
                readonly label: string;
                readonly hint: "选中的面的法向 = Z（边 / 点 = 连着的面的平均）";
                readonly icon: "orient-normal";
            }, {
                readonly id: "custom";
                readonly label: string;
                readonly hint: "改过的轴：只管这一次变换，落定就回到原来那一档";
                readonly icon: "orient-custom";
                readonly disabled: "按改轴（Ctrl + .）改过轴才有；点别的档 = 丢掉改过的";
            }];
            readonly def: "object";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pivot: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "object";
                readonly label: string;
                readonly hint: string;
                readonly icon: "pivot-object";
            }, {
                readonly id: "center";
                readonly label: string;
                readonly hint: "选中的东西的包围盒的中心（包围盒照朝向的轴量）；只选着一个部件 = 这个部件的原点";
                readonly icon: "pivot-center";
            }, {
                readonly id: "bottom";
                readonly label: string;
                readonly hint: "包围盒最低那一面的中心：缩放时底不动、往地上摆时拿底去对";
                readonly icon: "pivot-bottom";
            }, {
                readonly id: "custom";
                readonly label: string;
                readonly hint: "改过的变换中心：只管这一次变换，落定就回到原来那一档";
                readonly icon: "pivot-custom";
                readonly disabled: "按改轴（Ctrl + .）改过中心才有；点别的档 = 丢掉改过的";
            }];
            readonly def: "center";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickVerts: {
            readonly stored: "points";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-vertex";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickEdges: {
            readonly stored: "edges";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-edge";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickFaces: {
            readonly stored: "faces";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-face";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly proportional: {
            readonly stored: "enabled";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
        };
        readonly proportionalSize: {
            readonly stored: "size";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 0.001;
            readonly max: 10000;
            readonly step: 0.001;
            readonly quantity: {
                readonly q: "length";
            };
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalFalloff: {
            readonly stored: "falloff";
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "smooth";
                readonly label: string;
            }, {
                readonly id: "sphere";
                readonly label: string;
            }, {
                readonly id: "root";
                readonly label: string;
            }, {
                readonly id: "inverse_square";
                readonly label: string;
            }, {
                readonly id: "sharp";
                readonly label: string;
            }, {
                readonly id: "linear";
                readonly label: string;
            }, {
                readonly id: "constant";
                readonly label: string;
            }, {
                readonly id: "random";
                readonly label: string;
            }];
            readonly def: "smooth";
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        /** 不透明度（2026-12-12，user：「O应该也吃透明度」；12-12 第 17 刀前置的讨论「软选择还是半径和不透明度，低的时候就是可以微调」）：
         *  软选择带动的点照衰减算出的系数再乘它（1 = 照衰减走，0.5 = 只走一半）；选中的点不受它管。常驻在推子组，0.01..1 跨两个十倍 = 对数刻度，低的时候档细。 */
        readonly proportionalOpacity: {
            readonly stored: "opacity";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 0.01;
            readonly max: 1;
            readonly step: 0.001;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalConnected: {
            readonly stored: "connected";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalProjected: {
            readonly stored: "projected";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
    };
    readonly scale: {
        readonly drag: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "box";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-rectangle";
            }, {
                readonly id: "lasso";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-freehand";
            }, {
                readonly id: "circle";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-pen";
            }];
            readonly def: "box";
            readonly scope: "session";
            readonly share: "select_drag";
            readonly pinned: "bar";
        };
        readonly preserveUv: {
            readonly stored: "correct_face_attributes";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "preserve_uv";
            readonly when: {
                readonly layerHasImage: readonly [true];
            };
            readonly pinned: "bar";
        };
        readonly lock: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-master";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGeometry: {
            readonly stored: "to_geometry";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "snap-to-geometry";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGrid: {
            readonly stored: "to_grid";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-to-grid";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapLength: {
            readonly stored: "length";
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "session";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
        };
        readonly orient: {
            readonly stored: "orientation";
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "axes";
                readonly label: string;
                readonly hint: "坐标架工具定的那一套轴";
                readonly icon: "orient-axes";
                readonly disabled: "坐标架工具还没做";
            }, {
                readonly id: "object";
                readonly label: string;
                readonly hint: "这一层自己的轴；只选着一个部件 = 这个部件自己的轴";
                readonly icon: "orient-object";
            }, {
                readonly id: "world";
                readonly label: string;
                readonly hint: "世界的 X / Y / Z";
                readonly icon: "orient-world";
            }, {
                readonly id: "normal";
                readonly label: string;
                readonly hint: "选中的面的法向 = Z（边 / 点 = 连着的面的平均）";
                readonly icon: "orient-normal";
            }, {
                readonly id: "custom";
                readonly label: string;
                readonly hint: "改过的轴：只管这一次变换，落定就回到原来那一档";
                readonly icon: "orient-custom";
                readonly disabled: "按改轴（Ctrl + .）改过轴才有；点别的档 = 丢掉改过的";
            }];
            readonly def: "object";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pivot: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "object";
                readonly label: string;
                readonly hint: string;
                readonly icon: "pivot-object";
            }, {
                readonly id: "center";
                readonly label: string;
                readonly hint: "选中的东西的包围盒的中心（包围盒照朝向的轴量）；只选着一个部件 = 这个部件的原点";
                readonly icon: "pivot-center";
            }, {
                readonly id: "bottom";
                readonly label: string;
                readonly hint: "包围盒最低那一面的中心：缩放时底不动、往地上摆时拿底去对";
                readonly icon: "pivot-bottom";
            }, {
                readonly id: "custom";
                readonly label: string;
                readonly hint: "改过的变换中心：只管这一次变换，落定就回到原来那一档";
                readonly icon: "pivot-custom";
                readonly disabled: "按改轴（Ctrl + .）改过中心才有；点别的档 = 丢掉改过的";
            }];
            readonly def: "center";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickVerts: {
            readonly stored: "points";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-vertex";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickEdges: {
            readonly stored: "edges";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-edge";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickFaces: {
            readonly stored: "faces";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-face";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly proportional: {
            readonly stored: "enabled";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
        };
        readonly proportionalSize: {
            readonly stored: "size";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 0.001;
            readonly max: 10000;
            readonly step: 0.001;
            readonly quantity: {
                readonly q: "length";
            };
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalFalloff: {
            readonly stored: "falloff";
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "smooth";
                readonly label: string;
            }, {
                readonly id: "sphere";
                readonly label: string;
            }, {
                readonly id: "root";
                readonly label: string;
            }, {
                readonly id: "inverse_square";
                readonly label: string;
            }, {
                readonly id: "sharp";
                readonly label: string;
            }, {
                readonly id: "linear";
                readonly label: string;
            }, {
                readonly id: "constant";
                readonly label: string;
            }, {
                readonly id: "random";
                readonly label: string;
            }];
            readonly def: "smooth";
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        /** 不透明度（2026-12-12，user：「O应该也吃透明度」；12-12 第 17 刀前置的讨论「软选择还是半径和不透明度，低的时候就是可以微调」）：
         *  软选择带动的点照衰减算出的系数再乘它（1 = 照衰减走，0.5 = 只走一半）；选中的点不受它管。常驻在推子组，0.01..1 跨两个十倍 = 对数刻度，低的时候档细。 */
        readonly proportionalOpacity: {
            readonly stored: "opacity";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 0.01;
            readonly max: 1;
            readonly step: 0.001;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalConnected: {
            readonly stored: "connected";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalProjected: {
            readonly stored: "projected";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
    };
    readonly tweak: {
        readonly preserveUv: {
            readonly stored: "correct_face_attributes";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "preserve_uv";
            readonly when: {
                readonly layerHasImage: readonly [true];
            };
            readonly pinned: "bar";
        };
    };
    /** 挤出（自由建模，id = extrude）优先拾面（工具类型的 pickPriority，2026-12-11：点、边、面都拾得到，小面的中间归面；比例见 feel.ts PICK_SHARES），读拾取范围；推拉两种（user 2026-10-25「pull可以选择加边（就是不自愈），然后看一下对应的快捷键是什么」）只管硬表面的推拉：
     *  接着长（默认，顺着推拉方向的侧面直接拉长）/ 加边（原来那圈边留着、侧面分两段）；按住 Ctrl = 临时加边（SketchUp Push/Pull + Ctrl 同款键位）。 */
    readonly extrude: {
        readonly newStartingFace: {
            readonly stored: "new_starting_face";
            readonly share: "extrude_hard_surface";
            readonly kind: "bool";
            readonly label: "加边（原来那圈边留着）";
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["geometry"];
            };
        };
        readonly extrudeMode: {
            readonly stored: "mode";
            readonly share: "extrude_freeform";
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "region";
                readonly label: string;
                readonly hint: "选的当一整块挤出去，沿平均法向拖（Blender E）";
            }, {
                readonly id: "normals";
                readonly label: string;
                readonly hint: "一整块挤出去，每个点沿自己的法向走（Blender Extrude Faces Along Normals）";
            }, {
                readonly id: "individual";
                readonly label: string;
                readonly hint: "每张面单独挤出去（Blender Extrude Individual Faces）";
            }, {
                readonly id: "manifold";
                readonly label: string;
                readonly hint: "和挤出方向垂直的侧面并进旁边的面（Blender Extrude Manifold）";
            }];
            readonly def: "region";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
        };
        readonly extrudeEven: {
            readonly stored: "even";
            readonly share: "extrude_freeform";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly shownWhen: {
                readonly key: "extrudeMode";
                readonly in: readonly ["normals"];
            };
        };
        readonly lock: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-master";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGeometry: {
            readonly stored: "to_geometry";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "snap-to-geometry";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGrid: {
            readonly stored: "to_grid";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-to-grid";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapLength: {
            readonly stored: "length";
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "session";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
        };
        readonly pickVerts: {
            readonly stored: "points";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-vertex";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickEdges: {
            readonly stored: "edges";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-edge";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickFaces: {
            readonly stored: "faces";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-face";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
    };
    /** 膨胀 / 收缩（自由建模，id = shrink；Blender Shrink / Fatten，2026-12-08）：等厚 = Blender 的 Offset Even（默认关）。吸附只有总开关、吸到几何、取整（没有锁轴：每个点沿自己的法向）。 */
    readonly shrink: {
        readonly lock: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-master";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGeometry: {
            readonly stored: "to_geometry";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "snap-to-geometry";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGrid: {
            readonly stored: "to_grid";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-to-grid";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapLength: {
            readonly stored: "length";
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "session";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
        };
        readonly even: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickVerts: {
            readonly stored: "points";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-vertex";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickEdges: {
            readonly stored: "edges";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-edge";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickFaces: {
            readonly stored: "faces";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-face";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
    };
    /** 自由建模的删除（user 10-30「自由建模里面shift是溶解」+「2同意」再点钮切做法）：删除 / 溶解（不开洞）；按住 Shift = 这里选的反面。硬表面的橡皮不用它。 */
    readonly circle: {
        readonly segments: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 24;
            readonly min: 3;
            readonly max: 96;
            readonly step: 1;
            readonly scope: "session";
        };
    };
    /** 圆规 / 球规（DT50，2026-10-26）：画参考圆还是参考球。 */
    readonly compass: {
        readonly shape: {
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "circle";
                readonly label: string;
                readonly hint: "参考圆：画在圆心所在的平面上";
            }, {
                readonly id: "sphere";
                readonly label: string;
                readonly hint: "参考球：离球心固定距离的点都吸得到（关卡里「绳子够得到哪」）";
            }];
            readonly def: "circle";
            readonly scope: "session";
        };
    };
    /** 弧的四种（SU 对照；user 2026-10-24「几种arc模式也看一下」）：两点弧 / 圆心弧 / 三点弧 / 扇形。 */
    readonly arc: {
        readonly mode: {
            readonly kind: "enum";
            readonly label: "画法";
            readonly values: readonly [{
                readonly id: "two";
                readonly label: "两点弧";
                readonly hint: "起点 → 终点 → 拉凸度";
            }, {
                readonly id: "center";
                readonly label: "圆心弧";
                readonly hint: "圆心 → 起点 → 转角度";
            }, {
                readonly id: "three";
                readonly label: "三点弧";
                readonly hint: "起点 → 弧上一点 → 终点";
            }, {
                readonly id: "pie";
                readonly label: "扇形";
                readonly hint: "圆心 → 起点 → 转角度，两条半径闭合成面";
            }];
            readonly def: "two";
            readonly scope: "session";
        };
        readonly segments: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 12;
            readonly min: 2;
            readonly max: 96;
            readonly step: 1;
            readonly scope: "session";
        };
    };
    /** 轴工具两种（user 2026-10-25「轴工具能不能不设置方向，就设置点，有两种模式？」「默认是只设置点」）：只设原点 = 点一下、朝向不变；原点 + 方向 = 原来的三下。 */
    /** 原点工具（2026-12-11）：拖把手挪原点、转轴；吸附那一组和变换共用（share）。 */
    readonly origin: {
        readonly lock: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-master";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGeometry: {
            readonly stored: "to_geometry";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "snap-to-geometry";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGrid: {
            readonly stored: "to_grid";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-to-grid";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapLength: {
            readonly stored: "length";
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "session";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
        };
    };
    readonly axes: {
        readonly mode: {
            readonly kind: "enum";
            readonly label: "设什么";
            readonly values: readonly [{
                readonly id: "point";
                readonly label: "只设原点";
            }, {
                readonly id: "full";
                readonly label: "原点 + 方向";
            }];
            readonly def: "point";
            readonly scope: "session";
        };
    };
    /** 变换（2026-10-26，user「transform的时候ctrl应该是复制吧」「transform能不能马后炮可以切换 pivot…是工具自己记住的选项。而且每个工具单独记」）：
     *  复制 = 同移动；变换中心 = 包围盒中心 / 顶点平均（Blender 的 Median Point）/ 最后选的物体原点（Blender 的 Active Element）；
     *  默认「自动」= 只选一个组 / 组件就绕它的轴原点、别的情况包围盒中心（user 2026-10-26「选的是组件的时候应该默认是pivot…选loose geom的时候默认是bb，或者多组件的时候默认是bb」）。 */
    readonly transform: {
        readonly drag: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "box";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-rectangle";
            }, {
                readonly id: "lasso";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-freehand";
            }, {
                readonly id: "circle";
                readonly label: string;
                readonly hint: string;
                readonly icon: "select-pen";
            }];
            readonly def: "box";
            readonly scope: "session";
            readonly share: "select_drag";
            readonly pinned: "bar";
        };
        readonly preserveUv: {
            readonly stored: "correct_face_attributes";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "preserve_uv";
            readonly when: {
                readonly layerHasImage: readonly [true];
            };
            readonly pinned: "bar";
        };
        readonly copy: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["geometry", "verify", "object"];
            };
        };
        readonly lock: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-master";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGeometry: {
            readonly stored: "to_geometry";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "snap-to-geometry";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapToGrid: {
            readonly stored: "to_grid";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly icon: "snap-to-grid";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
            readonly box: "snap";
        };
        readonly snapLength: {
            readonly stored: "length";
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "session";
            readonly share: "snap";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
        };
        readonly orient: {
            readonly stored: "orientation";
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "axes";
                readonly label: string;
                readonly hint: "坐标架工具定的那一套轴";
                readonly icon: "orient-axes";
                readonly disabled: "坐标架工具还没做";
            }, {
                readonly id: "object";
                readonly label: string;
                readonly hint: "这一层自己的轴；只选着一个部件 = 这个部件自己的轴";
                readonly icon: "orient-object";
            }, {
                readonly id: "world";
                readonly label: string;
                readonly hint: "世界的 X / Y / Z";
                readonly icon: "orient-world";
            }, {
                readonly id: "normal";
                readonly label: string;
                readonly hint: "选中的面的法向 = Z（边 / 点 = 连着的面的平均）";
                readonly icon: "orient-normal";
            }, {
                readonly id: "custom";
                readonly label: string;
                readonly hint: "改过的轴：只管这一次变换，落定就回到原来那一档";
                readonly icon: "orient-custom";
                readonly disabled: "按改轴（Ctrl + .）改过轴才有；点别的档 = 丢掉改过的";
            }];
            readonly def: "object";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pivot: {
            readonly kind: "enum";
            readonly label: string;
            readonly control: {
                readonly name: "icon_select";
            };
            readonly values: readonly [{
                readonly id: "object";
                readonly label: string;
                readonly hint: string;
                readonly icon: "pivot-object";
            }, {
                readonly id: "center";
                readonly label: string;
                readonly hint: "选中的东西的包围盒的中心（包围盒照朝向的轴量）；只选着一个部件 = 这个部件的原点";
                readonly icon: "pivot-center";
            }, {
                readonly id: "bottom";
                readonly label: string;
                readonly hint: "包围盒最低那一面的中心：缩放时底不动、往地上摆时拿底去对";
                readonly icon: "pivot-bottom";
            }, {
                readonly id: "custom";
                readonly label: string;
                readonly hint: "改过的变换中心：只管这一次变换，落定就回到原来那一档";
                readonly icon: "pivot-custom";
                readonly disabled: "按改轴（Ctrl + .）改过中心才有；点别的档 = 丢掉改过的";
            }];
            readonly def: "center";
            readonly scope: "session";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickVerts: {
            readonly stored: "points";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-vertex";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickEdges: {
            readonly stored: "edges";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-edge";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly pickFaces: {
            readonly stored: "faces";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "session";
            readonly icon: "select-face";
            readonly share: "pick";
            readonly when: {
                readonly mode: readonly ["freeform"];
            };
            readonly section: string;
            readonly pinned: "bar";
        };
        readonly proportional: {
            readonly stored: "enabled";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
        };
        readonly proportionalSize: {
            readonly stored: "size";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 0.001;
            readonly max: 10000;
            readonly step: 0.001;
            readonly quantity: {
                readonly q: "length";
            };
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalFalloff: {
            readonly stored: "falloff";
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "smooth";
                readonly label: string;
            }, {
                readonly id: "sphere";
                readonly label: string;
            }, {
                readonly id: "root";
                readonly label: string;
            }, {
                readonly id: "inverse_square";
                readonly label: string;
            }, {
                readonly id: "sharp";
                readonly label: string;
            }, {
                readonly id: "linear";
                readonly label: string;
            }, {
                readonly id: "constant";
                readonly label: string;
            }, {
                readonly id: "random";
                readonly label: string;
            }];
            readonly def: "smooth";
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        /** 不透明度（2026-12-12，user：「O应该也吃透明度」；12-12 第 17 刀前置的讨论「软选择还是半径和不透明度，低的时候就是可以微调」）：
         *  软选择带动的点照衰减算出的系数再乘它（1 = 照衰减走，0.5 = 只走一半）；选中的点不受它管。常驻在推子组，0.01..1 跨两个十倍 = 对数刻度，低的时候档细。 */
        readonly proportionalOpacity: {
            readonly stored: "opacity";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 0.01;
            readonly max: 1;
            readonly step: 0.001;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalConnected: {
            readonly stored: "connected";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
        readonly proportionalProjected: {
            readonly stored: "projected";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "session";
            readonly share: "proportional";
            readonly section: string;
            readonly shownWhen: {
                readonly key: "proportional";
                readonly in: readonly ["true"];
            };
        };
    };
    /** 焊边橡皮（user 2026-10-24「有一个最大角度护栏」）：接点两边的转角 ≤ 这个角才焊成一条长弧 / 折线；共轴（0°）直接真合并；更尖的不碰。 */
    readonly weld_erase: {
        /** 反向（user 10-26「软边橡皮快捷键和马前炮可以变成相反操作（就是标记硬边），焊边也一样」）：拆开 = 刮过的曲线炸回一段段；按住 Shift = 这里选的反面。 */
        readonly action: {
            readonly kind: "enum";
            readonly label: "动作";
            readonly values: readonly [{
                readonly id: "weld";
                readonly label: string;
            }, {
                readonly id: "split";
                readonly label: "拆开";
                readonly hint: "刮过的曲线拆回一段段（按住 Shift 临时反过来）";
            }];
            readonly def: "weld";
            readonly scope: "session";
        };
        readonly maxDeg: {
            readonly stored: "max_deg";
            readonly kind: "number";
            readonly label: "最大角度";
            readonly def: 45;
            readonly min: 1;
            readonly max: 90;
            readonly step: 1;
            readonly unit: "°";
            readonly scope: "session";
        };
    };
    /** 软边橡皮（「第三个橡皮……原理一样。共面就删边，不共面就改软边」）：两膜二面角 ≤ 这个角才软化（+ 平滑）；共面直接删边并面；更尖的不碰。默认 45°（2026-10-30：20° 挡掉 12 段圆柱）。 */
    readonly soft_erase: {
        /** 硬化 = 刮过的边标成棱（Blender 的 mark sharp）。按住 Shift 不看这一格 = 清掉标记、回到默认（user 12-14）。 */
        readonly action: {
            readonly kind: "enum";
            readonly label: "动作";
            readonly values: readonly [{
                readonly id: "soften";
                readonly label: "软化";
            }, {
                readonly id: "harden";
                readonly label: "硬化";
                readonly hint: "刮过的边标成棱（按住 Shift = 清掉标记，回到默认）";
            }];
            readonly def: "soften";
            readonly scope: "session";
            readonly pinned: "bar";
        };
        readonly maxDeg: {
            readonly stored: "max_deg";
            readonly kind: "number";
            readonly label: "最大角度";
            readonly def: 45;
            readonly min: 1;
            readonly max: 90;
            readonly step: 1;
            readonly unit: "°";
            readonly scope: "session";
            readonly pinned: "bar";
        };
    };
    /** 软编辑笔刷（鼓起 / 抹平 / 压平，2026-10-29 Opus 5.5）：一下刷多少；半径和软选择共用。 */
    readonly brush: {
        readonly strength: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 0.5;
            readonly min: 0.05;
            readonly max: 1;
            readonly step: 0.05;
            readonly scope: "session";
        };
    };
    readonly paint_pen: {
        readonly brush: {
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "doc";
            readonly pinned: "bar";
        };
        readonly color: {
            readonly kind: "color";
            readonly label: string;
            readonly def: "#202020";
            readonly scope: "doc";
            readonly pinned: "quick";
        };
        readonly size: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 6;
            readonly min: 1;
            readonly max: 800;
            readonly step: 1;
            readonly unit: string;
            readonly scope: "doc";
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "brush";
                readonly in: string[];
            };
        };
        readonly pixelSize: {
            readonly stored: "pixel_size";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 1;
            readonly max: 64;
            readonly step: 1;
            readonly unit: "texel";
            readonly scope: "doc";
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "brush";
                readonly in: string[];
            };
        };
        readonly opacity: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 0.01;
            readonly max: 1;
            readonly step: 0.01;
            readonly scope: "doc";
            readonly pinned: "fader";
        };
        readonly hardness: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 0.75;
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.05;
            readonly scope: "doc";
            readonly shownWhen: {
                readonly key: "brush";
                readonly in: string[];
            };
        };
    };
    readonly paint_eraser: {
        readonly brush: {
            readonly kind: "enum";
            readonly label: string;
            readonly values: {
                id: string;
                label: string;
            }[];
            readonly def: string;
            readonly scope: "doc";
            readonly pinned: "bar";
        };
        readonly size: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 30;
            readonly min: 1;
            readonly max: 800;
            readonly step: 1;
            readonly unit: string;
            readonly scope: "doc";
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "brush";
                readonly in: string[];
            };
        };
        readonly pixelSize: {
            readonly stored: "pixel_size";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 1;
            readonly max: 64;
            readonly step: 1;
            readonly unit: "texel";
            readonly scope: "doc";
            readonly pinned: "fader";
            readonly shownWhen: {
                readonly key: "brush";
                readonly in: string[];
            };
        };
        readonly opacity: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 0.01;
            readonly max: 1;
            readonly step: 0.01;
            readonly scope: "doc";
            readonly pinned: "fader";
        };
        readonly hardness: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 0.5;
            readonly min: 0;
            readonly max: 1;
            readonly step: 0.05;
            readonly scope: "doc";
            readonly shownWhen: {
                readonly key: "brush";
                readonly in: string[];
            };
        };
    };
    /** 油漆桶（绘制工单第 65 刀，2026-12-15 Claude Opus 5.5）：点一下，从点中的 texel 往外填颜色连着的一片，跨 UV 接缝（2026-12-17 第 72、73 刀；之前按面填，选项「范围」退役）。停在、容隙上条 = 「为什么这里没涂到」那一类（user 12-02 的披露规则）。
     *  颜色 = 画笔那一格（share 指着 paint_pen 那一组：存一份，两把工具、取色面板、吸管改的是同一个颜色）。 */
    readonly paint_bucket: {
        readonly color: {
            readonly kind: "color";
            readonly label: string;
            readonly def: "#202020";
            readonly scope: "doc";
            readonly share: "paint_pen";
            readonly pinned: "quick";
        };
        readonly erase: {
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "doc";
            readonly pinned: "quick";
        };
        readonly stopAtSharp: {
            readonly stored: "stop_at_sharp";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "doc";
            readonly pinned: "bar";
        };
        readonly stopAtUvSeam: {
            readonly stored: "stop_at_uv_seam";
            readonly kind: "bool";
            readonly label: string;
            readonly def: true;
            readonly scope: "doc";
            readonly pinned: "bar";
        };
        readonly closeGaps: {
            readonly stored: "close_gaps";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "doc";
            readonly pinned: "bar";
        };
        readonly gapWidth: {
            readonly stored: "gap_width";
            readonly kind: "number";
            readonly label: string;
            readonly def: 4;
            readonly min: 1;
            readonly max: 32;
            readonly step: 1;
            readonly unit: "texel";
            readonly scope: "doc";
            readonly pinned: "bar";
            readonly shownWhen: {
                readonly key: "closeGaps";
                readonly in: readonly ["true"];
            };
        };
        readonly autoExpand: {
            readonly stored: "auto_expand";
            readonly kind: "bool";
            readonly label: string;
            readonly def: false;
            readonly scope: "doc";
            readonly pinned: "bar";
        };
        readonly expandWidth: {
            readonly stored: "expand_width";
            readonly kind: "number";
            readonly label: string;
            readonly def: 1;
            readonly min: 1;
            readonly max: 32;
            readonly step: 1;
            readonly unit: "texel";
            readonly scope: "doc";
            readonly pinned: "bar";
            readonly shownWhen: {
                readonly key: "autoExpand";
                readonly in: readonly ["true"];
            };
        };
        readonly tolerance: {
            readonly kind: "number";
            readonly label: string;
            readonly def: 20;
            readonly min: 0;
            readonly max: 100;
            readonly step: 1;
            readonly scope: "doc";
        };
    };
    /** 表面指派（user 2026-10-24 要的持久化 = 跟机器；scope device）：三档 = 单击 / 双击 / 三击。 */
    readonly surface: {
        readonly tier: {
            readonly kind: "enum";
            readonly label: string;
            readonly values: readonly [{
                readonly id: "smooth";
                readonly label: string;
                readonly hint: "沿软边连通的面 = 一张逻辑面（单击）";
            }, {
                readonly id: "sharp";
                readonly label: "到锐角为止";
                readonly hint: "沿软边或夹角 ≤ 阈值的边连通的面（双击）";
            }, {
                readonly id: "connected";
                readonly label: string;
                readonly hint: "沿任何边连通的面（三击）";
            }];
            readonly def: "smooth";
            readonly scope: "device";
        };
        readonly sharpDeg: {
            readonly stored: "sharp_deg";
            readonly kind: "number";
            readonly label: string;
            readonly def: 20;
            readonly min: 1;
            readonly max: 90;
            readonly step: 1;
            readonly unit: "°";
            readonly scope: "device";
        };
    };
};
export type CatsUpToolConfig = ToolConfig<typeof TOOL_OPTIONS>;
export type OptionValue = string | number | boolean;
/** 这把工具的这个选项存在哪个配置组：共用的 = share 的名字，不然 = 工具自己。表里没有 = null。 */
export declare function optionGroup(tool: string, key: string): string | null;
/** 这把工具的这个选项在它那个配置组里的键名（存进文件的名字）：声明里写了 stored = 那一个，不然 = 表里的键。表里没有 = null。 */
export declare function optionKey(tool: string, key: string): string | null;
/** 配置组 → 键（存进文件的名字）→ 声明：每把工具一组（不含共用的选项），每个 share 一组（从各工具的表里收；同名的取第一次见到的，各工具写成一样由测试守）。工具名和 share 名不许重。 */
export declare const OPTION_GROUPS: Readonly<Record<string, Readonly<Record<string, OptionDef>>>>;
/** 配置组里的一个选项：表里的键 → 存进文件的键名。界面和工具交回来的是（配置组、表里的键），读写配置之前过一遍这里。配置组里没有这个键 = 原样交回。 */
export declare const storedKey: (group: string, key: string) => string;
/** 这把工具那一行，照 get 读每个选项（get = 读配置组里的一个键）；表里没有这把工具 = {}。工具拿到的就是这一行，不知道哪个值住哪个组。 */
export declare function toolRow(tool: string, get: (group: string, key: string) => OptionValue): Record<string, OptionValue>;
/** 这把工具标着 wheel 的那一格（滚轮改它；2026-12-02）：没有 = null。 */
export declare function wheelOption(tool: string): {
    readonly key: string;
    readonly def: NumberOption;
} | null;
/** 全是默认值的一行（没有配置的时候用：测试、没递配置的底座）。 */
export declare const defaultRow: (tool: string) => Record<string, OptionValue>;
/** 一格在这一刻露不露：同组另一个选项的值（shownWhen）、上下文（when）都满足才露。 */
export declare function shownIn(def: OptionDef, row: Readonly<Record<string, OptionValue>>, ctx: OptionContext): boolean;
/** 这一刻露的几格（表里声明的顺序）：shownWhen、when 不满足的不露。摆在哪（pinned）由拿到的人分。 */
export declare function optionEntries(tool: string, row: Readonly<Record<string, OptionValue>>, ctx: OptionContext): OptionEntry[];
/** 声明里 pinned 写错的地方（守卫 test/tool-config.test.ts）：推子只许数值的选项。类型上已经拦着，这里拦绕过类型拼出来的表。 */
export declare function pinnedProblems(table: Readonly<Record<string, Readonly<Record<string, {
    readonly kind: string;
    readonly pinned?: string;
}>>>>): string[];
export {};
