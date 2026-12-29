// src/controller/tool-options.ts —— 工具配置的规范：每个工具一张声明式选项表（大刀第四十刀，统筹 11-26 定：老的那张整张原样搬进 src/controller）。
// 2026-12-02 文件名从 tool-config.ts 改成 tool-options.ts（Claude Opus 5.5；user 12-02「两个同名的可以分开，起个人能看懂的名字」）：这里是每把工具的工具选项的声明；
//   名字 tool-config 留给工具仪表盘（toolConfig，user 12-02 定）在界面那一侧的零件 src/user-space/ui-adapter/tool-config.ts。老程序的 src/editor/tool-config.ts 不动。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。从老的 src/editor/tool-config.ts（created 2026-10-21 by Claude Fable 5.1，规范 = ai-docs/20261021-tool-config-spec.md）原样拷来：
//   选项的类型和 ToolConfig 这个类一字不改；老文件一个字不动、老程序照旧用它，老程序清掉时删老的那一份。
// 表 2026-11-28 搬全了（上岸表第 15 件，Claude Opus 5.5）：老表每一行都在这里，不再引老东西；怎么搬的写在 TOOL_OPTIONS 开头。
// 值住工作台的配置（UX 表第 35 件，2026-12-02 Claude Opus 5.5；原来是工作台的 tool_options 一整格）：每把工具一个配置组、每个 share 一个配置组（OPTION_GROUPS），
//   工具读的那一行照 toolRow 从各组拼出来；配置组的登记在 src/user-space/workbench/config-groups.ts。
//   ToolConfig 这个类自己存值，新的线里不用它（值只有工作台一个家）；类原样留着，coerce 搬成了 coerceOption，类照旧调它，行为不变。
// 删除的「默认溶解」（老表的 erase.action）以后也是这张表里的一项，删除工具进表时跟着搬。
//
// 老文件头的规矩（原样）：
// 一句话：**每个工具一张声明式选项表**（类型 / 取值 / 默认 / scope / 修饰键），其余一切——校验、修饰键临时覆盖、订阅、
// 持久化路由、底部选项条 UI——都从表长出来；消费方只会 `config.get(tool, key)`，UI 只会 `config.entries(tool)`。
//
// 规矩（第一天立）：
//   ① 新选项 = 表里加一行，不许在工具代码里私藏 `let mode = ...`；表就是 SSoT。
//   ② 每行必答「换台机器该跟吗？换个文档该跟吗？」→ scope = session（只活这一次）/ device（跟机器）/ doc（跟文档）。
//      本版全部 session（没经 user 同意不开新持久化；device 路由已留接缝，改一个词 + main 递 kv 即生效；doc 归数据契约，未接）。
//   ③ 修饰键 = **按住时的临时覆盖**（SU 同款：Ctrl 按着 = 另一种模式，松开回来），不改存的值；要锁定走选项条。
//   ④ 值永远合法：enum 不在表里 → 忽略；number 夹到 [min, max] 并按 step 量化；bool 强转。
//   ⑤ 模块零 DOM、零 editor import：node 直测（test/tool-config.test.ts）。
import { uiText } from "./ui-language.ts";
import type { QuantityTag } from "./units.ts";
import { log10 } from "../utilities/exact-math/index.ts";
import { unitSystemRow } from "./unit-systems.ts";
import { readCurve, readRamp } from "./curve-ramp-values.ts";
import { fmtStep } from "./units.ts";
import { ERASER_PRESETS, PEN_PRESETS, pixelIds, presetChoices, smoothIds } from "./brush-presets.ts";

export type OptionScope = "session" | "device" | "doc";
export interface Modifiers { ctrl?: boolean; shift?: boolean; }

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
export type OptionWhen = { readonly [K in keyof OptionContext]?: readonly OptionContext[K][] };
/** 一个选项常驻在哪（绘制工单第 19 刀，2026-12-12；原来的 onBar、elsewhere 并进来）：
 *  quick = 快捷按键面板（左上）；fader = 推子组（左栏右边的竖推子，只许数值的选项）；bar = 工具仪表盘的条上。
 *  不写 = 只在「…」里。「…」里永远全有（不在条上的都在，快捷按键面板、推子组上的也在）。马后炮的参数也用 bar：标了 = 折叠时也露（一个都没标 = 露第一个）。 */
export type OptionPinned = "quick" | "fader" | "bar";

/** 各种选项共有的露不露、摆在哪的规矩（2026-10-30 从 number / bool 各自那条收到一处）。P = 这一种选项能常驻在哪（推子只给数值的）。 */
interface OptionShown<P extends OptionPinned = "quick" | "bar"> {
  /** 只在同一组里另一个选项取这几个值时才露（拉出的「锁比例」只给平的形状；手柄的「朝向」只在手柄开着时；bool 按 "true" / "false" 比）。 */
  readonly shownWhen?: { readonly key: string; readonly in: readonly string[] };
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
  readonly share?: string;   // 写一把工具的名字也行 = 用那把工具自己的那一格（paint_bucket 的颜色 = paint_pen 的）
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
export const selectionShape = (sel: { readonly face: readonly number[]; readonly edge: readonly number[]; readonly point: readonly number[] } | null): SelectionShape =>
  !sel ? "empty" : sel.face.length ? "face" : sel.edge.length ? "edge" : sel.point.length ? "point" : "empty";
export interface EnumOption extends OptionShown {
  readonly kind: "enum";
  readonly label: string;
  /** icon = 这一档的图标（声明点名 control: icon_select 时画在钮面和弹出的格子上）。 */
  readonly values: readonly { readonly id: string; readonly label: string; readonly hint?: string; readonly icon?: string;
    /** 下拉里的小标题：同一个 group 的几档挨着放、前面一行标题（2026-12-10，视图设置的像素、屏幕）。 */ readonly group?: string;
    /** 在哪一级一级的分类下面，从第一级起的一串名字（2026-12-16，UI 预制件工单第 7 刀）；不写 = 不在分类里。只有 category_list 照它排：第一级 = 一页，再往下 = 能展开的分类。 */ readonly category?: readonly string[];
    /** 这一档还没做：界面上灰着、选不了，写的是为什么（user 2026-12-03「先露着，灰色，提醒我们这个没做」）；值不合法（coerceOption 不收）。 */ readonly disabled?: string }[];
  readonly def: string;
  readonly scope: OptionScope;
  /** 点名用哪一块预制块（UI 预制件工单第 1 刀，2026-12-16）。不写 = 下拉；icon_select = 只露图标的下拉（每一档都要有图标，名字进提示；2026-12-02 UX 表第 43 件）；
   *  category_list = 一直铺着的分类列表（几档各写 category），点一项就生效，给要连着试的几选一用。 */
  readonly control?: { readonly name: "select" | "icon_select" | "category_list" };
  /** 按住修饰键时临时成为哪个值（ctrl / shift / ctrlShift）。 */
  readonly modifiers?: { readonly ctrl?: string; readonly shift?: string; readonly ctrlShift?: string };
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
  readonly control?: { readonly name: "stepper" } | { readonly name: "slider"; readonly colors?: readonly string[] };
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
export interface OptionKv { get(key: string): string | null; set(key: string, v: string | null): void; }

/** 一个工具当前的全部选项（给 UI 生成用）。 */
export interface OptionEntry { readonly key: string; readonly def: OptionDef; readonly value: string | number | boolean; }

export class ToolConfig<T extends OptionTable> {
  private readonly values = new Map<string, string | number | boolean>();
  private readonly subs = new Set<(tool: string, key: string) => void>();
  readonly table: T;
  private readonly kv: OptionKv | undefined;
  private readonly kvPrefix: string;
  /** node strip-types 不认参数属性，故显式赋值。 */
  constructor(table: T, kv?: OptionKv, kvPrefix = "catsup.tool.") {
    this.table = table; this.kv = kv; this.kvPrefix = kvPrefix;
    for (const [tool, opts] of Object.entries(table)) for (const [key, def] of Object.entries(opts as Record<string, OptionDef>)) {
      let v: string | number | boolean = def.def;
      if (def.scope === "device" && kv) { const raw = kv.get(this.kvKey(tool, key)); if (raw !== null) { const parsed = this.coerce(def, def.kind === "number" ? Number(raw) : def.kind === "bool" ? raw === "1" : raw); if (parsed !== undefined) v = parsed; } }
      this.values.set(this.k(tool, key), v);
    }
  }
  private k(tool: string, key: string): string { return `${tool}.${key}`; }
  private kvKey(tool: string, key: string): string { return `${this.kvPrefix}${tool}.${key}`; }

