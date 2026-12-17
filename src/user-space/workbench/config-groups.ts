// src/user-space/workbench/config-groups.ts —— CatsUp 登记进配置的配置组（UX 表第 35 件）。
// created 2026-12-02 by Claude Opus 5.5。
//   · 每把工具一个配置组、几把工具共用的（软选择 proportional、拾取范围 pick、空处拖 select_drag）各一个配置组：照配置表 src/controller/tool-options.ts 的 OPTION_GROUPS 生成，
//     种类、默认、范围照表里每一行；工具读的那一行照 toolRow 拼（工具不知道一个值住哪一组）。
//   · 吸附 snap：键 lock = 原来右上角的吸附锁钮（原来工作台的 snap_lock 键）；2026-12-03 起在配置表里声明（对齐那一节，share snap），这一组跟着 OPTION_GROUPS 生成。
//   · 家：表里写 device 的住本机，别的住文件（原来工具选项、锁钮两格都是 home = file，照原样；配置表里 scope 写的 session 新程序从来没人读，没照它改成「不存」）。
//     哪些键跟文件、哪些跟本机，一组一组过（提案第十二节 12.7 第 3 条）；工具选项现在没有一个键住本机（住本机的只有下面显示那一组的选中色）。
//   · 显示 display（画风工单第 3 刀，2026-12-10，Claude Opus 5.5）：键 selection_color = 视图设置里的「选中色」，住本机（工单第 3 刀：配置里住本机那一家的一个键，不另开本机键值）。
//     这是第一个住本机的键。值 = src/look/choices.ts 的 ACCENTS 里的 id；不认识的 id = 不合法（回默认「跟画风」）。不是工具选项，不在配置表 OPTION_GROUPS 里。
//   · 每个配置组现在的号都是 1.0.0（2026-12-03，上岸表第 165 件：配置组是文件协议里的客户，原来的整数拍子没有了）。
import { OPTION_GROUPS, coerceOption, type OptionDef } from "../../controller/tool-options.ts";
import type { ConfigGroupDecl, ConfigKeyDecl } from "./config.ts";
import { version } from "../../backward-compatibility/index.ts";
import { ACCENTS, DEFAULT_ACCENT } from "../../look/choices.ts";

/** 吸附那一组：锁钮。新文件关着（user 11-30「吸附有不同语义，还会吸grid。我建议默认关吧」）。 */
export const SNAP_GROUP = "snap";
export const SNAP_LOCK = "lock";

/** 显示那一组：选中色（视图设置）。 */
export const DISPLAY_GROUP = "display";
export const SELECTION_COLOR = "selection_color";
/** 选中色这一格的声明（看法面板拼字段时用）：下拉，几档 = ACCENTS。 */
export const SELECTION_COLOR_DEF = { kind: "enum", label: "选中色", values: ACCENTS.map((a) => ({ id: a.id, label: a.label, ...(a.hint ? { hint: a.hint } : {}) })), def: DEFAULT_ACCENT, scope: "device" } as const satisfies OptionDef;

if (OPTION_GROUPS[SNAP_GROUP]?.[SNAP_LOCK]?.kind !== "bool") throw new Error("config-groups: the snap lock must be declared in tool-options (ALIGN)");
/** 2026-12-11 改名施工：名字没变、里面的键照用语规范换过的配置组（没有转换，user 12-11 批的 major）。名字也变了的（inset、extrude_freeform、loop_cut……）是新的组，从 1.0.0 起。 */
const RENAMED_KEYS: ReadonlySet<string> = new Set(["pick", "snap", "proportional", "bevel", "create", "copy", "move", "rotate", "scale", "transform"]);
/** 这之后加了键的配置组（加一个键 = 升 minor）：proportional 2.1.0 = 软选择的不透明度 opacity（2026-12-12）；paint_pen、paint_eraser 1.1.0 = 换笔的几档换成画画软件的出厂笔、加 color（画笔）和 pixel_size（绘制工单第 25 刀，2026-12-13）；paint_bucket 1.1.0 = 清空 erase（绘制返工工单第 26 刀，2026-12-17），1.2.0 = 容隙 close_gaps、gap_width，容差 tolerance（绘制工单第 73 刀，2026-12-17；range 同时退役），1.3.0 = 自动扩张 auto_expand、expand_width（同日）。 */
const MINOR_RAISED: Readonly<Record<string, ReturnType<typeof version>>> = { proportional: version(2, 1, 0), paint_pen: version(1, 1, 0), paint_eraser: version(1, 1, 0), paint_bucket: version(1, 3, 0) };
export const CONFIG_GROUPS: readonly ConfigGroupDecl[] = Object.freeze([
  ...Object.entries(OPTION_GROUPS).map(([name, opts]): ConfigGroupDecl => ({
    name, version: MINOR_RAISED[name] ?? (RENAMED_KEYS.has(name) ? version(2, 0, 0) : version(1, 0, 0)),
    keys: Object.fromEntries(Object.entries(opts).map(([k, def]): [string, ConfigKeyDecl] => [k, { def: def.def, home: def.scope === "device" ? "device" : "file", coerce: (v) => coerceOption(def, v) }])),
  })),
  { name: DISPLAY_GROUP, version: version(1, 0, 0), keys: { [SELECTION_COLOR]: { def: SELECTION_COLOR_DEF.def, home: "device", coerce: (v) => coerceOption(SELECTION_COLOR_DEF, v) } } },
]);
if (DISPLAY_GROUP in OPTION_GROUPS) throw new Error(`config-groups: "${DISPLAY_GROUP}" collides with a tool option group`);
