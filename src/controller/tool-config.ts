// src/controller/tool-config.ts —— 工具配置的规范：每个工具一张声明式选项表（大刀第四十刀，统筹 11-26 定：老的那张整张原样搬进 src/controller）。
// created 2026-11-26 by Claude Opus 5.5（Catsup小弟）。从老的 src/editor/tool-config.ts（created 2026-10-21 by Claude Fable 5.1，规范 = ai-docs/20261021-tool-config-spec.md）原样拷来：
//   选项的类型和 ToolConfig 这个类一字不改；老文件一个字不动、老程序照旧用它，老程序清掉时删老的那一份。
// 表这一刀只搬了 create 一行（统筹 11-26：整张搬不干净就先只搬这一行）。没搬的行引着老东西：
//   弧的画法 → src/editor/arc-build.ts；画画的笔 / 橡皮 → src/paint/brush-records.ts；表面指派 → src/editor/surface-assign.ts；
//   选择那一行的默认值在加载时问 matchMedia 猜设备；整张表的类型约束引老 editor.ts 的 Tool。哪把工具进了新的线，它那一行跟着搬。
// 值住工作台（小刀「改工具选项的那一条界面」，edited 2026-11-26 by Claude Opus 5.5）：工作台的 tool_options 键（src/workbench/keys.ts）= 工具 → 选项 → 值，
//   底座的 ToolCtx.config.options 和底下那一条界面都只经文件末尾那几个纯函数读写它（optionRow / withOption / optionEntries / isToolOptionValues）。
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
import type { QuantityTag } from "./units.ts";
import { log10 } from "../../lib/exact-math/index.ts";

export type OptionScope = "session" | "device" | "doc";
export interface Modifiers { ctrl?: boolean; shift?: boolean; }

/** 各种选项共有的两条露不露规矩（2026-10-30 从 number / bool 各自那条收到一处）。 */
interface OptionShown {
  /** 只在这几个工作台露（软边橡皮的「最大角度」只管硬表面：网格体的边是拓扑，标平滑不看角度；移动的「复制」自由建模的移动不认）。 */
  readonly modes?: readonly string[];
  /** 只在同一组里另一个选项取这几个值时才露（拉出的「锁比例」只给平的形状；手柄的「朝向」只在手柄开着时；bool 按 "true" / "false" 比）。 */
  readonly shownWhen?: { readonly key: string; readonly in: readonly string[] };
  /** 这个选项有自己的控件、不进工具条（画画的大小 / 浓度 = 左栏 dial 那两根竖滑条，1-7）。值、存法照旧在这张表里。 */
  readonly elsewhere?: boolean;
  /** 只在选区是这几种样子时露（user 11-28「让工具条跟着这一下要做的事换：选了面就露插入的开关，选了边或点就露倒角的选项」；Claude Opus 5.5）。
   *  选区的样子 = 现在这一层里选中的最高那种图元：有面 = face；没面有边 = edge；只有点 = point；什么都没选 = empty（selectionShape 算）。不写 = 不看选区。 */
  readonly forSelection?: readonly SelectionShape[];
  /** 几把工具共用一个值（2026-11-28 Claude Opus 5.5；Blender 的工具设置那一类：软选择是移动 / 旋转 / 缩放共用的，以后的变换中心、吸附同理）：
   *  值不存在这把工具那一行，存在名字叫 share 的那一行（工作台 tool_options 里和工具并列的一行）；读写只经下面那几个纯函数，工具和工具条不用知道。
   *  同一个 share 里同名的选项在每把工具的表里要写成一样（守卫 test/tool-config.test.ts）。 */
  readonly share?: string;
}
/** 选区的样子（工具条按它挑露哪几格）。 */
export type SelectionShape = "face" | "edge" | "point" | "empty";
/** 现在这一层的选区是哪一种样子：有面 = face，没面有边 = edge，只有点 = point，都没有 = empty。 */
export const selectionShape = (sel: { readonly face: readonly number[]; readonly edge: readonly number[]; readonly point: readonly number[] } | null): SelectionShape =>
  !sel ? "empty" : sel.face.length ? "face" : sel.edge.length ? "edge" : sel.point.length ? "point" : "empty";