  /** 当前值（合法性由 set 保证）。 */
  get<K extends keyof T & string, O extends keyof T[K] & string>(tool: K, key: O): ValueOf<T[K][O]> {
    return this.values.get(this.k(tool, key)) as ValueOf<T[K][O]>;
  }
  /** 写值：非法值被拒（返回 false，不改）；合法则存 + 按 scope 落盘 + 通知订阅者。 */
  set<K extends keyof T & string, O extends keyof T[K] & string>(tool: K, key: O, value: ValueOf<T[K][O]> | string | number | boolean): boolean {
    const def = this.table[tool]?.[key] as OptionDef | undefined;
    if (!def) return false;
    const v = this.coerce(def, value);
    if (v === undefined) return false;
    if (this.values.get(this.k(tool, key)) === v) return true;
    this.values.set(this.k(tool, key), v);
    if (def.scope === "device" && this.kv) this.kv.set(this.kvKey(tool, key), typeof v === "boolean" ? (v ? "1" : "0") : String(v));
    for (const fn of this.subs) fn(tool, key);
    return true;
  }
  /** 回默认（一个工具的全部选项）。 */
  reset(tool: keyof T & string): void {
    for (const [key, def] of Object.entries(this.table[tool] ?? {})) this.set(tool, key as keyof T[typeof tool] & string, def.def);
  }
  /** 按住修饰键时的有效值（只对带 modifiers 的 enum 有意义；其余原样）。 */
  effective<K extends keyof T & string, O extends keyof T[K] & string>(tool: K, key: O, mods: Modifiers): ValueOf<T[K][O]> {
    const def = this.table[tool]?.[key] as OptionDef | undefined;
    const base = this.get(tool, key);
    if (!def || def.kind !== "enum" || !def.modifiers) return base;
    const m = def.modifiers;
    const pick = mods.ctrl && mods.shift ? m.ctrlShift : mods.ctrl ? m.ctrl : mods.shift ? m.shift : undefined;
    // 只有两档的：按住修饰键 = 换到另一档（选项切到了那一档，按住就换回来；user 10-30「shift ctrl是模式切换覆盖，就是可以换回来？」）；三档以上 = 按住哪个就是哪一档
    if (pick !== undefined && pick === base && def.values.length === 2) return def.values.find((x) => x.id !== base)!.id as ValueOf<T[K][O]>;
    return (pick !== undefined && def.values.some((x) => x.id === pick) ? pick : base) as ValueOf<T[K][O]>;
  }
  /** 一个工具的选项条目（声明顺序），没有选项 → []。 */
  entries(tool: string): OptionEntry[] {
    const opts = this.table[tool];
    if (!opts) return [];
    return Object.entries(opts)
      .filter(([, def]) => !(def.shownWhen && !def.shownWhen.in.includes(String(this.values.get(this.k(tool, def.shownWhen.key))))))
      .map(([key, def]) => ({ key, def, value: this.values.get(this.k(tool, key))! }));
  }
  /** 某个 enum 值的标签（UI / hint 用）。 */
  labelOf(tool: string, key: string, value: string): string {
    const def = this.table[tool]?.[key];
    if (!def || def.kind !== "enum") return String(value);
    return def.values.find((v) => v.id === value)?.label ?? String(value);
  }
  subscribe(fn: (tool: string, key: string) => void): () => void { this.subs.add(fn); return () => { this.subs.delete(fn); }; }

  private coerce(def: OptionDef, value: unknown): string | number | boolean | undefined { return coerceOption(def, value); }
}

/** 颜色的值的写法："#rrggbb"。 */
const COLOR_VALUE_RE = /^#[0-9a-fA-F]{6}$/;
/** 一个选项的值合不合法、合法的样子（老的 ToolConfig.coerce 原样搬出来）：enum 不在表里 → undefined；number 夹到 [min, max] 并按 step 量化；bool 认 true / false / "1" / "0"。 */
export function coerceOption(def: OptionDef, value: unknown): string | number | boolean | undefined {
    switch (def.kind) {
      case "enum": return typeof value === "string" && def.values.some((v) => v.id === value && !("disabled" in v && v.disabled)) ? value : undefined;
      case "number": {
        const n = typeof value === "number" ? value : Number(value);
        if (!Number.isFinite(n)) return undefined;
        const clamped = Math.min(def.max, Math.max(def.min, n));
        const dp = Math.max(0, -Math.floor(log10(def.step) + 1e-9)) + 2;   // 浮点尾巴按步长的小数位数截掉（0.05 × 15 = 0.7500000000000001 → 0.75；工具条上原样显示过）
        const q = Number((def.min + Math.round((clamped - def.min) / def.step) * def.step).toFixed(dp));   // 以 min 为格点原点量化
        return Math.min(def.max, Math.max(def.min, q));                                  // 量化可能跳出 max，再夹一次
      }
      case "bool": return typeof value === "boolean" ? value : value === "1" || value === "true" ? true : value === "0" || value === "false" ? false : undefined;
      case "color": return typeof value === "string" && COLOR_VALUE_RE.test(value) ? value.toLowerCase() : undefined;   // 只收写全的 "#rrggbb"（三位的、色名由取色面板先解析成这个样子）
      case "curve": return readCurve(value) ? (value as string) : undefined;
      case "ramp": return readRamp(value) ? (value as string) : undefined;
    }
}

// ---------------- CatsUp 的表（SSoT）----------------
/** 插入那格：有面、什么都没选（按在面上拖 = 插入）露插入的开关；没面有边 / 只有点露倒角的。 */
const INSET_SEL: readonly SelectionShape[] = ["face", "empty"];
const BEVEL_SEL: readonly SelectionShape[] = ["edge", "point", "face", "empty"];   // 倒角自己一行之后（2026-12-03）：选着面 = 倒面的边、没选 = 按在边 / 点上拖，选项都露

/** 拾取范围（自由建模；user 10-28 晚「移动之类的的chip还是加一个拾取范围吧。点线面，要不三个toggle，放在马前炮可以吗？」）：
 *  点 / 边 / 面各一个开关，关掉的那一级点不中、框不到，下一级顶上（Blender 的 1 / 2 / 3 选择模式，这里是三个独立开关）。全关 = 当全开。
 *  按「点 > 边 > 面」抓东西的工具共用这一组（share）：选择 / 移动 / 旋转 / 缩放 / 挤出。 */
const PICK = {
  pickVerts: { stored: "points", kind: "bool", label: uiText("点", "Vertex"), def: true, scope: "session", icon: "select-vertex", share: "pick", when: { mode: ["freeform"] }, section: uiText("拾取范围", "Pick filter"), pinned: "bar" },
  pickEdges: { stored: "edges", kind: "bool", label: uiText("边", "Edge"), def: true, scope: "session", icon: "select-edge", share: "pick", when: { mode: ["freeform"] }, section: uiText("拾取范围", "Pick filter"), pinned: "bar" },
  pickFaces: { stored: "faces", kind: "bool", label: uiText("面", "Face"), def: true, scope: "session", icon: "select-face", share: "pick", when: { mode: ["freeform"] }, section: uiText("拾取范围", "Pick filter"), pinned: "bar" },
} as const satisfies Readonly<Record<string, OptionDef>>;
/** 锁轴的八档（图标库 axis-lock-*）：**只用来披露**——手势里按了 X / Y / Z、拖了哪个把手，工具仪表盘上只读地亮出这一格（交互内核 toolConfig 拼）。
 *  不是哪把工具的选项、不进配置（2026-12-03 晚 user「gizmos模式的左栏复制不应该带，因为有gizmos」：复制那一行拿掉了；定轴移动、定轴旋转做的时候再有能点的锁轴，UX 表第 48 件）。 */
export const AXIS_LOCK_DISCLOSURE = { kind: "enum", label: uiText("锁轴", "Axis lock"), control: { name: "icon_select" }, values: [
  { id: "none", label: uiText("不锁", "Free"), icon: "axis-lock-none" },
  { id: "x", label: "X", icon: "axis-lock-x" }, { id: "y", label: "Y", icon: "axis-lock-y" }, { id: "z", label: "Z", icon: "axis-lock-z" },
  { id: "xy", label: "XY 面", icon: "axis-lock-xy" }, { id: "yz", label: "YZ 面", icon: "axis-lock-yz" }, { id: "zx", label: "ZX 面", icon: "axis-lock-zx" },
  { id: "n", label: uiText("法向", "Normal"), icon: "axis-lock-n" },
], def: "none", scope: "session", section: uiText("对齐", "Align"), pinned: "bar" } as const satisfies OptionDef;
/** 对齐那一节：吸附（配置组 snap，带吸附的工具共用；UX 表第 86 件，2026-12-03）。
 *  · lock = 总开关（磁铁；user 12-03「好主意」）。手势里按住 Ctrl、点钮 = 把总开关反过来，只管这一下（底座的 once.snap）。新文件关着。
 *  · snapToGeometry、snapToGrid = 总开关开着时吸哪几种（可以都勾）。吸到几何 = 点 > 线 > 面；取整 = 移动的距离取吸附长度的整数倍、旋转 15°、缩放 0.1
 *    （格点和步进是一个东西：硬表面的「格点 + 整数长度同一开关」，user 12-03「也许步进和格点是一个东西」）。两样都开 = 吸到具体的点、边优先，没吸到才取整（user「对」）。
 *    出厂勾吸到几何：总开关关着时按 Ctrl 开的就是它。
 *  · snapLength = 吸附长度（米），档 = 单位制的那一排（controller/unit-systems.ts）；全文档一份、不跟工具走（user 12-03「可以」）。新程序还没接单位制，先用公制那一排，
 *    接单位制时这一格跟着换（上岸表里记）。
 *  三个开关连着写 = 仪表盘上连成一排（user 12-03「这三个我建议合租一个盒子」）。 */
const ALIGN = {
  lock: { kind: "bool", label: uiText("吸附", "Snap"), def: false, scope: "session", icon: "snap-master", share: "snap", when: { mode: ["freeform"] }, section: uiText("对齐", "Align"), pinned: "bar", box: "snap" },
  snapToGeometry: { stored: "to_geometry", kind: "bool", label: uiText("吸到几何", "Snap to geometry"), def: true, scope: "session", icon: "snap-to-geometry", share: "snap", when: { mode: ["freeform"] }, section: uiText("对齐", "Align"), pinned: "bar", box: "snap" },
  snapToGrid: { stored: "to_grid", kind: "bool", label: uiText("取整", "Round"), def: false, scope: "session", icon: "snap-to-grid", share: "snap", when: { mode: ["freeform"] }, section: uiText("对齐", "Align"), pinned: "bar", box: "snap" },
  snapLength: { stored: "length", kind: "enum", label: uiText("吸附长度", "Snap step"), values: unitSystemRow("metric").snaps.map((m) => ({ id: String(m), label: fmtStep(m, "metric") })), def: String(unitSystemRow("metric").defaultSnap), scope: "session", share: "snap", when: { mode: ["freeform"] }, section: uiText("对齐", "Align") },   // 下拉（user 12-03「吸附长度应该是下拉，参考一下旧的代码的单位页」：档的写法 = 单位页的 fmtStep）；不进磁铁的盒子，在「…」里
} as const satisfies Readonly<Record<string, OptionDef>>;
/** 把手那一节：朝向、变换中心（UX 表第 85 件，2026-12-03）。**每把带把手的工具各记各的**（不写 share；user 12-03「我倾向于各记各的,blender反而需要切换」：缩放要底面中间的同时旋转要中间）。
 *  把手、X / Y / Z 键、变换工具绕的那一点读的是同一份（自由建模 = src/freeform/tools/handle-gizmo.ts 的 freeformGizmo）。
 *  朝向四档（user 12-03「axes，世界，物体，法向」）：坐标架那一档等坐标架工具，先灰着。变换中心三档（user 12-03「物体（参考blender），中间，底面中间」）：中间 = 包围盒的中心；包围盒照朝向的轴量。 */
const FRAME = {
  orient: { stored: "orientation", kind: "enum", label: uiText("朝向", "Orientation"), control: { name: "icon_select" }, values: [
    { id: "axes", label: uiText("坐标架", "Axes"), hint: "坐标架工具定的那一套轴", icon: "orient-axes", disabled: "坐标架工具还没做" },
    { id: "object", label: uiText("物体", "Object"), hint: "这一层自己的轴；只选着一个部件 = 这个部件自己的轴", icon: "orient-object" },
    { id: "world", label: uiText("世界", "World"), hint: "世界的 X / Y / Z", icon: "orient-world" },
    { id: "normal", label: uiText("法向", "Normal"), hint: "选中的面的法向 = Z（边 / 点 = 连着的面的平均）", icon: "orient-normal" },
    { id: "custom", label: uiText("自定义", "Custom"), hint: "改过的轴：只管这一次变换，落定就回到原来那一档", icon: "orient-custom", disabled: "按改轴（Ctrl + .）改过轴才有；点别的档 = 丢掉改过的" },
  ], def: "object", scope: "session", when: { mode: ["freeform"] }, section: uiText("把手", "Pivot"), pinned: "bar" },
  pivot: { kind: "enum", label: uiText("变换中心", "Transform center"), control: { name: "icon_select" }, values: [
    { id: "object", label: uiText("物体", "Object"), hint: uiText("这一层的原点", "Local origin"), icon: "pivot-object" },
    { id: "center", label: uiText("中间", "Center"), hint: "选中的东西的包围盒的中心（包围盒照朝向的轴量）；只选着一个部件 = 这个部件的原点", icon: "pivot-center" },
    { id: "bottom", label: uiText("底面中间", "Bottom center"), hint: "包围盒最低那一面的中心：缩放时底不动、往地上摆时拿底去对", icon: "pivot-bottom" },
    { id: "custom", label: uiText("自定义", "Custom"), hint: "改过的变换中心：只管这一次变换，落定就回到原来那一档", icon: "pivot-custom", disabled: "按改轴（Ctrl + .）改过中心才有；点别的档 = 丢掉改过的" },
  ], def: "center", scope: "session", when: { mode: ["freeform"] }, section: uiText("把手", "Pivot"), pinned: "bar" },
} as const satisfies Readonly<Record<string, OptionDef>>;
/** 改轴钮（UX 表第 76 件，2026-12-03；user「编辑轴需要一个单独好按的按钮」「先放仪表盘试一下吧」）：工具仪表盘条上单独一格，挨着朝向、变换中心。
 *  不是配置：值 = 底座这一刻是不是等着改轴；改它 = 交互内核转给底座（配置组写保留的 AXIS_EDIT_GROUP，同马后炮）。 */
export const AXIS_EDIT_TOGGLE = { kind: "bool", label: uiText("改轴", "Edit axes"), def: false, scope: "session", icon: "axis-edit", section: uiText("把手", "Pivot"), pinned: "bar" } as const satisfies OptionDef;
/** 一行选项里的拾取范围（PICK 那三个开关）：这把工具没有这三个开关 = null（不限）；全关 = 当全开 = null。 */
export function pickKindsOf(row: Readonly<Record<string, OptionValue>>): { points: boolean; edges: boolean; faces: boolean } | null {
  if (!("pickVerts" in row)) return null;
  const k = { points: row.pickVerts === true, edges: row.pickEdges === true, faces: row.pickFaces === true };
  return k.points || k.edges || k.faces ? k : null;
}
/** 空处拖 = 框 / 套索（选择工具和自由建模的操作工具没选区时空处拖共用，share）。 */
/** 保持 UV（绘制工单第 25 刀，2026-12-13 Claude Opus 5.5；命令里的 correct_face_attributes = Blender 的 Correct Face Attributes，Maya / 3ds Max 叫 Preserve UVs；中文名 tentative，user 12-13：「校正面属性 翻译很差」）：
 *  开着 = 挪点时画留在模型表面原来的地方、点在画上滑过去；关着 = 画跟着面拉伸。挪、移动、旋转、缩放、变换共用一格；常驻在条上，只在这一层有画时露（user 12-12「赞」）。 */
const PRESERVE_UV = { stored: "correct_face_attributes", kind: "bool", label: uiText("保持 UV", "Keep UV"), def: false, scope: "session", share: "preserve_uv", when: { layerHasImage: [true] }, pinned: "bar" } as const satisfies OptionDef;
const SELECT_DRAG = { kind: "enum", label: uiText("空处拖", "Drag on empty space"), control: { name: "icon_select" }, values: [{ id: "box", label: uiText("框", "Box"), hint: uiText("拉一个矩形，整个框进来的才算", "Select items entirely inside a rectangle"), icon: "select-rectangle" }, { id: "lasso", label: uiText("套索", "Lasso"), hint: uiText("画一圈，整个圈进来的才算", "Select items entirely inside a lasso"), icon: "select-freehand" }, { id: "circle", label: uiText("刷选", "Brush select"), hint: uiText("按住刷过去，刷到的都算", "Drag over items to select them"), icon: "select-pen" }], def: "box", scope: "session", share: "select_drag", pinned: "bar" } as const satisfies OptionDef;   // 常驻在工具仪表盘的条上（2026-12-11 user「选择的框模式也算右下角的常驻吧」；12-02 曾收进「…」：「框 vs 套索这个我觉得可以折叠」）；刷选 = Blender 的 Select Circle（2026-12-11，user「和blender的名字对齐」；图标借选区笔 select-pen）

/** 软选择那几格（Blender 的 use_proportional_edit / proportional_size / proportional_edit_falloff / use_proportional_connected / use_proportional_projected；不透明度是三维加的）。 */
const PROPORTIONAL = {
  proportional: { stored: "enabled", kind: "bool", label: uiText("软选择", "Soft selection"), def: false, scope: "session", share: "proportional", section: uiText("软选择", "Soft selection") },
  proportionalSize: { stored: "size", kind: "number", label: uiText("软半径", "Radius"), def: 1, min: 0.001, max: 10000, step: 0.001, quantity: { q: "length" }, scope: "session", share: "proportional", section: uiText("软选择", "Soft selection"), pinned: "fader", shownWhen: { key: "proportional", in: ["true"] } },
  proportionalFalloff: { stored: "falloff", kind: "enum", label: uiText("衰减", "Falloff"), values: [
    { id: "smooth", label: uiText("平滑", "Smooth") }, { id: "sphere", label: uiText("球", "Sphere") }, { id: "root", label: uiText("根", "Root") }, { id: "inverse_square", label: uiText("反平方", "Inverse square") },
    { id: "sharp", label: uiText("尖", "Sharp") }, { id: "linear", label: uiText("线性", "Linear") }, { id: "constant", label: uiText("常数", "Constant") }, { id: "random", label: uiText("随机", "Random") },
  ], def: "smooth", scope: "session", share: "proportional", section: uiText("软选择", "Soft selection"), shownWhen: { key: "proportional", in: ["true"] } },
  /** 不透明度（2026-12-12，user：「O应该也吃透明度」；12-12 第 17 刀前置的讨论「软选择还是半径和不透明度，低的时候就是可以微调」）：
   *  软选择带动的点照衰减算出的系数再乘它（1 = 照衰减走，0.5 = 只走一半）；选中的点不受它管。常驻在推子组，0.01..1 跨两个十倍 = 对数刻度，低的时候档细。 */
  proportionalOpacity: { stored: "opacity", kind: "number", label: uiText("不透明度", "Opacity"), def: 1, min: 0.01, max: 1, step: 0.001, scope: "session", share: "proportional", section: uiText("软选择", "Soft selection"), pinned: "fader", shownWhen: { key: "proportional", in: ["true"] } },
  proportionalConnected: { stored: "connected", kind: "bool", label: uiText("只沿连着的", "Connected only"), def: false, scope: "session", share: "proportional", section: uiText("软选择", "Soft selection"), shownWhen: { key: "proportional", in: ["true"] } },
  proportionalProjected: { stored: "projected", kind: "bool", label: uiText("按视线投影", "Projected"), def: false, scope: "session", share: "proportional", section: uiText("软选择", "Soft selection"), shownWhen: { key: "proportional", in: ["true"] } },
} as const satisfies Readonly<Record<string, OptionDef>>;

export const TOOL_OPTIONS = {
  // 2026-11-28 Claude Opus 5.5（上岸表第 15 件「工具配置表搬全」；user 11-28「做彻底……不要怕老的东西断，老程序唯一的意义就是给你写的时候参考用的」）：
  //   老表（src/editor/tool-config.ts）的每一行都搬进来了，老表的 import（弧的画法、表面指派的范围、选择的出厂值、画画的笔）不再引：
  //   弧、表面指派的那两张小表照原样写在这里；选择的「替换 / 多选」出厂值不再开机猜设备，多一档「自动」= 照这一下的设备查立场表（controller/stance.ts BOOLEAN_DEFAULT）；
  //   画画的笔那几个出厂值照 src/paint/brush-records.ts 写成数（画画还没进新的线，不引它；数对不对由 test/tool-base.test.ts 对着笔的记录核，改笔的记录那里会红）。
  //   老表的「soft」那一行（屏幕像素的软半径）作废：软选择照 Blender 重做成下面的 PROPORTIONAL（米）。老表的「slide」「pick」两行（几把工具共用的）改成 share。
  //   这一版新页面上没有的工具（硬表面的、画画的）那几行照原样留着，工具进来时直接读；工具条只露页面上登记了的工具。
  /** 新建（自由建模；纪元账本 FM182，user 10-27「然后能不能加一个新建的tool，就是拖动然后新建，可以马前炮和马后炮，如果你想用马前炮的尺寸就点击」）：
   *  新建什么 + 点一下时的尺寸（= 马前炮；拖 = 拖多大就多大）。尺寸 = 边长（立方体 / 平面）或直径（圆柱 / 圆锥 / 球），存米、按显示单位显示。马后炮（对齐 / 尺寸 / 段数）照右键新建那一套。 */
  create: {
    // 线圈排前面、默认圆圈（2026-10-28 夜 user「新建其实更常用的是2d的edge loop」）
    kind: { kind: "enum", label: uiText("形状", "Shape"), values: [{ id: "circle_loop", label: "圆圈（只有边）" }, { id: "square_loop", label: "方框（只有边）" }, { id: "box", label: uiText("立方体", "Cube") }, { id: "cylinder", label: uiText("圆柱", "Cylinder") }, { id: "cone", label: uiText("圆锥", "Cone") }, { id: "sphere", label: uiText("球", "Sphere") }, { id: "plane", label: uiText("平面", "Plane") }], def: "circle_loop", scope: "session" },
    // 平的形状拖的时候锁不锁长宽比（user 10-28 夜「拉出方框能不能拖动选择aspect，所以就是有锁aspect的和可以算aspect的」）：关 = 拖到哪长宽就多少（圆圈 = 椭圆），开 = 正方 / 正圆；按住 Shift 临时反过来
    lockAspect: { stored: "lock_aspect", kind: "bool", label: uiText("锁比例", "Lock aspect"), def: false, scope: "session", shownWhen: { key: "kind", in: ["circle_loop", "square_loop", "plane"] } },
    size: { kind: "number", label: "点一下的尺寸", def: 1, min: 0.01, max: 10000, step: 0.01, quantity: { q: "length" }, scope: "session" },   // 量化以 min 为格点原点：min = step（0.001 / 0.1 会把 0.5 量成 0.501）
  },
  /** 插入（新页面「插入/倒角」那一格，id = inset；2026-11-28 Claude Opus 5.5，user「为新页面做，都接上」）：Blender 插入面板的几个开关，默认值同 Blender。宽度、抬高是拖出来 / 打出来的，落定后的小窗里改。 */
  //   2026-11-28（Claude Opus 5.5，user「让工具条跟着这一下要做的事换：选了面就露插入的开关，选了边或点就露倒角的选项」）：同一格里两件事，按选区的样子露——
  //   有面 / 什么都没选（按在面上拖 = 插入）= 插入那五个；没面有边 = 倒边那一套；只有点 = 倒点那一套（没有沿边滑、斜接：Blender 倒点用不上）。
  //   倒角那一套 = Blender 倒角调整面板的全套、默认值同 Blender；拖之前设好 = 这一下就照它倒，落定后的小窗从这里起头。宽度是拖出来 / 打出来的。
  inset: {
    lock: ALIGN.lock, snapToGrid: ALIGN.snapToGrid, snapLength: ALIGN.snapLength,   // 插入的吸附只有取整（宽度一档一档；UX 表第 86 件）
    individual: { kind: "bool", label: uiText("各自", "Individual"), def: false, scope: "session", when: { selection: INSET_SEL }, section: uiText("插入", "Inset") },   // 关 = 区域（选的面当一整块，只插外圈；Blender 的默认）
    even: { kind: "bool", label: uiText("等宽", "Even"), def: true, scope: "session", when: { selection: INSET_SEL }, section: uiText("插入", "Inset") },
    relative: { kind: "bool", label: uiText("按边长", "Relative"), def: false, scope: "session", when: { selection: INSET_SEL }, section: uiText("插入", "Inset") },
    boundary: { kind: "bool", label: uiText("破口也插", "Boundary"), def: true, scope: "session", shownWhen: { key: "individual", in: ["false"] }, when: { selection: INSET_SEL }, section: uiText("插入", "Inset") },
    edgeRail: { stored: "edge_rail", kind: "bool", label: uiText("沿边滑", "Edge slide"), def: false, scope: "session", shownWhen: { key: "individual", in: ["false"] }, when: { selection: INSET_SEL }, section: uiText("插入", "Inset") },
    outset: { kind: "bool", label: uiText("往外插", "Outset"), def: false, scope: "session", shownWhen: { key: "individual", in: ["false"] }, when: { selection: INSET_SEL }, section: uiText("插入", "Inset") },   // Blender 的 Outset（2026-11-29 补）
    selectOuter: { stored: "select_outer", kind: "bool", label: uiText("选外圈", "Select outer"), def: false, scope: "session", when: { selection: INSET_SEL }, section: uiText("插入", "Inset") },   // Blender 的 Select Outer：插完选新长的那一圈
  },
  /** 倒角（2026-12-03 和插入分家，Claude Opus 5.5；user 11-30「插入和倒角分家」、12-03「把左栏的倒角……按照模式工具的标准……做好」）：原来在插入那一行的 bevel* 那一套原样搬来
   *  （左栏的倒角、Ctrl+B / Ctrl+Shift+B 读的都是这一行）。只对边和点（选着面 = 倒它的边）。 */
  bevel: {
    bevelOffsetType: { stored: "offset_type", kind: "enum", label: uiText("量法", "Measure"), values: [{ id: "offset", label: uiText("偏移", "Offset") }, { id: "width", label: uiText("宽", "Width") }, { id: "depth", label: uiText("深", "Depth") }, { id: "percent", label: uiText("百分比", "Percent") }, { id: "absolute", label: uiText("沿边", "Along edge") }], def: "offset", scope: "session", when: { selection: BEVEL_SEL }, section: uiText("倒角", "Bevel") },
    bevelSegments: { stored: "segments", kind: "number", label: uiText("段数", "Segments"), def: 1, min: 1, max: 1000, step: 1, scope: "session", when: { selection: BEVEL_SEL }, section: uiText("倒角", "Bevel") },
    bevelProfile: { stored: "profile", kind: "number", label: uiText("形状", "Shape"), def: 0.5, min: 0, max: 1, step: 0.05, scope: "session", when: { selection: BEVEL_SEL }, section: uiText("倒角", "Bevel") },
    bevelClamp: { stored: "clamp", kind: "bool", label: uiText("夹住重叠", "Clamp overlap"), def: false, scope: "session", when: { selection: BEVEL_SEL }, section: uiText("倒角", "Bevel") },
    bevelLoopSlide: { stored: "loop_slide", kind: "bool", label: uiText("沿边滑", "Edge slide"), def: true, scope: "session", when: { selection: ["edge"] }, section: uiText("倒角", "Bevel") },
    bevelMiterOuter: { stored: "miter_outer", kind: "enum", label: uiText("外斜接", "Outer miter"), values: [{ id: "sharp", label: uiText("尖", "Sharp") }, { id: "patch", label: uiText("补块", "Patch") }, { id: "arc", label: uiText("圆弧", "Arc") }], def: "sharp", scope: "session", when: { selection: ["edge"] }, section: uiText("倒角", "Bevel") },
    bevelMiterInner: { stored: "miter_inner", kind: "enum", label: uiText("内斜接", "Inner miter"), values: [{ id: "sharp", label: uiText("尖", "Sharp") }, { id: "arc", label: uiText("圆弧", "Arc") }], def: "sharp", scope: "session", when: { selection: ["edge"] }, section: uiText("倒角", "Bevel") },
    bevelSpread: { stored: "spread", kind: "number", label: "内弧摊开", def: 0.1, min: 0, max: 10000, step: 0.01, quantity: { q: "length" }, scope: "session", shownWhen: { key: "bevelMiterInner", in: ["arc"] }, when: { selection: ["edge"] }, section: uiText("倒角", "Bevel") },
    bevelVmesh: { stored: "vmesh", kind: "enum", label: "角上", values: [{ id: "adj", label: uiText("网格填充", "Grid fill") }, { id: "cutoff", label: uiText("截断", "Cutoff") }], def: "adj", scope: "session", when: { selection: BEVEL_SEL }, section: uiText("倒角", "Bevel") },
    bevelMarkSeam: { stored: "mark_seam", kind: "bool", label: uiText("标接缝", "Mark seam"), def: false, scope: "session", when: { selection: BEVEL_SEL }, section: uiText("倒角", "Bevel") },
    bevelMarkSharp: { stored: "mark_sharp", kind: "bool", label: uiText("标硬边", "Mark sharp"), def: false, scope: "session", when: { selection: BEVEL_SEL }, section: uiText("倒角", "Bevel") },
  },
  /** 环切（2026-12-02 Claude Opus 5.5；user 12-02「环切的时候鼠标滚轮是不是应该可以调整段数」）：切几刀。切之前（悬停、Ctrl+R 借着）滚轮 / PageUp / PageDown 改，
   *  照 Blender 环切的第一步；切完小窗里还能改。范围同小窗。 */
  /** 复制（2026-12-02）：拾取范围那一组（和挤出一样共用）；2026-12-03 加对齐那一节（锁轴、吸附）。 */
  copy: { ...PICK, ...FRAME, ...ALIGN },
  /** 刀：落点吸到光标下的点和边是常驻的（user 2026-12-03 晚「刀必须吸到点和边」），没有「吸到几何」那一格；吸附开着、勾了取整 = 边上的刀点从近的那一头量、取吸附长度的整数倍（UX 表第 86 件）。 */
  knife: { lock: ALIGN.lock, snapToGrid: ALIGN.snapToGrid, snapLength: ALIGN.snapLength },
  loop_cut: {
    cuts: { kind: "number", label: uiText("几刀", "Cuts"), def: 1, min: 1, max: 64, step: 1, scope: "session", wheel: true },
  },
  /** 桥接（2026-12-16 Claude Opus 5.5；user「现在开始做工具吧」）：连上时在桥上切几刀、切出来怎么弯；缺省同 Blender。扭转、三圈以上怎么连只对那一次有意思，只在马后炮里。马后炮也照这几格的声明。 */
  bridge: {
    cuts: { kind: "number", label: uiText("切几刀", "Cuts"), def: 0, min: 0, max: 64, step: 1, scope: "session", pinned: "bar", wheel: true },
    interpolation: { kind: "enum", label: "中间怎么弯", values: [{ id: "linear", label: uiText("直线", "Straight") }, { id: "path", label: "沿路径" }, { id: "surface", label: "顺着两头的面" }], def: "path", scope: "session", section: "切了几刀之后" },
    smoothness: { kind: "number", label: "弯多少", def: 1, min: 0, max: 1000, step: 0.1, scope: "session", section: "切了几刀之后" },
    profile_factor: { kind: "number", label: "中间胀缩", def: 0, min: -1000, max: 1000, step: 0.1, scope: "session", section: "切了几刀之后" },
    profile_shape: { kind: "enum", label: "胀缩的形状", values: [{ id: "smooth", label: uiText("平滑", "Smooth") }, { id: "sphere", label: uiText("球", "Sphere") }, { id: "root", label: "平方根" }, { id: "inverse_square", label: uiText("反平方", "Inverse square") }, { id: "sharp", label: uiText("尖", "Sharp") }, { id: "linear", label: uiText("直线", "Straight") }], def: "smooth", scope: "session", section: "切了几刀之后" },
  },
  // 软选择（2026-11-28 Claude Opus 5.5，上岸表第 14 件剩下的；user 11-28「catsup: 加上选成环、扩选、软选择」）：Blender 的比例编辑那一组工具设置，
  //   移动 / 旋转 / 缩放共用一份（share）；默认值同 Blender（关、半径 1 m、平滑）。O = 开关、[ ] = 半径（键在 src/app/boot.ts）。算法在 src/freeform/ops/proportional.ts。
  /** 选择怎么合进已有选区。2026-10-28 收成两档（纪元账本 FM158；user「我觉得四个模式太麻烦了……就是两个模式，非shift模式是替换。shift模式是 拖动是加选，然后点击是xor」
   *  「12同意」）：替换 / 多选（= 按住 Shift：拖 = 加选、点 = 切换）；Ctrl 照旧减选；多选里点空处 = 清空；有笔 / 触屏的设备默认多选（平板多选高频、没有 Shift）。
   *  2026-11-28：「自动」= 照这一下的设备查立场表（鼠标替换、笔 / 手指多选），规矩在 controller/stance.ts，不在这里猜设备。 */
  select: {
    // 2026-12-02（UX 表第 43 件第四版，user「为什么自动不是替换？blender没有自动档，然后还需要减选。其实关键是键鼠的话没人会用，只有用笔的时候这些才有用。然后偶尔会有人用xor选」）：
    //   照 Blender 工具头的那一排改成四档，默认 = 替换；「自动」「多选」两档没了（配置里存着这两个值的，读进来不认、丢掉 = 回到替换）。键鼠照旧靠 Shift / Ctrl，规矩在立场表 controller/stance.ts。
    mode: { kind: "enum", label: uiText("选区", "Selection"), control: { name: "icon_select" }, values: [
      { id: "replace", label: uiText("替换", "Replace"), hint: uiText("新选的换掉原来的（键鼠：按住 Shift = 加上 / 去掉点中的、Ctrl = 减）", "Replace selection (Shift toggles, Ctrl subtracts)"), icon: "selection-replace" },
      { id: "add", label: uiText("加选", "Add"), hint: "点 / 框到的加进选区", icon: "selection-union" },
      { id: "subtract", label: uiText("减选", "Subtract"), hint: "点 / 框到的从选区里去掉", icon: "selection-difference" },
      { id: "xor", label: uiText("切换", "Toggle"), hint: "点 / 框到的里面，选着的去掉、没选的加上", icon: "selection-xor" },
    ], def: "replace", scope: "session", pinned: "bar" },   // 工具仪表盘条上常驻（只露图标的下拉）；点 / 线 / 面三个也常驻（user 12-02「点线面必须常驻」）
    /** 空处拖 = 框 / 套索（账本 UX5「套索要进 0.16」；2026-10-28 Claude Opus 5.5）：选择工具和自由建模的操作工具（没选区时空处拖）共用这一项（share）。布尔默认照 stance.ts BOOLEAN_DEFAULT（鼠标：框 = 替换、套索 = 加）。 */
    drag: SELECT_DRAG,
    ...PICK,
  },
  move: {
    ...PROPORTIONAL, ...PICK, ...FRAME, ...ALIGN, drag: SELECT_DRAG, preserveUv: PRESERVE_UV,
    /** 沿边滑（自由建模移动的一种模式；Blender G G；user 10-28 夜「5 做，快捷键同意，然后手势的话就是g的gizmos的一种模式」）：开着 = 移动时每个点只沿它连出去的边滑（不离开原来的面）。 */
    slide: { kind: "bool", label: uiText("沿边滑", "Edge slide"), def: false, scope: "session", when: { mode: ["freeform"] } },
    /** 移动的「复制」开关（DT14，user 2026-10-25「平板上想一下如何复制move，我觉得可以算到move的context menu里面可以开复制」）：开着 = 每次移动都是复制（锁住式，平板没有 Ctrl）；键盘 Ctrl / Alt 照旧临时复制。 */
    copy: { kind: "bool", label: uiText("复制", "Copy"), def: false, scope: "session", when: { mode: ["geometry", "verify", "object"] } },   // 自由建模的移动不认（复制 = Shift+D）
  },
  rotate: {
    ...PROPORTIONAL, ...PICK, ...FRAME, ...ALIGN, drag: SELECT_DRAG, preserveUv: PRESERVE_UV,
    /** 旋转的「复制」开关（同移动；按住 Ctrl 临时复制；user 2026-10-26「移动旋转也是ctrl复制开关吧」）。 */
    copy: { kind: "bool", label: uiText("复制", "Copy"), def: false, scope: "session", when: { mode: ["geometry", "verify", "object"] } },
  },
  scale: { ...PROPORTIONAL, ...PICK, ...FRAME, ...ALIGN, drag: SELECT_DRAG, preserveUv: PRESERVE_UV },
  tweak: { preserveUv: PRESERVE_UV },
  /** 挤出（自由建模，id = extrude）优先拾面（工具类型的 pickPriority，2026-12-11：点、边、面都拾得到，小面的中间归面；比例见 feel.ts PICK_SHARES），读拾取范围；推拉两种（user 2026-10-25「pull可以选择加边（就是不自愈），然后看一下对应的快捷键是什么」）只管硬表面的推拉：
   *  接着长（默认，顺着推拉方向的侧面直接拉长）/ 加边（原来那圈边留着、侧面分两段）；按住 Ctrl = 临时加边（SketchUp Push/Pull + Ctrl 同款键位）。 */
  extrude: {
    ...PICK, ...ALIGN,
    // 2026-12-11（用语规范 E33，user 12-11「没排进施工的几条也一起做下」）：原来是 enum mode（heal 接着长 / ring 加边，按住 Ctrl 临时加边），改成开关 new_starting_face（SketchUp 的 create new starting face；关 = 接着长）。
    //   新程序里现在没有人读这一格（硬表面的推拉还没接进来）；接的时候「按住 Ctrl 临时开」要重新做（这张表的 modifiers 只管 enum）。
    newStartingFace: { stored: "new_starting_face", share: "extrude_hard_surface", kind: "bool", label: "加边（原来那圈边留着）", def: false, scope: "session", when: { mode: ["geometry"] } },
    // 自由建模的挤出（2026-11-29 Claude Opus 5.5，user「E和I没做彻底……和blender对拍」）：Blender 的 E 和 Alt+E 菜单里挤面的四样；默认 = E。只有选了面时后三样才不一样。
    extrudeMode: { stored: "mode", share: "extrude_freeform", kind: "enum", label: uiText("挤法", "Method"), values: [
      { id: "region", label: uiText("挤出", "Extrude"), hint: "选的当一整块挤出去，沿平均法向拖（Blender E）" },
      { id: "normals", label: uiText("沿各自法向", "Along normals"), hint: "一整块挤出去，每个点沿自己的法向走（Blender Extrude Faces Along Normals）" },
      { id: "individual", label: uiText("各自的面", "Individual faces"), hint: "每张面单独挤出去（Blender Extrude Individual Faces）" },
      { id: "manifold", label: uiText("流形", "Manifold"), hint: "和挤出方向垂直的侧面并进旁边的面（Blender Extrude Manifold）" },
    ], def: "region", scope: "session", when: { mode: ["freeform"] } },
    extrudeEven: { stored: "even", share: "extrude_freeform", kind: "bool", label: uiText("等厚", "Even thickness"), def: false, scope: "session", when: { mode: ["freeform"] }, shownWhen: { key: "extrudeMode", in: ["normals"] } },   // Blender 收缩 / 膨胀的 Offset Even（默认关、Alt 切）
  },
  /** 膨胀 / 收缩（自由建模，id = shrink；Blender Shrink / Fatten，2026-12-08）：等厚 = Blender 的 Offset Even（默认关）。吸附只有总开关、吸到几何、取整（没有锁轴：每个点沿自己的法向）。 */
  shrink: {
    ...PICK, lock: ALIGN.lock, snapToGeometry: ALIGN.snapToGeometry, snapToGrid: ALIGN.snapToGrid, snapLength: ALIGN.snapLength,
    even: { kind: "bool", label: uiText("等厚", "Even thickness"), def: false, scope: "session", when: { mode: ["freeform"] }, section: uiText("膨胀", "Inflate"), pinned: "bar" },
  },
  /** 自由建模的删除（user 10-30「自由建模里面shift是溶解」+「2同意」再点钮切做法）：删除 / 溶解（不开洞）；按住 Shift = 这里选的反面。硬表面的橡皮不用它。 */
  // 下面这几行的工具这一版新页面上还没有（硬表面的、画画的）：照老表原样，工具进来时直接读。
  // 矩形的「起点」预设撤了（user 10-27「中心矩形能单独做一个工具吗而不是矩形的预设」）：中心矩形 = 独立工具 center_rectangle；Ctrl 临时换起点照旧。
  circle: {
    segments: { kind: "number", label: uiText("段数", "Segments"), def: 24, min: 3, max: 96, step: 1, scope: "session" },
  },
  /** 圆规 / 球规（DT50，2026-10-26）：画参考圆还是参考球。 */
  compass: {
    shape: { kind: "enum", label: uiText("画", "Draw"), values: [{ id: "circle", label: uiText("圆", "Circle"), hint: "参考圆：画在圆心所在的平面上" }, { id: "sphere", label: uiText("球", "Sphere"), hint: "参考球：离球心固定距离的点都吸得到（关卡里「绳子够得到哪」）" }], def: "circle", scope: "session" },
  },
  /** 弧的四种（SU 对照；user 2026-10-24「几种arc模式也看一下」）：两点弧 / 圆心弧 / 三点弧 / 扇形。 */
  arc: {
    mode: { kind: "enum", label: "画法", values: [
      { id: "two", label: "两点弧", hint: "起点 → 终点 → 拉凸度" },
      { id: "center", label: "圆心弧", hint: "圆心 → 起点 → 转角度" },
      { id: "three", label: "三点弧", hint: "起点 → 弧上一点 → 终点" },
      { id: "pie", label: "扇形", hint: "圆心 → 起点 → 转角度，两条半径闭合成面" },
    ], def: "two", scope: "session" },
    segments: { kind: "number", label: uiText("段数", "Segments"), def: 12, min: 2, max: 96, step: 1, scope: "session" },
  },
  /** 轴工具两种（user 2026-10-25「轴工具能不能不设置方向，就设置点，有两种模式？」「默认是只设置点」）：只设原点 = 点一下、朝向不变；原点 + 方向 = 原来的三下。 */
  /** 原点工具（2026-12-11）：拖把手挪原点、转轴；吸附那一组和变换共用（share）。 */
  origin: { ...ALIGN },
  axes: {
    mode: { kind: "enum", label: "设什么", values: [{ id: "point", label: "只设原点" }, { id: "full", label: "原点 + 方向" }], def: "point", scope: "session" },
  },
  /** 变换（2026-10-26，user「transform的时候ctrl应该是复制吧」「transform能不能马后炮可以切换 pivot…是工具自己记住的选项。而且每个工具单独记」）：
   *  复制 = 同移动；变换中心 = 包围盒中心 / 顶点平均（Blender 的 Median Point）/ 最后选的物体原点（Blender 的 Active Element）；
   *  默认「自动」= 只选一个组 / 组件就绕它的轴原点、别的情况包围盒中心（user 2026-10-26「选的是组件的时候应该默认是pivot…选loose geom的时候默认是bb，或者多组件的时候默认是bb」）。 */
  transform: {
    ...PROPORTIONAL, ...PICK, ...FRAME, ...ALIGN, drag: SELECT_DRAG, preserveUv: PRESERVE_UV,   // 自由建模的变换（2026-11-30）：拖手柄做的就是移动 / 旋转 / 缩放，软选择、拾取范围、空处拖和那三把共用（share）
    copy: { kind: "bool", label: uiText("复制", "Copy"), def: false, scope: "session", when: { mode: ["geometry", "verify", "object"] } },
  },
  /** 焊边橡皮（user 2026-10-24「有一个最大角度护栏」）：接点两边的转角 ≤ 这个角才焊成一条长弧 / 折线；共轴（0°）直接真合并；更尖的不碰。 */
  weld_erase: {
    /** 反向（user 10-26「软边橡皮快捷键和马前炮可以变成相反操作（就是标记硬边），焊边也一样」）：拆开 = 刮过的曲线炸回一段段；按住 Shift = 这里选的反面。 */
    action: { kind: "enum", label: "动作", values: [{ id: "weld", label: uiText("焊接", "Weld") }, { id: "split", label: "拆开", hint: "刮过的曲线拆回一段段（按住 Shift 临时反过来）" }], def: "weld", scope: "session" },
    maxDeg: { stored: "max_deg", kind: "number", label: "最大角度", def: 45, min: 1, max: 90, step: 1, unit: "°", scope: "session" },
  },
  /** 软边橡皮（「第三个橡皮……原理一样。共面就删边，不共面就改软边」）：两膜二面角 ≤ 这个角才软化（+ 平滑）；共面直接删边并面；更尖的不碰。默认 45°（2026-10-30：20° 挡掉 12 段圆柱）。 */
  soft_erase: {
    /** 硬化 = 刮过的边标成棱（Blender 的 mark sharp）。按住 Shift 不看这一格 = 清掉标记、回到默认（user 12-14）。 */
    action: { kind: "enum", label: "动作", values: [{ id: "soften", label: "软化" }, { id: "harden", label: "硬化", hint: "刮过的边标成棱（按住 Shift = 清掉标记，回到默认）" }], def: "soften", scope: "session", pinned: "bar" },
    maxDeg: { stored: "max_deg", kind: "number", label: "最大角度", def: 45, min: 1, max: 90, step: 1, unit: "°", scope: "session", pinned: "bar" },
  },
  /** 软编辑笔刷（鼓起 / 抹平 / 压平，2026-10-29 Opus 5.5）：一下刷多少；半径和软选择共用。 */
  brush: {
    strength: { kind: "number", label: uiText("力度", "Strength"), def: 0.5, min: 0.05, max: 1, step: 0.05, scope: "session" },
  },
  // 绘制模式的画笔、橡皮（绘制工单第 25 刀，2026-12-13 Claude Opus 5.5；摆法 user 12-13 定 = 讨论日记 talks/20261213-paint-knife25-layout.md）：
  //   换笔 = 右下条上常驻的下拉（几支笔 = src/controller/brush-presets.ts，照画画软件的出厂笔）；大小、不透明度在推子组；硬度在「…」；颜色在快捷按键面板（只有画笔有）。
  //   大小 = 屏幕像素；一格一格的那几支（像素笔、像素橡皮）的大小是 texel，单独一格（pixel_size），换笔时两格各露各的。doc = 跟文件走（user 11-11「笔的设置记在哪 学weebpaint」）。
  paint_pen: {
    brush: { kind: "enum", label: uiText("笔架", "Brushes"), values: presetChoices(PEN_PRESETS), def: PEN_PRESETS[0].id, scope: "doc", pinned: "bar" },
    color: { kind: "color", label: uiText("颜色", "Color"), def: "#202020", scope: "doc", pinned: "quick" },
    size: { kind: "number", label: uiText("大小", "Size"), def: 6, min: 1, max: 800, step: 1, unit: uiText("像素", "Pixels"), scope: "doc", pinned: "fader", shownWhen: { key: "brush", in: smoothIds(PEN_PRESETS) } },
    pixelSize: { stored: "pixel_size", kind: "number", label: uiText("大小", "Size"), def: 1, min: 1, max: 64, step: 1, unit: "texel", scope: "doc", pinned: "fader", shownWhen: { key: "brush", in: pixelIds(PEN_PRESETS) } },
    opacity: { kind: "number", label: uiText("不透明度", "Opacity"), def: 1, min: 0.01, max: 1, step: 0.01, scope: "doc", pinned: "fader" },
    hardness: { kind: "number", label: uiText("硬度", "Hardness"), def: 0.75, min: 0, max: 1, step: 0.05, scope: "doc", shownWhen: { key: "brush", in: smoothIds(PEN_PRESETS) } },
  },
  paint_eraser: {
    brush: { kind: "enum", label: uiText("笔架", "Brushes"), values: presetChoices(ERASER_PRESETS), def: ERASER_PRESETS[0].id, scope: "doc", pinned: "bar" },
    size: { kind: "number", label: uiText("大小", "Size"), def: 30, min: 1, max: 800, step: 1, unit: uiText("像素", "Pixels"), scope: "doc", pinned: "fader", shownWhen: { key: "brush", in: smoothIds(ERASER_PRESETS) } },
    pixelSize: { stored: "pixel_size", kind: "number", label: uiText("大小", "Size"), def: 1, min: 1, max: 64, step: 1, unit: "texel", scope: "doc", pinned: "fader", shownWhen: { key: "brush", in: pixelIds(ERASER_PRESETS) } },
    opacity: { kind: "number", label: uiText("不透明度", "Opacity"), def: 1, min: 0.01, max: 1, step: 0.01, scope: "doc", pinned: "fader" },
    hardness: { kind: "number", label: uiText("硬度", "Hardness"), def: 0.5, min: 0, max: 1, step: 0.05, scope: "doc", shownWhen: { key: "brush", in: smoothIds(ERASER_PRESETS) } },
  },
  /** 油漆桶（绘制工单第 65 刀，2026-12-15 Claude Opus 5.5）：点一下，从点中的 texel 往外填颜色连着的一片，跨 UV 接缝（2026-12-17 第 72、73 刀；之前按面填，选项「范围」退役）。停在、容隙上条 = 「为什么这里没涂到」那一类（user 12-02 的披露规则）。
   *  颜色 = 画笔那一格（share 指着 paint_pen 那一组：存一份，两把工具、取色面板、吸管改的是同一个颜色）。 */
  paint_bucket: {
    color: { kind: "color", label: uiText("颜色", "Color"), def: "#202020", scope: "doc", share: "paint_pen", pinned: "quick" },
    erase: { kind: "bool", label: uiText("清空", "Clear"), def: false, scope: "doc", pinned: "quick" },   // 橡皮式的桶（绘制返工工单第 26 刀，2026-12-17）
    // 停在哪：两格都勾着 = 碰到任何一种就停（user 12-15「宁漏杀不滥杀。所以取并集……默认并集」）
    stopAtSharp: { stored: "stop_at_sharp", kind: "bool", label: uiText("停在棱", "Stop at sharp edges"), def: true, scope: "doc", pinned: "bar" },
    stopAtUvSeam: { stored: "stop_at_uv_seam", kind: "bool", label: uiText("停在 UV 接缝", "Stop at UV seams"), def: true, scope: "doc", pinned: "bar" },
    closeGaps: { stored: "close_gaps", kind: "bool", label: uiText("容隙", "Close gaps"), def: false, scope: "doc", pinned: "bar" },   // 绘制工单第 72 刀；user 12-17：「容隙是可选项」
    gapWidth: { stored: "gap_width", kind: "number", label: uiText("缺口宽", "Gap width"), def: 4, min: 1, max: 32, step: 1, unit: "texel", scope: "doc", pinned: "bar", shownWhen: { key: "closeGaps", in: ["true"] } },
    // 自动扩张：名字、规矩、缺省（关、1）都照画画软件的魔棒（user 12-17：「加」）。开着会盖住同一层上不比它宽的线，所以缺省关
    autoExpand: { stored: "auto_expand", kind: "bool", label: uiText("自动扩张", "Auto expand"), def: false, scope: "doc", pinned: "bar" },
    expandWidth: { stored: "expand_width", kind: "number", label: uiText("扩张", "Expand"), def: 1, min: 1, max: 32, step: 1, unit: "texel", scope: "doc", pinned: "bar", shownWhen: { key: "autoExpand", in: ["true"] } },
    tolerance: { kind: "number", label: uiText("容差", "Tolerance"), def: 20, min: 0, max: 100, step: 1, scope: "doc" },   // 缺省和画画软件的魔棒一样
  },
  /** 表面指派（user 2026-10-24 要的持久化 = 跟机器；scope device）：三档 = 单击 / 双击 / 三击。 */
  surface: {
    tier: { kind: "enum", label: uiText("范围", "Scope"), values: [
      { id: "smooth", label: uiText("平滑组", "Smooth group"), hint: "沿软边连通的面 = 一张逻辑面（单击）" },
      { id: "sharp", label: "到锐角为止", hint: "沿软边或夹角 ≤ 阈值的边连通的面（双击）" },
      { id: "connected", label: uiText("连通体", "Linked"), hint: "沿任何边连通的面（三击）" },
    ], def: "smooth", scope: "device" },
    sharpDeg: { stored: "sharp_deg", kind: "number", label: uiText("锐角阈值", "Sharp angle"), def: 20, min: 1, max: 90, step: 1, unit: "°", scope: "device" },
  },
} as const satisfies Readonly<Record<string, Readonly<Record<string, OptionDef>>>>;

export type CatsUpToolConfig = ToolConfig<typeof TOOL_OPTIONS>;

// ---------------- 值住工作台的配置（UX 表第 35 件）：每把工具一个配置组，几把工具共用的（share）各是一个配置组 ----------------
// 2026-12-02 Claude Opus 5.5：原来这里是「tool_options 一整格」的几个纯函数（optionRow / withOption / isToolOptionValues），整格拆成配置组之后删了。
//   这张表照旧是选项的声明（种类、默认、范围）；配置组怎么排 = 下面两样，值住工作台的配置（src/user-space/workbench/config.ts）。
export type OptionValue = string | number | boolean;
type Table = Readonly<Record<string, Readonly<Record<string, OptionDef>>>>;
const rowDefs = (tool: string): Readonly<Record<string, OptionDef>> | undefined => (TOOL_OPTIONS as Table)[tool];

/** 这把工具的这个选项存在哪个配置组：共用的 = share 的名字，不然 = 工具自己。表里没有 = null。 */
export function optionGroup(tool: string, key: string): string | null {
  const def = rowDefs(tool)?.[key];
  return def ? (def.share ?? tool) : null;
}
/** 这把工具的这个选项在它那个配置组里的键名（存进文件的名字）：声明里写了 stored = 那一个，不然 = 表里的键。表里没有 = null。 */
export function optionKey(tool: string, key: string): string | null {
  const def = rowDefs(tool)?.[key];
  return def ? (def.stored ?? key) : null;
}
/** 配置组 → 键（存进文件的名字）→ 声明：每把工具一组（不含共用的选项），每个 share 一组（从各工具的表里收；同名的取第一次见到的，各工具写成一样由测试守）。工具名和 share 名不许重。 */
export const OPTION_GROUPS: Readonly<Record<string, Readonly<Record<string, OptionDef>>>> = (() => {
  const out: Record<string, Record<string, OptionDef>> = {};
  for (const [tool, opts] of Object.entries(TOOL_OPTIONS as Table)) {
    out[tool] = {};
    for (const [key, def] of Object.entries(opts)) if (!def.share) out[tool][def.stored ?? key] = def;
  }
  for (const opts of Object.values(TOOL_OPTIONS as Table)) for (const [key, def] of Object.entries(opts)) if (def.share) {
    // share 写的是一把工具的名字 = 用那把工具自己的那一格（那一格得在、自己不是共用的；2026-12-15 油漆桶的颜色 = 画笔的颜色）。别的同名 = 撞名
    if (def.share in (TOOL_OPTIONS as Table) && !(out[def.share]?.[def.stored ?? key])) throw new Error(`tool-config: share "${def.share}" names a tool that has no option ${def.stored ?? key} of its own`);
    (out[def.share] ??= {})[def.stored ?? key] ??= def;
  }
  return out;
})();
const STORED_KEYS: ReadonlyMap<string, string> = (() => {
  const m = new Map<string, string>();
  for (const [tool, opts] of Object.entries(TOOL_OPTIONS as Table)) for (const [key, def] of Object.entries(opts)) m.set(`${def.share ?? tool}\0${key}`, def.stored ?? key);
  return m;
})();
/** 配置组里的一个选项：表里的键 → 存进文件的键名。界面和工具交回来的是（配置组、表里的键），读写配置之前过一遍这里。配置组里没有这个键 = 原样交回。 */
export const storedKey = (group: string, key: string): string => STORED_KEYS.get(`${group}\0${key}`) ?? key;
/** 这把工具那一行，照 get 读每个选项（get = 读配置组里的一个键）；表里没有这把工具 = {}。工具拿到的就是这一行，不知道哪个值住哪个组。 */
export function toolRow(tool: string, get: (group: string, key: string) => OptionValue): Record<string, OptionValue> {
  const defs = rowDefs(tool), out: Record<string, OptionValue> = {};
  if (defs) for (const [key, def] of Object.entries(defs)) out[key] = get(def.share ?? tool, def.stored ?? key);
  return out;
}
/** 这把工具标着 wheel 的那一格（滚轮改它；2026-12-02）：没有 = null。 */
export function wheelOption(tool: string): { readonly key: string; readonly def: NumberOption } | null {
  const defs = rowDefs(tool);
  if (defs) for (const [key, def] of Object.entries(defs)) if (def.kind === "number" && def.wheel) return { key, def };
  return null;
}
/** 全是默认值的一行（没有配置的时候用：测试、没递配置的底座）。 */
export const defaultRow = (tool: string): Record<string, OptionValue> => toolRow(tool, (g, k) => OPTION_GROUPS[g]![k]!.def);
/** 一格在这一刻露不露：同组另一个选项的值（shownWhen）、上下文（when）都满足才露。 */
export function shownIn(def: OptionDef, row: Readonly<Record<string, OptionValue>>, ctx: OptionContext): boolean {
  if (def.shownWhen && !def.shownWhen.in.includes(String(row[def.shownWhen.key]))) return false;
  if (def.when) for (const k of Object.keys(def.when) as (keyof OptionContext)[]) if (!(def.when[k] as readonly unknown[]).includes(ctx[k])) return false;
  return true;
}
/** 这一刻露的几格（表里声明的顺序）：shownWhen、when 不满足的不露。摆在哪（pinned）由拿到的人分。 */
export function optionEntries(tool: string, row: Readonly<Record<string, OptionValue>>, ctx: OptionContext): OptionEntry[] {
  const defs = rowDefs(tool);
  if (!defs) return [];
  return Object.entries(defs).filter(([, def]) => shownIn(def, row, ctx)).map(([key, def]) => ({ key, def, value: row[key] }));
}
/** 声明里 pinned 写错的地方（守卫 test/tool-config.test.ts）：推子只许数值的选项。类型上已经拦着，这里拦绕过类型拼出来的表。 */
export function pinnedProblems(table: Readonly<Record<string, Readonly<Record<string, { readonly kind: string; readonly pinned?: string }>>>>): string[] {
  const out: string[] = [];
  for (const [tool, opts] of Object.entries(table)) for (const [key, def] of Object.entries(opts)) {
    if (def.pinned === "fader" && def.kind !== "number") out.push(`${tool}.${key}: pinned "fader" on a ${def.kind} option`);
    if (def.pinned !== undefined && def.pinned !== "quick" && def.pinned !== "fader" && def.pinned !== "bar") out.push(`${tool}.${key}: unknown pinned "${def.pinned}"`);
  }
  return out;
}