export interface EnumOption extends OptionShown {
  readonly kind: "enum";
  readonly label: string;
  readonly values: readonly { readonly id: string; readonly label: string; readonly hint?: string }[];
  readonly def: string;
  readonly scope: OptionScope;
  /** 按住修饰键时临时成为哪个值（ctrl / shift / ctrlShift）。 */
  readonly modifiers?: { readonly ctrl?: string; readonly shift?: string; readonly ctrlShift?: string };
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
      .filter(([, def]) => !def.elsewhere && !(def.shownWhen && !def.shownWhen.in.includes(String(this.values.get(this.k(tool, def.shownWhen.key))))))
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

/** 一个选项的值合不合法、合法的样子（老的 ToolConfig.coerce 原样搬出来）：enum 不在表里 → undefined；number 夹到 [min, max] 并按 step 量化；bool 认 true / false / "1" / "0"。 */
export function coerceOption(def: OptionDef, value: unknown): string | number | boolean | undefined {
    switch (def.kind) {
      case "enum": return typeof value === "string" && def.values.some((v) => v.id === value) ? value : undefined;
      case "number": {
        const n = typeof value === "number" ? value : Number(value);
        if (!Number.isFinite(n)) return undefined;
        const clamped = Math.min(def.max, Math.max(def.min, n));
        const dp = Math.max(0, -Math.floor(log10(def.step) + 1e-9)) + 2;   // 浮点尾巴按步长的小数位数截掉（0.05 × 15 = 0.7500000000000001 → 0.75；工具条上原样显示过）
        const q = Number((def.min + Math.round((clamped - def.min) / def.step) * def.step).toFixed(dp));   // 以 min 为格点原点量化
        return Math.min(def.max, Math.max(def.min, q));                                  // 量化可能跳出 max，再夹一次
      }
      case "bool": return typeof value === "boolean" ? value : value === "1" || value === "true" ? true : value === "0" || value === "false" ? false : undefined;
    }
}

// ---------------- CatsUp 的表（SSoT）----------------
/** 插入那格：有面、什么都没选（按在面上拖 = 插入）露插入的开关；没面有边 / 只有点露倒角的。 */
const INSET_SEL: readonly SelectionShape[] = ["face", "empty"];
const BEVEL_SEL: readonly SelectionShape[] = ["edge", "point"];

/** 软选择那几格（Blender 的 use_proportional_edit / proportional_size / proportional_edit_falloff / use_proportional_connected / use_proportional_projected）。 */
const PROPORTIONAL = {
  proportional: { kind: "bool", label: "软选择", def: false, scope: "session", share: "proportional" },
  proportionalSize: { kind: "number", label: "软半径", def: 1, min: 0.001, max: 10000, step: 0.001, quantity: { q: "length" }, scope: "session", share: "proportional", shownWhen: { key: "proportional", in: ["true"] } },
  proportionalFalloff: { kind: "enum", label: "衰减", values: [
    { id: "smooth", label: "平滑" }, { id: "sphere", label: "球" }, { id: "root", label: "根" }, { id: "inverseSquare", label: "反平方" },
    { id: "sharp", label: "尖" }, { id: "linear", label: "线性" }, { id: "constant", label: "常数" }, { id: "random", label: "随机" },
  ], def: "smooth", scope: "session", share: "proportional", shownWhen: { key: "proportional", in: ["true"] } },
  proportionalConnected: { kind: "bool", label: "只沿连着的", def: false, scope: "session", share: "proportional", shownWhen: { key: "proportional", in: ["true"] } },
  proportionalProjected: { kind: "bool", label: "按视线投影", def: false, scope: "session", share: "proportional", shownWhen: { key: "proportional", in: ["true"] } },
} as const satisfies Readonly<Record<string, OptionDef>>;

export const TOOL_OPTIONS = {
  /** 新建（自由建模；纪元账本 FM182，user 10-27「然后能不能加一个新建的tool，就是拖动然后新建，可以马前炮和马后炮，如果你想用马前炮的尺寸就点击」）：
   *  新建什么 + 点一下时的尺寸（= 马前炮；拖 = 拖多大就多大）。尺寸 = 边长（立方体 / 平面）或直径（圆柱 / 圆锥 / 球），存米、按显示单位显示。马后炮（对齐 / 尺寸 / 段数）照右键新建那一套。 */
  create: {
    // 线圈排前面、默认圆圈（2026-10-28 夜 user「新建其实更常用的是2d的edge loop」）
    kind: { kind: "enum", label: "形状", values: [{ id: "circleLoop", label: "圆圈（只有边）" }, { id: "squareLoop", label: "方框（只有边）" }, { id: "box", label: "立方体" }, { id: "cylinder", label: "圆柱" }, { id: "cone", label: "圆锥" }, { id: "sphere", label: "球" }, { id: "plane", label: "平面" }], def: "circleLoop", scope: "session" },
    // 平的形状拖的时候锁不锁长宽比（user 10-28 夜「拉出方框能不能拖动选择aspect，所以就是有锁aspect的和可以算aspect的」）：关 = 拖到哪长宽就多少（圆圈 = 椭圆），开 = 正方 / 正圆；按住 Shift 临时反过来
    lockAspect: { kind: "bool", label: "锁比例", def: false, scope: "session", shownWhen: { key: "kind", in: ["circleLoop", "squareLoop", "plane"] } },
    size: { kind: "number", label: "点一下的尺寸", def: 1, min: 0.01, max: 10000, step: 0.01, quantity: { q: "length" }, scope: "session" },   // 量化以 min 为格点原点：min = step（0.001 / 0.1 会把 0.5 量成 0.501）
  },
  /** 插入（新页面「插入/倒角」那一格，id = offset；2026-11-28 Claude Opus 5.5，user「为新页面做，都接上」）：Blender 插入面板的几个开关，默认值同 Blender。宽度、抬高是拖出来 / 打出来的，落定后的小窗里改。 */
  //   2026-11-28（Claude Opus 5.5，user「让工具条跟着这一下要做的事换：选了面就露插入的开关，选了边或点就露倒角的选项」）：同一格里两件事，按选区的样子露——
  //   有面 / 什么都没选（按在面上拖 = 插入）= 插入那五个；没面有边 = 倒边那一套；只有点 = 倒点那一套（没有沿边滑、斜接：Blender 倒点用不上）。
  //   倒角那一套 = Blender 倒角调整面板的全套、默认值同 Blender；拖之前设好 = 这一下就照它倒，落定后的小窗从这里起头。宽度是拖出来 / 打出来的。
  offset: {
    individual: { kind: "bool", label: "各自", def: false, scope: "session", forSelection: INSET_SEL },   // 关 = 区域（选的面当一整块，只插外圈；Blender 的默认）
    even: { kind: "bool", label: "等宽", def: true, scope: "session", forSelection: INSET_SEL },
    relative: { kind: "bool", label: "按边长", def: false, scope: "session", forSelection: INSET_SEL },
    boundary: { kind: "bool", label: "破口也插", def: true, scope: "session", shownWhen: { key: "individual", in: ["false"] }, forSelection: INSET_SEL },
    edgeRail: { kind: "bool", label: "沿边滑", def: false, scope: "session", shownWhen: { key: "individual", in: ["false"] }, forSelection: INSET_SEL },
    bevelOffsetType: { kind: "enum", label: "量法", values: [{ id: "offset", label: "偏移" }, { id: "width", label: "宽" }, { id: "depth", label: "深" }, { id: "percent", label: "百分比" }, { id: "absolute", label: "沿边" }], def: "offset", scope: "session", forSelection: BEVEL_SEL },
    bevelSegments: { kind: "number", label: "段数", def: 1, min: 1, max: 1000, step: 1, scope: "session", forSelection: BEVEL_SEL },
    bevelProfile: { kind: "number", label: "形状", def: 0.5, min: 0, max: 1, step: 0.05, scope: "session", forSelection: BEVEL_SEL },
    bevelClamp: { kind: "bool", label: "夹住重叠", def: false, scope: "session", forSelection: BEVEL_SEL },
    bevelLoopSlide: { kind: "bool", label: "沿边滑", def: true, scope: "session", forSelection: ["edge"] },
    bevelMiterOuter: { kind: "enum", label: "外斜接", values: [{ id: "sharp", label: "尖" }, { id: "patch", label: "补块" }, { id: "arc", label: "圆弧" }], def: "sharp", scope: "session", forSelection: ["edge"] },
    bevelMiterInner: { kind: "enum", label: "内斜接", values: [{ id: "sharp", label: "尖" }, { id: "arc", label: "圆弧" }], def: "sharp", scope: "session", forSelection: ["edge"] },
    bevelSpread: { kind: "number", label: "内弧摊开", def: 0.1, min: 0, max: 10000, step: 0.01, quantity: { q: "length" }, scope: "session", shownWhen: { key: "bevelMiterInner", in: ["arc"] }, forSelection: ["edge"] },
    bevelVmesh: { kind: "enum", label: "角上", values: [{ id: "adj", label: "网格填充" }, { id: "cutoff", label: "截断" }], def: "adj", scope: "session", forSelection: BEVEL_SEL },
    bevelMarkSeam: { kind: "bool", label: "标接缝", def: false, scope: "session", forSelection: BEVEL_SEL },
    bevelMarkSharp: { kind: "bool", label: "标硬边", def: false, scope: "session", forSelection: BEVEL_SEL },
  },
  // 软选择（2026-11-28 Claude Opus 5.5，上岸表第 14 件剩下的；user 11-28「catsup: 加上选成环、扩选、软选择」）：Blender 的比例编辑那一组工具设置，
  //   移动 / 旋转 / 缩放共用一份（share）；默认值同 Blender（关、半径 1 m、平滑）。O = 开关、[ ] = 半径（键在 src/app/boot.ts）。算法在 src/freeform/ops/proportional.ts。
  move: PROPORTIONAL,
  rotate: PROPORTIONAL,
  scale: PROPORTIONAL,
  // 下面这一组从老的 src/editor/tool-config.ts 原样搬来（大刀第四十二刀第 4 步，Claude Opus 5.5 2026-11-26）：底座读写，几把有手柄的工具共用，工具条不露。
  /** 操纵手柄（自由建模的移动 / 旋转 / 缩放；user 10-29 夜「mesh模式移动的时候单击新图元或者单击选区的时候应该出现gizmos」「然后rotate scale也一样，单击选区可以弹gizmos，
   *  然后右下小窗也有弹gizmos的功能」；设计稿 ai-docs/20261027-gizmo-design.md）：开着 = 选区上挂这把工具那一家把手（移动 = 箭头 + 平面块、旋转 = 环、缩放 = 方块 + 平面块，
   *  中心 = 这把工具的默认做法；挤出 = 箭头 + 中心）；点第二下（选中以后再点它，不是双击）开、选到别的 / 点空处关，工具条上不露这个开关（v0.17.61）；几把工具共用一个值（变换工具的手柄一直挂着，不看它）。朝向 = 那几根轴朝哪（设计稿 §2 全家同一套词）。 */
  handles: {
    show: { kind: "bool", label: "手柄", def: false, scope: "session" },
    orient: { kind: "enum", label: "朝向", values: [
      { id: "object", label: "物件", hint: "这个网格体自己的轴（和 X / Y / Z 锁轴同一套）" },
      { id: "world", label: "世界", hint: "世界的 X / Y / Z" },
      { id: "normal", label: "法向", hint: "选中的面的法向 = Z（边 / 点 = 连着的面的平均）" },
    ], def: "object", scope: "session" },   // 露不露归工具（stripGroups：移动 / 旋转 / 缩放 / 挤出 = 手柄开着才露；变换 = 一直露）
  },
} as const satisfies Readonly<Record<string, Readonly<Record<string, OptionDef>>>>;

export type CatsUpToolConfig = ToolConfig<typeof TOOL_OPTIONS>;

// ---------------- 值住工作台：读写那一格的几个纯函数（小刀「改工具选项的那一条界面」）----------------
export type OptionValue = string | number | boolean;
/** 工作台 tool_options 那一格的值：工具 → 选项 → 值。只写着改过的那几把工具；写着的那把工具整行都明写（withOption 写的时候补齐）。 */
export type ToolOptionValues = Readonly<Record<string, Readonly<Record<string, OptionValue>>>>;
const rowDefs = (tool: string): Readonly<Record<string, OptionDef>> | undefined => (TOOL_OPTIONS as Readonly<Record<string, Readonly<Record<string, OptionDef>>>>)[tool];

/** 共用的那几行（share）：名字 → 选项 → 定义（从各工具的表里收；同名的取第一次见到的）。 */
const SHARED: Readonly<Record<string, Readonly<Record<string, OptionDef>>>> = (() => {
  const out: Record<string, Record<string, OptionDef>> = {};
  for (const opts of Object.values(TOOL_OPTIONS as Readonly<Record<string, Readonly<Record<string, OptionDef>>>>)) for (const [key, def] of Object.entries(opts)) if (def.share) (out[def.share] ??= {})[key] ??= def;
  return out;
})();
/** 存的时候用哪一行的定义：工具那一行，或者共用的那一行（工具和共用行不重名：守卫查）。 */
const storedDefs = (name: string): Readonly<Record<string, OptionDef>> | undefined => rowDefs(name) ?? SHARED[name];

/** 这一格写得对不对：每把工具（或共用的那一行）、每个选项都是表里有的，每个值都已经是合法的样子（coerceOption 交回的就是它自己）。不对 = 工作台读文件时整格回到起始值（不修）。
 *  工具那一行里不许写着共用的选项（那种只存在共用的那一行）。 */
export function isToolOptionValues(v: unknown): v is ToolOptionValues {
  if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
  for (const [tool, row] of Object.entries(v as Record<string, unknown>)) {
    const defs = rowDefs(tool) ? Object.fromEntries(Object.entries(rowDefs(tool)!).filter(([, d]) => !d.share)) : storedDefs(tool);
    if (!defs || row === null || typeof row !== "object" || Array.isArray(row)) return false;
    for (const [key, x] of Object.entries(row as Record<string, unknown>)) { const def = defs[key]; if (!def || coerceOption(def, x) !== x) return false; }
  }
  return true;
}
/** 这把工具那一行现在的值（表里声明的顺序）：写着的照写着的，没写的 = 表里的默认。表里没有这把工具 = {}。 */
export function optionRow(tool: string, stored: ToolOptionValues): Record<string, OptionValue> {
  const defs = rowDefs(tool), out: Record<string, OptionValue> = {};
  if (defs) for (const [key, def] of Object.entries(defs)) { const have = stored[def.share ?? tool]; out[key] = have && key in have ? have[key] : def.def; }   // 共用的选项读共用的那一行
  return out;
}
/** 一行明写（只含存在这一行的选项：工具那一行不含共用的，共用的那一行只含它自己的）。 */
function ownRow(name: string, stored: ToolOptionValues): Record<string, OptionValue> {
  const defs = storedDefs(name), have = stored[name], out: Record<string, OptionValue> = {}, isTool = !!rowDefs(name);
  if (defs) for (const [key, def] of Object.entries(defs)) if (!(isTool && def.share)) out[key] = have && key in have ? have[key] : def.def;
  return out;
}
/** 改一格：交回新的整份（改到的那一行全部明写：这把工具那一行，或者这个选项共用的那一行），别的原样；表里没有这个选项、值不合法 = null（不改）。 */
export function withOption(stored: ToolOptionValues, tool: string, key: string, value: unknown): ToolOptionValues | null {
  const def = rowDefs(tool)?.[key];
  if (!def) return null;
  const v = coerceOption(def, value);
  if (v === undefined) return null;
  const where = def.share ?? tool;
  return { ...stored, [where]: { ...ownRow(where, stored), [key]: v } };
}
/** 条上露哪几格（表里声明的顺序）：住别处的（elsewhere）不露、shownWhen 不满足的不露、modes 不含这个工作台的不露、forSelection 不含选区现在的样子的不露。 */
export function optionEntries(tool: string, row: Readonly<Record<string, OptionValue>>, mode: string, sel: SelectionShape): OptionEntry[] {
  const defs = rowDefs(tool);
  if (!defs) return [];
  return Object.entries(defs)
    .filter(([, def]) => !def.elsewhere && !(def.modes && !def.modes.includes(mode)) && !(def.shownWhen && !def.shownWhen.in.includes(String(row[def.shownWhen.key])))
      && !(def.forSelection && !def.forSelection.includes(sel)))
    .map(([key, def]) => ({ key, def, value: row[key] }));
}
